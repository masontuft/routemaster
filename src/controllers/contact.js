import * as ContactMessage from "../models/contactMessage.js";
import { validateContact } from "../utils/validation.js";
import { publicCompanyId } from "../utils/company.js";

const EMPTY = { name: "", email: "", phone: "", message: "" };

export function showForm(req, res) {
    res.render("contact/form", { title: "Contact Us", pageStyle: "marketing", errors: [], values: EMPTY });
}

export async function submit(req, res) {
    const { values, errors } = validateContact(req.body);

    if (errors.length) {
        return res.status(400).render("contact/form", { title: "Contact Us", pageStyle: "marketing", errors, values });
    }

    // /w/<slug>/contact sends to that company, and a post to the bare /contact to the first (publicCompanyId).
    await ContactMessage.create(req.app.locals.db, publicCompanyId(req), values);
    res.render("contact/thanks", { title: "Message Sent", pageStyle: "marketing" });
}
