import { Router } from "express";
import * as Schedule from "../controllers/schedule.js";

export default function scheduleRoutes(limit) {
    const router = Router();

    router.get("/schedule", Schedule.showIdentify);
    router.post("/schedule", limit, Schedule.identify);
    router.get("/schedule/date", Schedule.showDate);
    router.post("/schedule/date", limit, Schedule.submitDate);
    router.get("/schedule/thanks", Schedule.thanks);

    return router;
}
