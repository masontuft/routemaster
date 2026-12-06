import { test } from "node:test";
import assert from "node:assert";
import http from "node:http";
import { gunzipSync } from "node:zlib";
import session from "express-session";
import request from "supertest";
import { listen } from "./helpers/listen.js";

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

const { posthog } = await import("../src/posthog.js");
const { default: createApp } = await import("../src/app.js");

// Every model call fails, which is an unhandled server error. No real database is used.
function brokenApp(options) {
    return createApp({
        sessionSecret: "test-secret",
        store: new session.MemoryStore(),
        pool: {
            connect() {
                return Promise.reject(new Error("database is down"));
            },
        },
        ...options,
    });
}

test("a Messenger API server error is sent to PostHog once, with the token masked, and client errors are not", async (t) => {
    assert.strictEqual(posthog.host, standInUrl);
    t.mock.method(console, "error", () => {});
    t.after(() => {
        standIn.close();
    });

    const app = brokenApp();
    const token = "A".repeat(43);
    const otherToken = "B".repeat(43);
    const results = { results: [{ recipientId: 1, status: "sent" }] };

    const answers = async (pending, status, body) => {
        const res = await pending;

        assert.strictEqual(res.status, status);
        assert.deepStrictEqual(res.body, body);
        assert.strictEqual(res.headers["cache-control"], "no-store");
    };

    await answers(request(app).get(`/api/messenger/batches/${token}`), 500, { error: "server_error" });
    // Express ignores letter case in paths, so the mask has to as well.
    await answers(
        request(app).post(`/API/Messenger/batches/${otherToken}/results`).send(results),
        500, { error: "server_error" },
    );
    // An unsupported charset is a 415, which this router answers as a server error, so it is tracked.
    await answers(
        request(app).post(`/api/messenger/batches/${token}/results`)
            .set("Content-Type", "application/json; charset=latin1").send("{}"),
        500, { error: "server_error" },
    );

    await answers(
        request(app).post(`/api/messenger/batches/${token}/results`)
            .set("Content-Type", "application/json").send("{not json"),
        400, { error: "bad_request" },
    );
    // A badly encoded token. Its error message holds the raw path segment, so it must not be sent.
    await answers(request(app).get(`/api/messenger/batches/${token}%`), 400, { error: "bad_request" });
    await answers(
        request(app).post(`/api/messenger/batches/${token}/results`).send({ padding: "x".repeat(101 * 1024) }),
        413, { error: "bad_request" },
    );

    // An error raised ahead of this router passes it by: Express skips a router while an error is pending. So a web
    // error keeps its HTML page, and the web rules decide whether it is sent.
    const page = await request(app).get("/css/base.css").set("If-Match", '"stale"');

    assert.strictEqual(page.status, 412);
    assert.match(page.headers["content-type"], /text\/html/);

    const limited = brokenApp({ apiRateLimitMax: 1 });

    // The first request uses up the limit of one.
    await answers(request(limited).get("/api/messenger/nothing"), 404, { error: "not_found" });
    await answers(request(limited).get(`/api/messenger/batches/${token}`), 429, { error: "rate_limited" });

    // Waits for the captures still being built, then sends them.
    await posthog.shutdown();

    const exceptions = received.filter((event) => {
        return event.event === "$exception";
    });
    const sent = exceptions.map((event) => {
        const { $request_path: path, $response_status_code: status } = event.properties;

        return `${status} ${path} ${event.properties.$exception_list[0].type}`;
    });

    assert.deepStrictEqual(sent.sort(), [
        "500 /api/messenger/batches/:token Error",
        "500 /api/messenger/batches/:token/results Error",
        "500 /api/messenger/batches/:token/results UnsupportedMediaTypeError",
    ]);

    const everything = JSON.stringify(received);

    assert.ok(!everything.includes(token), "the batch token reached PostHog");
    assert.ok(!everything.includes(otherToken), "the batch token reached PostHog");
});
