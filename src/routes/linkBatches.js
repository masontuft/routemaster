import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import * as LinkBatches from "../controllers/linkBatches.js";

// limit is the shared per-IP limiter from app.js. A POST makes live links for a whole area, so it is limited.
export default function linkBatchRoutes(limit) {
    const router = Router();

    router.use("/staff/link-batches", requireRole("owner", "dispatcher"));
    router.get("/staff/link-batches/new", LinkBatches.showNew);
    router.post("/staff/link-batches", limit, LinkBatches.create);

    return router;
}
