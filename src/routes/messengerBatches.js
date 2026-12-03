import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import * as MessengerBatches from "../controllers/messengerBatches.js";

// limit is the shared per-IP limiter from app.js. A POST stages a whole area's customers, so it is limited.
export default function messengerBatchRoutes(limit) {
    const router = Router();

    router.use("/staff/messenger-batches", requireRole("owner", "dispatcher"));
    router.get("/staff/messenger-batches/new", MessengerBatches.showNew);
    router.get("/staff/messenger-batches", MessengerBatches.index);
    router.post("/staff/messenger-batches", limit, MessengerBatches.create);
    router.post("/staff/messenger-batches/from-link-batch", limit, MessengerBatches.createFromLinkBatch);
    router.post("/staff/messenger-batches/:id/stage-again", limit, MessengerBatches.stageAgain);
    router.get("/staff/messenger-batches/:id", MessengerBatches.show);

    return router;
}
