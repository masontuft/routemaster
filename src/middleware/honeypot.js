import { forbidden } from "../utils/errors.js";

// Real visitors leave this hidden field empty. Missing fields support already-open forms.
export default function honeypot(req, res, next) {
    const value = req.body?.website;

    if (value !== undefined && value !== "") {
        return next(forbidden());
    }

    next();
}
