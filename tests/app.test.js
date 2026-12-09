import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert";
import request from "supertest";
import express from "express";
import ejs from "ejs";
import createApp from "../src/app.js";
import errorHandler from "../src/middleware/errorHandler.js";
import { noDb } from "./helpers/noDb.js";

const headTemplate = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "views", "partials", "head.ejs");

function renderHead(values = {}) {
    return ejs.renderFile(headTemplate, {
        title: "Staff", currentPath: "/staff", user: { role: "dispatcher", displayName: "Dispatcher" },
        csrfToken: "test-token", ...values,
    });
}

test("staff workflow navigation carries the displayed area and marks the current section", async () => {
    for (const context of [{ area: { id: 7 } }, { values: { areaId: 7 } }, { choice: 7 }]) {
        const html = await renderHead({ currentPath: "/staff/areas/7", ...context });
        const navigation = html.match(/<nav class="workflow-nav"[\s\S]*?<\/nav>/)[0];

        assert.ok(navigation.includes('href="/staff/messenger-batches/new?areaId=7"'));
        assert.ok(navigation.includes('href="/staff/link-batches/new?areaId=7"'));
        assert.ok(navigation.includes('href="/staff/rebooking?areaId=7"'));
        assert.match(navigation, /href="\/staff\/areas\/7" aria-current="location"/);
        assert.strictEqual([...navigation.matchAll(/aria-current=/g)].length, 1);
        assert.doesNotMatch(navigation, /\/admin\/import/);
    }
});

test("workflow navigation carries the displayed day between booking and routing", async () => {
    for (const context of [
        { day: "2027-01-15" },
        { request: { preferred_date: "2027-01-15" } },
        { request: { preferred_date: "2027-01-10", scheduled_date: "2027-01-15" } },
    ]) {
        const html = await renderHead({ currentPath: "/staff/day-board/schedule", ...context });
        assert.ok(html.includes('href="/staff/day-board?day=2027-01-15"'));
        assert.ok(html.includes('href="/staff/routes?day=2027-01-15"'));
        assert.match(html, /href="\/staff\/day-board\?day=2027-01-15" aria-current="location"/);
    }
});

test("only staff work pages show workflow navigation and only owners see its import link", async () => {
    const owner = await renderHead({ user: { role: "owner" }, currentPath: "/admin/import/preview" });
    const navigation = owner.match(/<nav class="workflow-nav"[\s\S]*?<\/nav>/)[0];
    assert.match(navigation, /href="\/admin\/import" aria-current="location"/);

    for (const values of [
        { user: undefined }, { user: { role: "customer" } },
        { currentPath: "/" }, { currentPath: "/account/email" }, { currentPath: "/staff-lookalike" },
    ]) {
        assert.doesNotMatch(await renderHead(values), /aria-label="Staff Workflow"/);
    }
});

test("workflow links discard invalid area and date context and preserve the all-area fallback", async () => {
    for (const areaId of ["all", "invalid", -2, "7\" onclick=\"bad"]) {
        const html = await renderHead({ values: { areaId }, day: "bad-date" });
        const navigation = html.match(/<nav class="workflow-nav"[\s\S]*?<\/nav>/)[0];
        assert.doesNotMatch(navigation, /\?areaId=|\?day=|onclick=/);
        assert.ok(navigation.includes('href="/staff/areas"'));
    }
});

test("GET / renders the home page", async () => {
    const res = await request(createApp({ sessionSecret: "test-secret", ...noDb() })).get("/");
    assert.strictEqual(res.status, 200);
    assert.match(res.text, /<h1 id="hero-title">Find Your Service Company<\/h1>/);
    assert.match(res.text, /No companies are listed yet/);
});

test("GET /health returns 200", async () => {
    const res = await request(createApp({ sessionSecret: "test-secret" })).get("/health");
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.text, "ok");
});

test("pages include the reload script when devReload is on", async () => {
    const res = await request(createApp({ ...noDb(), sessionSecret: "test-secret", devReload: true })).get("/");
    assert.strictEqual(res.status, 200);
    assert.match(res.text, /id="dev-reload"/);
    assert.match(res.text, /\/__dev\/boot/);
});

test("pages omit the reload script when devReload is off", async () => {
    const res = await request(createApp({ ...noDb(), sessionSecret: "test-secret", devReload: false })).get("/");
    assert.strictEqual(res.status, 200);
    assert.doesNotMatch(res.text, /id="dev-reload"/);
});

