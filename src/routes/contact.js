import { Router } from "express";
import * as Contact from "../controllers/contact.js";

export default function contactRoutes(limit) {
    const router = Router();

    router.get("/contact", Contact.showForm);
    router.post("/contact", limit, Contact.submit);

    return router;
}
