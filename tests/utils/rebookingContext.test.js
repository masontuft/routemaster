import { test } from "node:test";
import assert from "node:assert/strict";
import { rebookingContext } from "../../src/utils/rebookingContext.js";

test("service-day setup and return links preserve a validated year and area choice", () => {
    for (const choice of [7, "all"]) {
        const context = rebookingContext({ rebookingYear: "2027", rebookingArea: choice });
        assert.equal(context.returnUrl, `/staff/rebooking?areaId=${choice}&year=2027`);
        assert.equal(context.query, `?rebookingYear=2027&rebookingArea=${choice}`);
        assert.equal(context.areasUrl, `${choice === "all" ? "/staff/areas" : "/staff/areas/7"}${context.query}`);
    }
});

test("invalid rebooking context cannot become a return link", () => {
    for (const values of [
        {}, { rebookingYear: "2027", rebookingArea: "https://example.com" },
        { rebookingYear: "2027", rebookingArea: "0" }, { rebookingYear: "2027x", rebookingArea: "all" },
        { rebookingYear: "2101", rebookingArea: "all" }, { rebookingYear: "1999", rebookingArea: "all" },
    ]) {
        assert.equal(rebookingContext(values), null);
    }
});
