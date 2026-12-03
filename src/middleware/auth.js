import { forbidden } from "../utils/errors.js";

function rememberReturnTo(req) {
    if (req.method === "GET") {
        rememberReturnTo(req);
    }
}

export function requireLogin(req, res, next) {
    if (!req.session.user) {
        req.session.returnTo = req.originalUrl;
        return res.redirect("/login");
    }

    next();
}

export function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.session.user) {
            req.session.returnTo = req.originalUrl;
            return res.redirect("/login");
        }

        if (!roles.includes(req.session.user.role)) {
            return next(forbidden());
        }

        next();
    };
}
