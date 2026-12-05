import { test } from "node:test";
import assert from "node:assert/strict";
import { areaCalendar, calendarMonth } from "../../src/utils/areaCalendar.js";

test("month input rejects malformed, repeated and out-of-range values", () => {
    for (const value of ["2026-00", "2026-13", "2026-1", "2026-12-01", "1999-12", "2101-01", ["2026-12"], {}]) {
        assert.equal(calendarMonth(value, "2026-12"), "2026-12");
    }
    assert.equal(calendarMonth("2027-01", "2026-12"), "2027-01");
});

test("month grid handles leap days, Sunday starts, year rollover and stacked areas", () => {
    const assignments = [{ id: 1, name: "North", day: "2028-02-29" }, { id: 2, name: "South", day: "2028-02-29" }];
    const leap = areaCalendar("2028-02", assignments, "2028-02-29");
    assert.equal(leap.days.length, 29);
    assert.deepEqual(leap.days[28].areas, assignments);
    assert.equal(leap.days[28].label, "Tuesday, 2028-02-29");
    assert.equal(leap.hasAssignments, true);
    assert.equal(areaCalendar("2026-02", [], "2026-02-01").offset, 0);
    assert.equal(areaCalendar("2026-02", [], "2026-02-01").days.length, 28);
    assert.equal(areaCalendar("2026-12", [], "2026-12-01").next, "2027-01");
    assert.equal(areaCalendar("2027-01", [], "2027-01-01").previous, "2026-12");
    assert.equal(areaCalendar("2000-01", [], "2026-12-01").previous, null);
    assert.equal(areaCalendar("2100-12", [], "2026-12-01").next, null);
});
