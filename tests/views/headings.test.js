import { test } from "node:test";
import assert from "node:assert";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chicagoProblems } from "../helpers/chicago.js";

const views = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "views");

async function ejsFiles(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    const nested = await Promise.all(entries.map((entry) => {
        const full = path.join(dir, entry.name);
        return entry.isDirectory() ? ejsFiles(full) : [full];
    }));
    return nested.flat().filter((file) => {
        return file.endsWith(".ejs");
    });
}

test("the checker accepts correct headings and rejects wrong ones", () => {
    assert.deepStrictEqual(chicagoProblems("Tips for Writing Code without Shortcuts"), []);
    assert.deepStrictEqual(chicagoProblems("Building a Mobile-First Layout: Why Small Screens Come First"), []);
    assert.deepStrictEqual(chicagoProblems("Or Create a New Customer"), []);
    assert.strictEqual(chicagoProblems("Tips For Writing Code").length, 1);
    assert.strictEqual(chicagoProblems("page not found").length, 3);
    assert.strictEqual(chicagoProblems("Welcome to the site").length, 1);
});

test("static headings, buttons and legends in every view use modified Chicago case", async () => {
    const found = [];
    let checked = 0;

    for (const file of await ejsFiles(views)) {
        const source = await readFile(file, "utf8");
        const pattern = /<(h[1-6]|button|legend)\b[^>]*>([^<]*)<\/\1>/g;

        for (const match of source.matchAll(pattern)) {
            const text = match[2].trim();

            if (text && !text.includes("<%")) {
                checked += 1;
                found.push(...chicagoProblems(text).map((problem) => {
                    return `${path.relative(views, file)}: ${problem}`;
                }));
            }
        }
    }

    assert.ok(checked > 40, `only ${checked} headings found`);
    assert.deepStrictEqual(found, []);
});
