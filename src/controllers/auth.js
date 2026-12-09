import * as User from "../models/user.js";
import * as Company from "../models/company.js";
import { publicCompanyId, companyHomePath } from "../utils/company.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { validateRegistration, normalizeEmail } from "../utils/validation.js";
import { regenerateSession, destroySession } from "../utils/session.js";
import { posthog } from "../posthog.js";
import { identifyProperties } from "../utils/posthogIdentity.js";

// Compared against when the email is unknown, so a missing account takes about as long as a wrong password.
const DUMMY_HASH = await hashPassword("not-a-real-password");

function withUserPostHogContext(user, callback) {
    if (!posthog || !Number.isInteger(user?.id)) {
        return callback();
    }

    const distinctId = String(user.id);

    return posthog.withContext({ distinctId }, () => {
        posthog.identify({
            distinctId,
            properties: identifyProperties(user),
        });
        return callback();
    });
}

export function showRegister(req, res) {
    res.render("register", { title: "Create Account", errors: [], email: "" });
}

export async function register(req, res) {
    const { email, password, errors } = validateRegistration(req.body);

    if (errors.length === 0) {
        const passwordHash = await hashPassword(password);
        // /w/<slug>/register is that company's; a post to the bare /register is the first company's (publicCompanyId).
        const user = await User.create(req.app.locals.db, {
            email, passwordHash, roleName: "customer", companyId: publicCompanyId(req),
        });

        if (user) {
            await regenerateSession(req);
            req.session.user = {
                id: user.id, email: user.email, role: user.role, displayName: user.email, companyId: user.companyId,
            };
            // Looked up from the new account: a form posted to the bare /register has no req.company.
            const home = companyHomePath(await Company.findById(req.app.locals.db, user.companyId));
            return withUserPostHogContext(user, () => {
                posthog?.capture({ event: "account_registered" });
                return res.redirect(home);
            });
        }

        errors.push("That email is already registered.");
    }

    res.status(400).render("register", { title: "Create Account", errors, email });
}

export function showLogin(req, res) {
    let notice = null;

    if (req.query["password-reset"] === "1") {
        notice = "Your password was reset. Sign in with the new password.";
    } else if (req.query.invite === "accepted") {
        notice = "Your account is ready. Sign in with your new password.";
    }

    res.render("login", {
        title: "Log In", errors: [], email: "",
        notice,
    });
}

function localReturnPath(value) {
    if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
        return null;
    }

    const base = "https://routemaster.invalid";
    const parsed = new URL(value, base);
    return parsed.origin === base ? value : null;
}

export async function login(req, res) {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password ?? "");
    const user = await User.findByEmail(req.app.locals.db, email);
    const valid = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);

    if (!user || !user.password_hash || !valid) {
        return res.status(401).render("login", {
            title: "Log In",
            errors: ["Invalid email or password."],
            email,
            notice: null,
        });
    }

    const returnTo = localReturnPath(req.session.returnTo);
    await regenerateSession(req);
    req.session.user = {
        id: user.id, email: user.email, role: user.role, displayName: user.email, companyId: user.companyId,
    };
    // Back to the front page of the user's own company, not the bare site, which is the first company's.
    return withUserPostHogContext(user, async () => {
        posthog?.capture({ event: "user_logged_in" });
        return res.redirect(returnTo ?? companyHomePath(await Company.findById(req.app.locals.db, user.companyId)));
    });
}

export async function logout(req, res) {
    await destroySession(req);
    res.clearCookie("connect.sid");
    res.redirect("/");
}