test("GET /__dev/boot returns the boot id when devReload is on", async () => {
    const res = await request(createApp({
        sessionSecret: "test-secret",
        devReload: true,
        devReloadBootId: "boot-1",
    })).get("/__dev/boot");
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.text, "boot-1");
});

test("GET /__dev/boot is 404 when devReload is off", async () => {
    const res = await request(createApp({ sessionSecret: "test-secret", devReload: false })).get("/__dev/boot");
    assert.strictEqual(res.status, 404);
});

test("pages omit the reload script when NODE_ENV is a production-like value", async () => {
    const original = process.env.NODE_ENV;
    const hadKey = Object.hasOwn(process.env, "NODE_ENV");
    try {
        for (const value of ["production", "Production", "PRODUCTION", " production "]) {
            process.env.NODE_ENV = value;
            const res = await request(createApp({ ...noDb(), sessionSecret: "test-secret" })).get("/");
            assert.strictEqual(res.status, 200, value);
            assert.doesNotMatch(res.text, /id="dev-reload"/, value);
        }
    } finally {
        if (hadKey) {
            process.env.NODE_ENV = original;
        } else {
            delete process.env.NODE_ENV;
        }
    }
});

test("pages include the reload script when NODE_ENV is not production", async () => {
    const original = process.env.NODE_ENV;
    const hadKey = Object.hasOwn(process.env, "NODE_ENV");
    try {
        process.env.NODE_ENV = "development";
        const res = await request(createApp({ ...noDb(), sessionSecret: "test-secret" })).get("/");
        assert.strictEqual(res.status, 200);
        assert.match(res.text, /id="dev-reload"/);
    } finally {
        if (hadKey) {
            process.env.NODE_ENV = original;
        } else {
            delete process.env.NODE_ENV;
        }
    }
});

test("an unknown URL renders the 404 page", async () => {
    const res = await request(createApp({ sessionSecret: "test-secret" })).get("/no-such-page");
    assert.strictEqual(res.status, 404);
    assert.match(res.text, /Page Not Found/);
});

test("a thrown error shows escaped details in development", async () => {
    const app = express();
    app.set("view engine", "ejs");
    app.set("views", path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "views"));
    app.get("/boom", async () => {
        throw new Error("secret <script>database detail</script>");
    });
    app.use(errorHandler);

    const originalEnvironment = process.env.NODE_ENV;
    const original = console.error;
    process.env.NODE_ENV = "development";
    console.error = () => {};
    const res = await request(app).get("/boom");
    console.error = original;
    process.env.NODE_ENV = originalEnvironment;

    assert.strictEqual(res.status, 500);
    assert.match(res.text, /Something Went Wrong/);
    assert.match(res.text, /<details>/);
    assert.match(res.text, /secret &lt;script&gt;database detail&lt;\/script&gt;/);
});

test("a thrown error does not show details when NODE_ENV is unset", async () => {
    const app = express();
    app.set("view engine", "ejs");
    app.set("views", path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "views"));
    app.get("/boom", async () => {
        throw new Error("secret unset detail");
    });
    app.use(errorHandler);

    const originalEnvironment = process.env.NODE_ENV;
    const original = console.error;
    delete process.env.NODE_ENV;
    console.error = () => {};
    const res = await request(app).get("/boom");
    console.error = original;
    if (originalEnvironment === undefined) {
        delete process.env.NODE_ENV;
    } else {
        process.env.NODE_ENV = originalEnvironment;
    }

    assert.strictEqual(res.status, 500);
    assert.doesNotMatch(res.text, /<details>/);
    assert.doesNotMatch(res.text, /secret unset detail/);
});

test("a thrown error does not show details in production", async () => {
    const app = express();
    app.set("view engine", "ejs");
    app.set("views", path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "views"));
    app.get("/boom", async () => {
        throw new Error("secret production detail");
    });
    app.use(errorHandler);

    const originalEnvironment = process.env.NODE_ENV;
    const original = console.error;
    process.env.NODE_ENV = "production";
    console.error = () => {};
    const res = await request(app).get("/boom");
    console.error = original;
    process.env.NODE_ENV = originalEnvironment;

    assert.strictEqual(res.status, 500);
    assert.doesNotMatch(res.text, /<details>/);
    assert.doesNotMatch(res.text, /secret production detail/);
});
