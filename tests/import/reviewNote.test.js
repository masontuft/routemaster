import { test } from "node:test";
import assert from "node:assert";
import { reviewNote, cityAndZipFromNote } from "../../src/import/reviewNote.js";

const ENTRY = {
    rowNumber: 7, reason: "blocked", issues: ["Missing customer name."], date: null,
    city: "Idaho Falls", zip: "83402", notes: "gate code 12",
};

test("the city and ZIP written into a held row's note are read back out", () => {
    assert.deepStrictEqual(cityAndZipFromNote(reviewNote(ENTRY, 4)), { city: "Idaho Falls", zip: "83402" });
});

test("a missing ZIP or city reads as empty text, and a sheet note cannot be mistaken for them", () => {
    assert.deepStrictEqual(cityAndZipFromNote(reviewNote({ ...ENTRY, zip: null }, 4)), { city: "Idaho Falls", zip: "" });
    assert.deepStrictEqual(
        cityAndZipFromNote(reviewNote({ ...ENTRY, city: null, zip: null, notes: "City: Elsewhere" }, 4)),
        { city: "", zip: "" },
    );
    assert.deepStrictEqual(cityAndZipFromNote(null), { city: "", zip: "" });
});
