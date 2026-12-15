import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { setupExpressErrorHandler, setupExpressRequestContext } from "posthog-node";
import routes from "./routes/index.js";
import oldAddressRoutes from "./routes/oldAddresses.js";
import { createHealthCheck } from "./controllers/health.js";
import authRoutes from "./routes/auth.js";
import staffInvitationRoutes from "./routes/staffInvitation.js";
import requestRoutes from "./routes/requests.js";
import staffRoutes from "./routes/staff.js";
import adminRoutes from "./routes/admin.js";
import reviewRoutes from "./routes/reviews.js";
import contactRoutes from "./routes/contact.js";
import importRoutes from "./routes/import.js";
import linkBatchRoutes from "./routes/linkBatches.js";
import routePlanRoutes from "./routes/routePlans.js";
import rebookingRoutes from "./routes/rebooking.js";
import messengerApiRoutes from "./routes/messengerApi.js";
import messengerBatchRoutes from "./routes/messengerBatches.js";
import linkRoutes from "./routes/link.js";
import scheduleRoutes from "./routes/schedule.js";
import rateLimit from "./middleware/rateLimit.js";
import sessionMiddleware, { createSessionStore } from "./middleware/session.js";
import { formatCents } from "./utils/money.js";
import { formatAddress } from "./utils/address.js";
import securityHeaders from "./middleware/securityHeaders.js";
import replayPages from "./middleware/replayPages.js";
import csrf from "./middleware/csrf.js";
import ensureCompany from "./middleware/ensureCompany.js";
import publicContext from "./middleware/publicContext.js";
import companyRoutes from "./routes/company.js";
import accountRoutes from "./routes/account.js";
import notFound from "./middleware/notFound.js";
import errorHandler, { isExpectedClientError } from "./middleware/errorHandler.js";
import { isProduction } from "./utils/env.js";
import { fetchPublicGoogleSheet } from "./import/googleSheet.js";
import { createGeocoder } from "./geocoding/geocoder.js";
import { createPasswordResetController } from "./controllers/passwordReset.js";
import { createStaffInvitationController } from "./controllers/staffInvitation.js";
import { createEmailSender } from "./email/resend.js";
import { posthog } from "./posthog.js";
import { replayConfig } from "./config/replay.js";

const here = path.dirname(fileURLToPath(import.meta.url));

// The browser SDK is served from this server so no PostHog code is loaded from elsewhere. This build is one
// self-contained module that already includes the session recorder. It is read once, when the server starts, so a
// request for it never touches the disk; its ETag is worked out once for the same reason.
const browserSdk = readFileSync(fileURLToPath(import.meta.resolve("posthog-js/dist/module.full.no-external.js")));
const browserSdkTag = `"${crypto.createHash("sha256").update(browserSdk).digest("base64url")}"`;

