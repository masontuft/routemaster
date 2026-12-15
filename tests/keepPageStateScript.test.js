import { test } from "node:test";
import assert from "node:assert";
import { usable, snapshot, keyFor } from "../public/js/keepPageState.js";

test("a saved page state is restored only for the same path, shortly after, and when well formed", () => {
    const saved = snapshot("/staff/areas", ["pos:0", "id:more-2026-12-17"], 420, 1000);

    assert.strictEqual(usable(saved, "/staff/areas", 2000), true);
    assert.strictEqual(usable(saved, "/staff/customers", 2000), false);
    assert.strictEqual(usable(saved, "/staff/areas", 1000 + 61000), false);
    assert.strictEqual(usable(null, "/staff/areas", 2000), false);
    assert.strictEqual(usable({ ...saved, open: "yes" }, "/staff/areas", 2000), false);
    assert.strictEqual(usable({ ...saved, scrollY: "x" }, "/staff/areas", 2000), false);
});

test("a section with an id keeps its key when others move, and one without an id is known by position", () => {
    assert.strictEqual(keyFor("more-2026-12-17", -1), "id:more-2026-12-17");
    assert.strictEqual(keyFor("", 2), "pos:2");
    assert.strictEqual(keyFor(undefined, 0), "pos:0");
});
