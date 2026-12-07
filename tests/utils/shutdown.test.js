import { test } from "node:test";
import assert from "node:assert";
import { createShutdown } from "../../src/utils/shutdown.js";

// Records the order of the calls. `finishRequests` plays the part of the last running request ending.
function fakes({ poolEnd, analyticsShutdown } = {}) {
    const calls = [];
    let finishRequests;
    let exited;
    const exit = new Promise((resolve) => {
        exited = resolve;
    });

    return {
        calls,
        exit,
        finishRequests() {
            finishRequests();
        },
        server: {
            close(done) {
                calls.push("server.close");
                finishRequests = done;
            },
        },
        pool: {
            async end() {
                calls.push("pool.end");
                await poolEnd?.();
            },
        },
        analytics: {
            async shutdown() {
                calls.push("analytics.shutdown");
                await analyticsShutdown?.();
            },
        },
        onExit(code) {
            calls.push(`exit ${code}`);
            exited(code);
        },
    };
}

function handler(parts, options = {}) {
    const { server, pool, analytics, onExit } = parts;
    return createShutdown({ server, pool, analytics, exit: onExit, ...options });
}

test("the pool closes only after running requests finish, then the process exits cleanly", async () => {
    const parts = fakes();
    handler(parts)();
    assert.deepStrictEqual(parts.calls, ["server.close"]);

    parts.finishRequests();
    assert.strictEqual(await parts.exit, 0);
    assert.deepStrictEqual(parts.calls, ["server.close", "pool.end", "analytics.shutdown", "exit 0"]);
});

test("a second signal does not close anything twice", async () => {
    const parts = fakes();
    const shutdown = handler(parts);
    shutdown();
    shutdown();
    parts.finishRequests();
    await parts.exit;
    assert.strictEqual(parts.calls.filter((call) => {
        return call === "server.close";
    }).length, 1);
});

test("a pool that fails to close does not stop the analytics flush or the exit", async () => {
    let flushed = false;
    const parts = fakes({
        async poolEnd() {
            throw new Error("already ended");
        },
        async analyticsShutdown() {
            flushed = true;
        },
    });
    handler(parts)();
    parts.finishRequests();
    assert.strictEqual(await parts.exit, 0);
    assert.strictEqual(flushed, true);
});

test("a pool close that throws at once still lets the analytics flush and the exit happen", async () => {
    const parts = fakes();
    parts.pool.end = () => {
        throw new Error("thrown, not rejected");
    };
    handler(parts)();
    parts.finishRequests();
    assert.strictEqual(await parts.exit, 0);
    assert.deepStrictEqual(parts.calls, ["server.close", "analytics.shutdown", "exit 0"]);
});

test("without analytics the pool still closes", async () => {
    const parts = fakes();
    handler(parts, { analytics: null })();
    parts.finishRequests();
    assert.strictEqual(await parts.exit, 0);
    assert.deepStrictEqual(parts.calls, ["server.close", "pool.end", "exit 0"]);
});

test("a stop that hangs exits non-zero after the time limit", async () => {
    const parts = fakes();
    // The real timer does not keep the process alive on its own, so this one holds the test open while it waits.
    const hold = globalThis.setTimeout(() => {}, 1000);
    handler(parts, { timeoutMs: 10 })();
    try {
        assert.strictEqual(await parts.exit, 1);
    } finally {
        globalThis.clearTimeout(hold);
    }
});
