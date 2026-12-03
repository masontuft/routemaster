import { test } from "node:test";
import assert from "node:assert";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const routesDirectory = join(dirname(fileURLToPath(import.meta.url)), "../src/routes");

test("route namespace imports use PascalCase aliases", () => {
    const importPattern = /^import \* as ([A-Za-z_$][A-Za-z0-9_$]*) from /gm;
    const routeFiles = readdirSync(routesDirectory).filter((fileName) => {
        return fileName.endsWith(".js");
    });

    for (const fileName of routeFiles) {
        const source = readFileSync(join(routesDirectory, fileName), "utf8");
        for (const match of source.matchAll(importPattern)) {
            assert.match(match[1], /^[A-Z][A-Za-z0-9_$]*$/, `${fileName} uses ${match[1]}`);
        }
    }
});
