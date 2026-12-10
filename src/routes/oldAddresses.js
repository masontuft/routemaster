import { Router } from "express";
import * as Company from "../models/company.js";
import { basePathFor } from "../utils/company.js";
import { DEFAULT_COMPANY_ID } from "../config/company.js";

// The public pages used to live at these addresses and belong to the first company. Links to them are still out in the
// world, so a visit goes on to that company's page under /w/<slug>, keeping any query string. Only GETs move: a form
// that was already open still posts here, and a redirect would not carry what was typed.
const MOVED = ["/services", "/reviews", "/contact", "/schedule", "/schedule/date", "/schedule/thanks"];

const router = Router();

router.get(MOVED, async (req, res, next) => {
    const company = await Company.findById(req.app.locals.db, DEFAULT_COMPANY_ID);

    if (!company) {
        return next();
    }

    res.redirect(`${basePathFor(company)}${req.originalUrl}`);
});

// A new account belongs to one company, so the visitor picks theirs from the list first.
router.get("/register", (_req, res) => {
    res.redirect("/");
});

export default router;
