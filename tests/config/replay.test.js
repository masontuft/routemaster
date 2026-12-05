import { test } from "node:test";
import assert from "node:assert";
import { replayConfig } from "../../src/config/replay.js";

const token = "phc_test";

test("replay is off unless both variables are set", () => {
    assert.equal(replayConfig({}), null);
    assert.equal(replayConfig({ POSTHOG_PROJECT_TOKEN: token }), null);
    assert.equal(replayConfig({ POSTHOG_HOST: "https://us.i.posthog.com" }), null);
    assert.equal(replayConfig({ POSTHOG_PROJECT_TOKEN: "", POSTHOG_HOST: "" }), null);
});

test("a PostHog Cloud host also allows that region's assets host", () => {
    assert.deepEqual(replayConfig({ POSTHOG_PROJECT_TOKEN: token, POSTHOG_HOST: "https://us.i.posthog.com/" }), {
        token,
        host: "https://us.i.posthog.com",
        origins: ["https://us.i.posthog.com", "https://us-assets.i.posthog.com"],
    });
    assert.deepEqual(replayConfig({ POSTHOG_PROJECT_TOKEN: token, POSTHOG_HOST: "https://eu.i.posthog.com" }).origins, [
        "https://eu.i.posthog.com",
        "https://eu-assets.i.posthog.com",
    ]);
});

test("another host is allowed on its own", () => {
    const config = replayConfig({ POSTHOG_PROJECT_TOKEN: token, POSTHOG_HOST: "http://127.0.0.1:9/ingest" });

    assert.deepEqual(config.origins, ["http://127.0.0.1:9"]);
});

test("a host that is not an http URL turns replay off rather than reaching the header", () => {
    for (const host of ["us.i.posthog.com", "; script-src *", "javascript:alert(1)"]) {
        assert.equal(replayConfig({ POSTHOG_PROJECT_TOKEN: token, POSTHOG_HOST: host }), null, host);
    }
});
