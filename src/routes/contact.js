import { Router } from "express";
import * as Contact from "../controllers/contact.js";
import honeypot from "../middleware/honeypot.js";

export default function contactRoutes(limit) {
    const router = Router();

    router.get("/contact", Contact.showForm);
    router.post("/contact", limit, honeypot, Contact.submit);

    return router;
}
