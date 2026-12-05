import { test } from "node:test";
import assert from "node:assert";
import http from "node:http";
import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { listen } from "./listen.js";

const testsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// listen() with no arguments, or on port 0 without the loopback address after it.
const HOSTLESS_LISTEN = /\.listen\((\)|0(?!, "127\.0\.0\.1"))/;

test("the helper binds the loopback address that supertest connects to", async () => {
    const server = await listen(http.createServer());

    try {
        assert.strictEqual(server.address().address, "127.0.0.1");
    } finally {
        server.close();
    }
});

test("no test file starts a server on every address", () => {
    const offenders = readdirSync(testsFolder, { recursive: true })
        .filter((file) => {
            return file.endsWith(".js");
        })
        .filter((file) => {
            return HOSTLESS_LISTEN.test(readFileSync(path.join(testsFolder, file), "utf8"));
        });

    assert.deepStrictEqual(offenders.sort(), [], "use listen() from tests/helpers/listen.js");
});
