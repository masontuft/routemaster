import { test } from "node:test";
import assert from "node:assert";
import http from "node:http";
import { gunzipSync } from "node:zlib";
import session from "express-session";
import request from "supertest";
import { listen } from "../helpers/listen.js";

// A local stand-in for PostHog that keeps every event it is sent. Nothing here reaches the real project.
const received = [];
const standIn = await listen(http.createServer((req, res) => {
    const chunks = [];

    req.on("data", (chunk) => {
        chunks.push(chunk);
    });
    req.on("end", () => {
        const body = Buffer.concat(chunks);
        const json = req.headers["content-encoding"] === "gzip" ? gunzipSync(body) : body;

        received.push(...(JSON.parse(json.toString()).batch ?? []));
        // The reply the SDK reads as "every event was accepted".
        res.end(JSON.stringify({ results: {} }));
    });
}));
const standInUrl = `http://127.0.0.1:${standIn.address().port}`;

// The client is built when src/posthog.js is first imported, so both variables are set before the app is loaded.
process.env.POSTHOG_PROJECT_TOKEN = "phc_stand_in";
process.env.POSTHOG_HOST = standInUrl;

const { posthog } = await import("../../src/posthog.js");
const { default: createApp } = await import("../../src/app.js");

test("error tracking receives server errors and not the client errors the app has a page for", async (t) => {
    assert.strictEqual(posthog.host, standInUrl);
    t.mock.method(console, "error", () => {});
    t.after(() => {
        standIn.close();
    });

    const app = createApp({
        sessionSecret: "test-secret",
        store: new session.MemoryStore(),
        pool: {
            query() {
                return Promise.reject(new Error("database is down"));
            },
        },
        rateLimitMax: 1,
    });

    assert.strictEqual((await request(app).get("/favicon.ico")).status, 404);
    // No CSRF token.
    assert.strictEqual((await request(app).post("/login")).status, 403);
    // The first request uses up the limit of one.
    assert.strictEqual((await request(app).get("/reset-password/some-token")).status, 400);
    assert.strictEqual((await request(app).get("/reset-password/some-token")).status, 429);
    // A badly encoded path is a client mistake, but the app answers it as a server error, so it is still tracked.
    assert.strictEqual((await request(app).get("/l/%E0%A4%A")).status, 500);
    assert.strictEqual((await request(app).get("/services")).status, 500);

    // Waits for the captures still being built, then sends them.
    await posthog.shutdown();

    const exceptions = received.filter((event) => {
        return event.event === "$exception";
    });
    const messages = exceptions.map((event) => {
        return event.properties.$exception_list[0].value;
    });

    assert.deepStrictEqual(messages.sort(), ["Failed to decode param '%E0%A4%A'", "database is down"]);

    const serverError = exceptions.find((event) => {
        return event.properties.$exception_list[0].value === "database is down";
    });

    assert.strictEqual(serverError.properties.$request_path, "/services");
    assert.strictEqual(serverError.properties.$response_status_code, 500);
});
