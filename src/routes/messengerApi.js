import express, { Router } from "express";
import { fetchBatch, postResults } from "../controllers/messengerApi.js";

// The only JSON routes (ADR 0015). They sit before the session and CSRF middleware in app.js because the app calling
// them has no cookie: the batch token in the path is the credential. Every answer is private and uncacheable, and
// errors are JSON with no detail, so nothing in a response says why a token failed.
// captureError is PostHog's Express error middleware, or null when PostHog is off.
export default function messengerApiRoutes(limit, captureError) {
    const router = Router();

    router.use("/api/messenger", (req, res, next) => {
        res.set("Cache-Control", "no-store");
        next();
    });
    router.use("/api/messenger", limit, express.json({ limit: "100kb" }));
    router.get("/api/messenger/batches/:token", fetchBatch);
    router.post("/api/messenger/batches/:token/results", postResults);
    router.use("/api/messenger", (req, res) => {
        res.status(404).json({ error: "not_found" });
    });
    // No path here: under router.use("/api/messenger", ...) req.path loses that prefix, PostHog would be sent
    // "/batches/<token>", and the scrubber would not know to mask it. Every error in this router is from those paths.
    router.use((error, req, res, next) => {
        if (res.headersSent) {
            return next(error);
        }

        const status = [400, 413, 429].includes(error.status) ? error.status : 500;

        const answer = () => {
            res.status(status).json({ error: status === 429 ? "rate_limited" : status === 500 ? "server_error" : "bad_request" });
        };

        if (status !== 500) {
            return answer();
        }

        console.error(error);

        // Answering here means the app's own capture never sees the error, so it runs first. It records the error and
        // then calls answer as its next().
        return captureError ? captureError(error, req, res, answer) : answer();
    });

    return router;
}
