import { test } from "node:test";
import assert from "node:assert";
import { showOtherDate } from "../public/js/otherDate.js";

test("choosing 'None of these work for me' shows the date field, turns it on and requires it", () => {
    const group = { hidden: true };
    const field = { disabled: true, required: false };

    showOtherDate({ value: "other" }, group, field);

    assert.strictEqual(group.hidden, false);
    assert.strictEqual(field.disabled, false);
    assert.strictEqual(field.required, true);
});

test("a listed day hides the date field and turns it off, so it is not posted", () => {
    const group = { hidden: false };
    const field = { disabled: false, required: true };

    showOtherDate({ value: "2027-10-04" }, group, field);

    assert.strictEqual(group.hidden, true);
    assert.strictEqual(field.disabled, true);
    assert.strictEqual(field.required, false);
});
