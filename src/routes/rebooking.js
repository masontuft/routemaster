import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import * as Rebooking from "../controllers/rebooking.js";

// limit is the shared per-IP limiter from app.js. The POST makes live links, so it is limited.
export default function rebookingRoutes(limit) {
    const router = Router();

    router.use("/staff/rebooking", requireRole("owner", "dispatcher"));
    router.get("/staff/rebooking", Rebooking.show);
    router.post("/staff/rebooking/links", limit, Rebooking.makeLinks);

    return router;
}
