import { test } from "node:test";
import assert from "node:assert";
import { canDrop, areasToDrag, planDrop } from "../public/js/areaCalendarDrag.js";

test("only days from the first to the last editable day accept a drop", () => {
    assert.strictEqual(canDrop("2027-01-10", "2027-01-10", "2027-02-01"), true);
    assert.strictEqual(canDrop("2027-02-01", "2027-01-10", "2027-02-01"), true);
    assert.strictEqual(canDrop("2027-01-09", "2027-01-10", "2027-02-01"), false);
    assert.strictEqual(canDrop("2027-02-02", "2027-01-10", "2027-02-01"), false);
    assert.strictEqual(canDrop(undefined, "2027-01-10", "2027-02-01"), false);
});

test("dragging a ticked area carries every ticked area, and an unticked one carries only itself", () => {
    assert.deepStrictEqual(areasToDrag("2", ["1", "2", "3"]), ["1", "2", "3"]);
    assert.deepStrictEqual(areasToDrag("9", ["1", "2"]), ["9"]);
    assert.deepStrictEqual(areasToDrag("2", ["2", "2"]), ["2"]);
});

test("a drop from the checklist is an add, and a drop from a day is a move to the new day", () => {
    assert.deepStrictEqual(planDrop({ areaIds: ["1", "2"], fromDay: "" }, "2027-01-12"), {
        areaIds: ["1", "2"], fromDay: "", day: "2027-01-12",
    });
    assert.deepStrictEqual(planDrop({ areaIds: [3], fromDay: "2027-01-11" }, "2027-01-12"), {
        areaIds: ["3"], fromDay: "2027-01-11", day: "2027-01-12",
    });
});

test("a drop that means nothing is ignored: same day, no areas, a bad id, or not our data", () => {
    assert.strictEqual(planDrop({ areaIds: ["1"], fromDay: "2027-01-12" }, "2027-01-12"), null);
    assert.strictEqual(planDrop({ areaIds: [], fromDay: "" }, "2027-01-12"), null);
    assert.strictEqual(planDrop({ areaIds: ["1; DROP"], fromDay: "" }, "2027-01-12"), null);
    assert.strictEqual(planDrop(null, "2027-01-12"), null);
    assert.strictEqual(planDrop("text", "2027-01-12"), null);
});