// pool: pg Pool for models and the session store. store: override the session store (tests only).
export default function createApp({
    pool,
    sessionSecret,
    store,
    rateLimitMax = 20,
    apiRateLimitMax = 120,
    fetchSheet = fetchPublicGoogleSheet,
    geocode = createGeocoder(),
    serviceState = "",
    routeStartAddress = "",
    emailSender = createEmailSender(),
    inviteEmailSender = createEmailSender(),
    appBaseUrl = "",
    devReload,
    devReloadBootId,
    replay = replayConfig(),
    reportError = (error) => {
        posthog?.captureException(error);
    },
} = {}) {
    if (!sessionSecret) {
        throw new Error("sessionSecret is required.");
    }

    const app = express();

    // Render terminates TLS in front of the app, so trust exactly one proxy hop.
    app.set("trust proxy", 1);
    app.set("view engine", "ejs");
    app.locals.formatCents = formatCents;
    app.locals.formatAddress = formatAddress;
    app.set("views", path.join(here, "views"));
    app.locals.db = pool;
    app.locals.sessionStore = store ?? (pool ? createSessionStore(pool) : undefined);
    app.locals.fetchSheet = fetchSheet;
    app.locals.geocode = geocode;
    app.locals.serviceState = serviceState;
    app.locals.routeStart = routeStartAddress;
    app.locals.staffInviteConfig = {
        emailSender: inviteEmailSender,
        appBaseUrl,
        tokenSecret: sessionSecret,
        nodeEnv: process.env.NODE_ENV,
    };
    app.locals.devReload = devReload ?? !isProduction();
    app.locals.devReloadBootId = devReloadBootId ?? Date.now().toString();
    app.locals.replay = replay;

    // posthog-node 6.0.6 has no skip option: take the one middleware its helper passes to `use`. Check this still holds
    // when upgrading the SDK. The Messenger router runs it for its own 500s; the app runs it below, minus the client
    // errors it has a page for.
    let captureError = null;

    if (posthog) {
        setupExpressErrorHandler(posthog, {
            use: (middleware) => {
                captureError = middleware;
            },
        });
    }

    app.disable("x-powered-by");
    app.use(securityHeaders);
    app.use(replayPages);
    app.use(express.static(path.join(here, "..", "public")));
    // Only this one file of the package is reachable.
    app.get("/vendor/posthog.js", (_req, res) => {
        // Express answers 304 with no body when the browser already holds this ETag.
        res.set({ "Cache-Control": "public, max-age=0", ETag: browserSdkTag }).type("js").send(browserSdk);
    });
    // Before the session and CSRF, like the Messenger API below: a health probe must not create a session.
    app.get("/health", createHealthCheck({ report: reportError }));
    // The Messenger API has no cookie or CSRF token, so it comes before both. It has its own, larger limit: one batch
    // is a fetch and a few result uploads, and a retry loop on a bad signal should not lock the dispatcher out.
    app.use(messengerApiRoutes(rateLimit({ windowMs: 15 * 60 * 1000, max: apiRateLimitMax }), captureError));
    app.use(sessionMiddleware({ secret: sessionSecret, store: app.locals.sessionStore }));
    if (posthog) {
        setupExpressRequestContext(posthog, app);
        app.use((req, _res, next) => {
            const user = req.session?.user;

            if (!Number.isInteger(user?.id)) {
                return next();
            }

            // The authenticated account is authoritative over client-controlled tracing headers.
            return posthog.withContext({ distinctId: String(user.id) }, next);
        });
    }
    // Ticking every customer on the rebooking page sends one field per customer, so the default limit of 1000 fields
    // is raised. The 100 kb body limit still bounds the size.
    app.use(express.urlencoded({ extended: false, parameterLimit: 5000 }));
    app.use(csrf);
    // Before anything reads the session: a session saved before companies existed gets its company from the users row.
    app.use(ensureCompany);
    app.use((req, res, next) => {
        res.locals.user = req.session.user;
        res.locals.currentPath = req.path;
        next();
    });
    app.use(publicContext);
    // Before the routers below, which still hold the form posts for these paths.
    app.use(oldAddressRoutes);
    app.use(routes);
    const limit = rateLimit({ windowMs: 15 * 60 * 1000, max: rateLimitMax });
    const passwordReset = createPasswordResetController({
        emailSender, appBaseUrl, tokenSecret: sessionSecret, nodeEnv: process.env.NODE_ENV,
    });
    const staffInvitation = createStaffInvitationController({ tokenSecret: sessionSecret });
    app.use(authRoutes(limit, passwordReset));
    app.use(staffInvitationRoutes(limit, staffInvitation));
    app.use(accountRoutes(limit));
    app.use(requestRoutes);
    app.use(staffRoutes);
    app.use(adminRoutes);
    app.use(importRoutes(limit));
    app.use(linkBatchRoutes(limit));
    app.use(messengerBatchRoutes(limit));
    app.use(routePlanRoutes(limit));
    app.use(rebookingRoutes(limit));
    app.use(reviewRoutes);
    app.use(linkRoutes(limit));
    app.use(scheduleRoutes(limit));
    app.use(contactRoutes(limit));
    app.use("/w/:slug", companyRoutes(limit));
    app.use(notFound);
    if (captureError) {
        app.use((error, req, res, next) => {
            if (isExpectedClientError(error)) {
                return next(error);
            }

            return captureError(error, req, res, next);
        });
    }
    app.use(errorHandler);

    return app;
}
