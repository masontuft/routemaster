import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import * as SpreadsheetImport from "../controllers/import.js";

// The preview shows customer names, phones and addresses, so no page here may be cached or replayed.
function noStore(req, res, next) {
    res.set("Cache-Control", "no-store");
    next();
}

// limit is the shared per-IP limiter from app.js. Every POST downloads the sheet again, so every POST is limited.
export default function importRoutes(limit) {
    const router = Router();

    router.use("/admin/import", requireRole("owner"), noStore);
    router.get("/admin/import", SpreadsheetImport.showForm);
    router.post("/admin/import", limit, SpreadsheetImport.submitLink);
    router.post("/admin/import/mapping", limit, SpreadsheetImport.showMapping);
    router.post("/admin/import/preview", limit, SpreadsheetImport.showPreview);
    router.post("/admin/import/confirm", limit, SpreadsheetImport.confirmImport);
    router.get("/admin/import/batches/:id", SpreadsheetImport.showBatch);

    return router;
}
