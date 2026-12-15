import { test, mock } from "node:test";
import assert from "node:assert";
import request from "supertest";
import session from "express-session";
import createApp from "../src/app.js";

function silence() {}

test("a health probe reads and saves no session and sets no cookie", async () => {
    const store = new session.MemoryStore();
    const read = mock.method(store, "get");
    const saved = mock.method(store, "set");
    const pool = {
        query: async () => {
            return { rows: [{}] };
        },
    };
    const app = createApp({ pool, store, sessionSecret: "test-secret" });

    const res = await request(app).get("/health");

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers["set-cookie"], undefined);
    assert.strictEqual(read.mock.callCount(), 0);
    assert.strictEqual(saved.mock.callCount(), 0);
});

test("an outage is reported once when it starts, and again only after a recovery", async () => {
    const quiet = mock.method(console, "error", silence);
    const reported = [];
    let databaseUp = false;
    // A pg connection error names the database address, which must not reach the report.
    let failure = Object.assign(new Error("connect ECONNREFUSED 10.0.0.1:5432"), { code: "ECONNREFUSED" });
    const pool = {
        query: async () => {
            if (!databaseUp) {
                throw failure;
            }

            return { rows: [{}] };
        },
    };
    const app = createApp({
        pool,
        store: new session.MemoryStore(),
        sessionSecret: "test-secret",
        reportError: (error) => {
            reported.push(error.message);
        },
    });

    async function probe() {
        const res = await request(app).get("/health");

        return res.status;
    }

    try {
        assert.deepStrictEqual([await probe(), await probe(), await probe()], [503, 503, 503]);
        assert.deepStrictEqual(reported, ["database unavailable (ECONNREFUSED)"]);

        databaseUp = true;
        assert.strictEqual(await probe(), 200);
        assert.strictEqual(reported.length, 1);

        databaseUp = false;
        failure = new Error("timeout exceeded when trying to connect");
        assert.strictEqual(await probe(), 503);
        assert.deepStrictEqual(reported.slice(1), ["database unavailable"]);
    } finally {
        quiet.mock.restore();
    }
});
