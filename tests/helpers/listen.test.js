import { test } from "node:test";
import assert from "node:assert";
import http from "node:http";
import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { listen } from "./listen.js";

const testsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// Any listen() call whose second argument is not the loopback address, whatever the port.
const HOSTLESS_LISTEN = /\.listen\((?![^,()]*, "127\.0\.0\.1")/;

test("the helper binds the loopback address that supertest connects to", async () => {
    const server = await listen(http.createServer());

    try {
        assert.strictEqual(server.address().address, "127.0.0.1");
    } finally {
        server.close();
    }
});

test("a failed bind rejects instead of handing back a server that is not listening", async () => {
    const refused = Object.assign(new Error("listen EADDRINUSE"), { code: "EADDRINUSE" });
    const application = {
        listen(_port, _host, done) {
            process.nextTick(done, refused);
            return {};
        },
    };

    await assert.rejects(listen(application), { code: "EADDRINUSE" });
});

test("the guard rejects a missing loopback address for a fixed or a variable port", () => {
    // Written in two parts so that the scan below does not read these samples as real calls.
    const call = (args) => {
        return `server.listen${args}`;
    };

    for (const args of ["()", "(0)", "(0, done)", "(port)", "(PORT, done)"]) {
        assert.match(call(args), HOSTLESS_LISTEN, args);
    }

    assert.doesNotMatch(call('(0, "127.0.0.1", done)'), HOSTLESS_LISTEN);
    assert.doesNotMatch(call('(port, "127.0.0.1")'), HOSTLESS_LISTEN);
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
