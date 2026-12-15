import { test } from "node:test";
import assert from "node:assert";
import { pageList } from "../../src/utils/pagination.js";

test("shows every page number when there are 10 pages or fewer", () => {
    assert.deepStrictEqual(pageList(1, 1), [1]);
    assert.deepStrictEqual(pageList(3, 5), [1, 2, 3, 4, 5]);
    assert.deepStrictEqual(pageList(10, 10), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test("collapses the middle of a long list around the current page", () => {
    assert.deepStrictEqual(pageList(1, 40), [1, 2, 3, "…", 40]);
    assert.deepStrictEqual(pageList(20, 40), [1, "…", 18, 19, 20, 21, 22, "…", 40]);
    assert.deepStrictEqual(pageList(40, 40), [1, "…", 38, 39, 40]);
});

test("shows a single skipped page as its number, not as an ellipsis", () => {
    assert.deepStrictEqual(pageList(5, 40), [1, 2, 3, 4, 5, 6, 7, "…", 40]);
    assert.deepStrictEqual(pageList(36, 40), [1, "…", 34, 35, 36, 37, 38, 39, 40]);
});
