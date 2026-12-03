import { Router } from "express";
import * as Schedule from "../controllers/schedule.js";
import honeypot from "../middleware/honeypot.js";

export default function scheduleRoutes(limit) {
    const router = Router();

    router.get("/schedule", Schedule.showIdentify);
    router.post("/schedule", limit, honeypot, Schedule.identify);
    router.get("/schedule/date", Schedule.showDate);
    router.post("/schedule/date", limit, honeypot, Schedule.submitDate);
    router.get("/schedule/thanks", Schedule.thanks);

    return router;
}
