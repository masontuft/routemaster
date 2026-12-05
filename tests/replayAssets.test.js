import { test } from "node:test";
import assert from "node:assert";
import request from "supertest";
import createApp from "../src/app.js";
import { replayConfig } from "../src/config/replay.js";

const replay = replayConfig({ POSTHOG_PROJECT_TOKEN: "phc_test", POSTHOG_HOST: "https://us.i.posthog.com" });

function appWith(options) {
    return createApp({ sessionSecret: "test-secret", ...options });
}

function directives(response) {
    return response.headers["content-security-policy"].split("; ");
}

test("the browser SDK is served from this server as one module with no imports", async () => {
    const response = await request(appWith()).get("/vendor/posthog.js");

    assert.equal(response.status, 200);
    assert.match(response.headers["content-type"], /javascript/);
    assert.ok(response.text.length > 100000, "expected the whole SDK");
    // There is no build step, so the browser could not resolve an import of another package.
    assert.doesNotMatch(response.text, /(^|[;}])import[\s{*][^;]{0,200}?from\s*["']/);
});

test("with replay off the policy allows no other origin and no worker", async () => {
    const policy = directives(await request(appWith({ replay: null })).get("/vendor/posthog.js"));

    assert.ok(!policy.some((directive) => {
        return directive.startsWith("connect-src") || directive.startsWith("worker-src");
    }));
    assert.ok(!policy.join(" ").includes("posthog"));
});

test("with replay on the policy allows sending to PostHog but still runs only our own scripts", async () => {
    const policy = directives(await request(appWith({ replay })).get("/vendor/posthog.js"));

    assert.ok(policy.includes("connect-src 'self' https://us.i.posthog.com https://us-assets.i.posthog.com"));
    assert.ok(policy.includes("worker-src 'self' blob:"));
    const scripts = policy.find((directive) => {
        return directive.startsWith("script-src");
    });

    assert.match(scripts, /^script-src 'self' 'nonce-[^']+'$/);
});
