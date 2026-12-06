import { test } from "node:test";
import assert from "node:assert";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PostHog } from "posthog-node";
import { scrubUrl, scrubPostHogEvent } from "../public/js/posthogScrub.js";

// A router call whose first argument is a string literal (any quote style) containing `:token`.
const ROUTE_WITH_TOKEN = /\.(?:get|post|put|patch|delete|all|use)\(\s*(["'`])([^"'`]*:token[^"'`]*)\1/g;

const routesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "routes");

test("scrubUrl masks the token in each secret route", () => {
    assert.equal(scrubUrl("/reset-password/abc123"), "/reset-password/:token");
    assert.equal(scrubUrl("/staff-invite/abc123"), "/staff-invite/:token");
    assert.equal(scrubUrl("/l/abc123"), "/l/:token");
    assert.equal(scrubUrl("/api/messenger/batches/abc123"), "/api/messenger/batches/:token");
    assert.equal(scrubUrl("/api/messenger/batches/abc123/results"), "/api/messenger/batches/:token/results");
});

test("scrubUrl masks the token when the route is mounted under a company's /w/<slug>", () => {
    assert.equal(scrubUrl("/w/acme/l/abc123"), "/w/acme/l/:token");
    assert.equal(scrubUrl("/w/acme/reset-password/abc123?x=1"), "/w/acme/reset-password/:token");
    assert.equal(scrubUrl("https://example.com/w/acme/api/messenger/batches/abc123/results"), "https://example.com/w/acme/api/messenger/batches/:token/results");
});

// Express matches routes without regard to letter case, so a mixed-case URL still carries a working token.
test("scrubUrl masks the token whatever the letter case of the path", () => {
    assert.equal(scrubUrl("/Reset-Password/abc123"), "/reset-password/:token");
    assert.equal(scrubUrl("/STAFF-INVITE/abc123"), "/staff-invite/:token");
    assert.equal(scrubUrl("/L/abc123"), "/l/:token");
    assert.equal(scrubUrl("/W/acme/API/Messenger/Batches/abc123/results"), "/W/acme/api/messenger/batches/:token/results");
});

test("scrubUrl drops the query string and fragment, and keeps the origin of an absolute URL", () => {
    assert.equal(scrubUrl("/requests/4?token=secret#top"), "/requests/4");
    assert.equal(scrubUrl("https://example.com/l/abc123?x=1"), "https://example.com/l/:token");
});

test("scrubUrl leaves ordinary paths and non-strings alone", () => {
    assert.equal(scrubUrl("/staff/customers/12"), "/staff/customers/12");
    assert.equal(scrubUrl(""), "");
    assert.equal(scrubUrl(undefined), undefined);
});

test("scrubPostHogEvent cleans URL properties, removes the IP and does not mutate its input", () => {
    const event = {
        event: "x",
        properties: { $current_url: "/l/abc?y=1", $request_path: "/l/abc", $ip: "203.0.113.9", keep: 1 },
    };
    const scrubbed = scrubPostHogEvent(event);

    assert.deepEqual(scrubbed.properties, { $current_url: "/l/:token", $request_path: "/l/:token", keep: 1 });
    assert.equal(event.properties.$ip, "203.0.113.9");
});

test("scrubPostHogEvent passes through an event with no properties", () => {
    assert.deepEqual(scrubPostHogEvent({ event: "x" }), { event: "x" });
});

// The unit tests above assume the hook sees the request-context properties. This runs the real client to prove it does.
test("the real client hands the request-context URL and IP to beforeSend", async () => {
    let sent;
    const client = new PostHog("phc_test", {
        host: "http://127.0.0.1:9",
        beforeSend: [scrubPostHogEvent, (event) => {
            sent = event;
            return null;
        }],
    });

    client.withContext({ properties: { $current_url: "/reset-password/secret?x=1", $ip: "203.0.113.9" } }, () => {
        client.capture({ distinctId: "1", event: "probe" });
    });
    await client.shutdown(100);

    assert.ok(sent, "beforeSend should have run");
    assert.equal(sent.properties.$current_url, "/reset-password/:token");
    assert.equal(sent.properties.$ip, undefined);
});

// A route that carries a secret in its path must be masked, or an exception on it would send the secret to PostHog.
// Every verb and quote style counts, and each route is also tried under a company's /w/<slug> mount.
test("every :token route is covered by the scrubber", async () => {
    const tokenPaths = [];

    for (const file of await readdir(routesDir)) {
        const source = await readFile(path.join(routesDir, file), "utf8");

        for (const match of source.matchAll(ROUTE_WITH_TOKEN)) {
            tokenPaths.push(match[2]);
        }
    }

    assert.ok(tokenPaths.length > 0, "expected to find the token routes");

    for (const routePath of tokenPaths) {
        const concrete = routePath.replaceAll(":token", "SECRET");

        for (const mounted of [concrete, `/w/acme${concrete}`]) {
            assert.ok(
                !scrubUrl(mounted).includes("SECRET"),
                `${routePath} leaks its token (as ${mounted}): add it to TOKEN_ROUTES`,
            );
        }
    }
});
