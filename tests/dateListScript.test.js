import { test } from "node:test";
import assert from "node:assert";
import { addDate, removeDate, labelFor } from "../public/js/dateList.js";

test("adding a date keeps the list in date order and ignores a repeat", () => {
    const first = addDate([], "2027-01-12", "2027-01-01", "2027-02-01");
    const second = addDate(first.list, "2027-01-05", "2027-01-01", "2027-02-01");

    assert.deepStrictEqual(second.list, ["2027-01-05", "2027-01-12"]);
    assert.strictEqual(second.problem, null);
    assert.strictEqual(addDate(second.list, "2027-01-05", "2027-01-01", "2027-02-01").problem, "That date is already in the list.");
});

test("a missing, impossible or out-of-range date is refused and the list is unchanged", () => {
    const list = ["2027-01-05"];

    for (const value of ["", "bad", "2027-02-30", "2026-12-31", "2027-02-02"]) {
        const result = addDate(list, value, "2027-01-01", "2027-02-01");
        assert.ok(result.problem, value);
        assert.strictEqual(result.list, list);
    }
});

test("no more than 31 dates can be listed", () => {
    const full = Array.from({ length: 31 }, (_, index) => {
        return `2027-01-${String(index + 1).padStart(2, "0")}`;
    });

    assert.match(addDate(full, "2027-02-01", "2027-01-01", "2027-03-01").problem, /at most 31/);
});

test("removing a date leaves the others, and labels match the server's format", () => {
    assert.deepStrictEqual(removeDate(["2027-01-05", "2027-01-12"], "2027-01-05"), ["2027-01-12"]);
    assert.strictEqual(labelFor("2026-11-10"), "Tuesday, 2026-11-10");
});
