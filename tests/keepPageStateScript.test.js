import { test } from "node:test";
import assert from "node:assert";
import { usable, snapshot } from "../public/js/keepPageState.js";

test("a saved page state is restored only for the same path, shortly after, and when well formed", () => {
    const saved = snapshot("/staff/areas", [true, false], 420, 1000);

    assert.strictEqual(usable(saved, "/staff/areas", 2000), true);
    assert.strictEqual(usable(saved, "/staff/customers", 2000), false);
    assert.strictEqual(usable(saved, "/staff/areas", 1000 + 61000), false);
    assert.strictEqual(usable(null, "/staff/areas", 2000), false);
    assert.strictEqual(usable({ ...saved, open: "yes" }, "/staff/areas", 2000), false);
    assert.strictEqual(usable({ ...saved, scrollY: "x" }, "/staff/areas", 2000), false);
});
