import { forbidden } from "../utils/errors.js";

function rememberReturnTo(req) {
    if (req.method === "GET") {
        req.session.returnTo = req.originalUrl;
    }
}

export function requireLogin(req, res, next) {
    if (!req.session.user) {
        rememberReturnTo(req);
        return res.redirect("/login");
    }

    next();
}

export function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.session.user) {
            rememberReturnTo(req);
            return res.redirect("/login");
        }

        if (!roles.includes(req.session.user.role)) {
            return next(forbidden());
        }

        next();
    };
}
