import { test } from "node:test";
import assert from "node:assert";
import { matchesName, isShown } from "../public/js/areaChipFilter.js";

test("every typed word must appear in the name, ignoring case and extra spaces", () => {
    assert.strictEqual(matchesName("Meridian 10+", "mer"), true);
    assert.strictEqual(matchesName("Meridian 10+", "  MERIDIAN   10 "), true);
    assert.strictEqual(matchesName("Dry Creek/ Hidden Springs", "hidden creek"), true);
    assert.strictEqual(matchesName("Eagle 2", "eagle 3"), false);
});

test("an empty or missing query matches everything, and a missing name matches nothing typed", () => {
    assert.strictEqual(matchesName("Kuna", ""), true);
    assert.strictEqual(matchesName("Kuna", "   "), true);
    assert.strictEqual(matchesName("Kuna", undefined), true);
    assert.strictEqual(matchesName(undefined, "kuna"), false);
});

test("a ticked area stays shown even when it does not match, so it is never submitted unseen", () => {
    assert.strictEqual(isShown("Kuna", "eagle", true), true);
    assert.strictEqual(isShown("Kuna", "eagle", false), false);
    assert.strictEqual(isShown("Eagle", "eagle", false), true);
});
