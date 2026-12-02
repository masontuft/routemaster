import { test } from "node:test";
import assert from "node:assert";
import { posthog } from "../src/posthog.js";

// `pnpm test` blanks POSTHOG_PROJECT_TOKEN and POSTHOG_HOST (see package.json). Without that, a developer's
// .env makes every test run send real events to the live PostHog project. Running `node --test` by hand
// skips the script, so this fails loudly instead of leaking quietly.
test("the test run has no PostHog client, so it sends no events", () => {
    assert.equal(
        posthog,
        null,
        "PostHog is configured in the test environment. Run the tests with `pnpm test`, or blank POSTHOG_PROJECT_TOKEN and POSTHOG_HOST.",
    );
});
