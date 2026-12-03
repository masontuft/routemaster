import { test } from "node:test";
import assert from "node:assert";
import { requireLogin, requireRole } from "../../src/middleware/auth.js";

function run(middleware, user, originalUrl = "/staff", method = "GET") {
    const result = { redirected: null, error: null, passed: false };
    const req = { method, originalUrl, session: { user } };
    const res = {
        redirect: (to) => {
            result.redirected = to;
        },
    };
    middleware(req, res, (error) => {
        result.error = error ?? null;
        result.passed = !error;
    });
    return result;
}

test("requireLogin redirects a visitor to /login", () => {
    assert.strictEqual(run(requireLogin, undefined).redirected, "/login");
});

test("requireLogin remembers the requested URL for the login controller", () => {
    const req = { method: "GET", originalUrl: "/account/email?section=security", session: {} };
    const res = { redirect: () => {} };

    requireLogin(req, res, () => {});

    assert.strictEqual(req.session.returnTo, "/account/email?section=security");
});

test("requireLogin does not remember a non-GET request", () => {
    const req = { method: "POST", originalUrl: "/account/email", session: {} };
    const res = { redirect: () => {} };

    requireLogin(req, res, () => {});

    assert.strictEqual(req.session.returnTo, undefined);
});

test("requireLogin lets a logged-in user through", () => {
    assert.strictEqual(run(requireLogin, { role: "customer" }).passed, true);
});

test("requireRole redirects a visitor to /login", () => {
    assert.strictEqual(run(requireRole("owner"), undefined).redirected, "/login");
});

test("requireRole forbids the wrong role with status 403", () => {
    const result = run(requireRole("owner", "dispatcher"), { role: "customer" });
    assert.strictEqual(result.passed, false);
    assert.strictEqual(result.error.status, 403);
});

test("requireRole allows any listed role", () => {
    assert.strictEqual(run(requireRole("owner", "dispatcher"), { role: "dispatcher" }).passed, true);
});
