import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import * as RoutePlans from "../controllers/routePlans.js";

// limit is the shared per-IP limiter from app.js. Both posts call outside map services, so both are limited.
export default function routePlanRoutes(limit) {
    const router = Router();

    router.use("/staff/routes", requireRole("owner", "dispatcher"));
    router.get("/staff/routes", RoutePlans.show);
    router.post("/staff/routes/locate", limit, RoutePlans.locate);
    router.post("/staff/routes/build", limit, RoutePlans.build);

    return router;
}
