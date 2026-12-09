import { test } from "node:test";
import assert from "node:assert";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ejs from "ejs";
import request from "supertest";
import createApp from "../../src/app.js";
import { replayConfig } from "../../src/config/replay.js";
import { RECORDED_VIEWS, isRecorded } from "../../src/middleware/replayPages.js";
import { noDb } from "../helpers/noDb.js";

const views = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "views");
const replay = replayConfig({ POSTHOG_PROJECT_TOKEN: "phc_test", POSTHOG_HOST: "https://us.i.posthog.com" });

function renderFoot(values) {
    return ejs.renderFile(path.join(views, "partials", "foot.ejs"), values);
}

test("every listed view exists", async () => {
    for (const view of RECORDED_VIEWS) {
        await access(path.join(views, `${view}.ejs`));
    }
});

test("the pages that carry a secret or a contact list are not recorded", () => {
    for (const view of [
        "staff/link-batch-result", "staff/messenger-batch-created", "reset-password", "staff-invite-setup",
        "link/continue", "link/invalid", "error", "404", "request-error",
    ]) {
        assert.equal(isRecorded(view), false, view);
    }
});

// Finds a view that prints a secret, so that adding it to the list fails here.
test("no recorded view prints a token, a one-time link, a CSV link or a QR code", async () => {
    const secret = /<%[=-]\s*(token|encodeURIComponent\(token\)|deepLink|expoLink|deepQr|expoQr|section\.csv)/;
    const found = [];

    for (const entry of await readdir(views, { recursive: true })) {
        const view = entry.replace(/\.ejs$/, "");

        if (entry.endsWith(".ejs") && secret.test(await readFile(path.join(views, entry), "utf8"))) {
            found.push(view);
        }
    }

    assert.ok(found.length >= 5, "expected to find the secret-printing views");
    assert.deepEqual(found.filter((view) => {
        return RECORDED_VIEWS.has(view);
    }), []);
});

// The recorder masks what is typed, but not the value of a ticked checkbox or radio button. So on a recorded page
// those values must be record ids or fixed words, never a name, address or other text from the data.
test("every checkbox and radio value on a recorded page is a record id or a fixed word", async () => {
    const box = /<input\b(?=[^\n]*type="(?:checkbox|radio)")[^\n]*?\svalue="([^"]*)"/g;
    const allowed = /^(<%= [a-zA-Z]+\.id %>|[a-zA-Z0-9]+)$/;
    let checked = 0;

    for (const view of RECORDED_VIEWS) {
        const source = await readFile(path.join(views, `${view}.ejs`), "utf8");

        for (const match of source.matchAll(box)) {
            checked += 1;
            assert.match(match[1], allowed, `${view}: a ticked box would record "${match[1]}" unmasked`);
        }
    }

    assert.ok(checked >= 5, "expected to find the checkbox values");
});

test("public reviews and signed-in customer pages are recorded, forgot password is not", () => {
    for (const view of [
        "reviews/index", "reviews/form", "requests/index", "requests/new", "requests/show", "requests/edit",
        "properties/new", "account/email", "account/password",
    ]) {
        assert.equal(isRecorded(view), true, view);
    }

    assert.equal(isRecorded("forgot-password"), false);
});

test("the customer page is recorded except while it shows a new link", () => {
    assert.equal(isRecorded("staff/customer", { newLink: null }), true);
    assert.equal(isRecorded("home", null), true, "null render options must not break rendering");
    assert.equal(isRecorded("staff/customer", { newLink: "https://example.com/l/abc" }), false);
});

test("the script is added only to a recorded page with replay configured", async () => {
    const recorded = await renderFoot({ replayPage: true, replay, user: { id: 7 } });
    assert.match(recorded, /id="replay" src="\/js\/replay\.js" data-token="phc_test"/);
    assert.match(recorded, /data-host="https:\/\/us\.i\.posthog\.com" data-user="7"/);

    assert.match(await renderFoot({ replayPage: true, replay }), /data-user=""/);
    assert.doesNotMatch(await renderFoot({ replayPage: false, replay }), /replay\.js/);
    assert.doesNotMatch(await renderFoot({ replayPage: true, replay: null }), /replay\.js/);
});

test("a real request for a listed page carries the script and an unlisted page does not", async () => {
    const app = createApp({ ...noDb(), sessionSecret: "test-secret", replay });

    assert.match((await request(app).get("/")).text, /\/js\/replay\.js/);

    const missing = await request(app).get("/no-such-page");
    assert.equal(missing.status, 404);
    assert.doesNotMatch(missing.text, /\/js\/replay\.js/);
});
