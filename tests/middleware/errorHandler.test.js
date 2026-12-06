import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import assert from "node:assert";
import express from "express";
import session from "express-session";
import request from "supertest";
import createApp from "../../src/app.js";
import errorHandler from "../../src/middleware/errorHandler.js";
import { listen } from "../helpers/listen.js";
// The view's <h1> is filled in at run time, so the scan of static headings cannot see these.
import { chicagoProblems } from "../helpers/chicago.js";

const views = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "views");
const FORM = "application/x-www-form-urlencoded";
const BAD_REQUEST = "Bad Request";
const TOO_MUCH = "Too Much Data Sent";
const UNSUPPORTED = "Unsupported Format";

let server;

before(async () => {
    server = await listen(createApp({ sessionSecret: "test-secret", store: new session.MemoryStore() }));
});

after(() => {
    server.close();
});

function post(contentType, body) {
    return request(server).post("/login").set("Content-Type", contentType).send(body);
}

// Each request is one a library refuses before any of the app's own code runs.
const refused = [
    ["a badly encoded token path", 400, BAD_REQUEST, () => {
        return request(server).get("/l/%E0%A4%A");
    }],
    ["a badly encoded company path", 400, BAD_REQUEST, () => {
        return request(server).get("/w/%ff");
    }],
    ["a body that is not the gzip it says it is", 400, BAD_REQUEST, () => {
        return post(FORM, "not gzip").set("Content-Encoding", "gzip");
    }],
    ["a failed precondition on a static file", 412, BAD_REQUEST, () => {
        return request(server).get("/css/main.css").set("If-Match", "\"nope\"");
    }],
    ["too many form fields", 413, TOO_MUCH, () => {
        return post(FORM, "a=1&".repeat(5001));
    }],
    ["a form over the size limit", 413, TOO_MUCH, () => {
        return post(FORM, `a=${"x".repeat(110000)}`);
    }],
    ["an unsupported charset", 415, UNSUPPORTED, () => {
        return post(`${FORM}; charset=koi8-r`, "a=1");
    }],
    ["an unsupported content encoding", 415, UNSUPPORTED, () => {
        return post(FORM, "a=1").set("Content-Encoding", "compress");
    }],
    ["a range past the end of a static file", 416, BAD_REQUEST, () => {
        return request(server).get("/css/main.css").set("Range", "bytes=99999999-");
    }],
];

for (const [name, status, heading, send] of refused) {
    test(`${name} answers ${status} with its own page and is not logged as an error`, async (t) => {
        const logged = t.mock.method(console, "error", () => {});
        const warned = t.mock.method(console, "warn", () => {});
        const res = await send();

        assert.strictEqual(res.status, status);
        // A static file error would otherwise keep the file's content type.
        assert.match(res.headers["content-type"], /^text\/html/);
        assert.ok(res.text.includes(`<h1>${heading}</h1>`), res.text);
        assert.deepStrictEqual(chicagoProblems(heading), []);
        assert.match(res.text, new RegExp(`<p class="code" aria-hidden="true">${status}</p>`));
        assert.match(res.text, /<body class="loud">/);
        assert.strictEqual(logged.mock.callCount(), 0);
        // Only a 413 gets a line: it can mean one of the app's own limits is too low.
        assert.strictEqual(warned.mock.callCount(), status === 413 ? 1 : 0);
    });
}

test("the line for a 413 names the limit and nothing the request carried", async (t) => {
    const warned = t.mock.method(console, "warn", () => {});

    await post(FORM, "secretField=1&".repeat(5001));
    await post(FORM, `secretField=${"x".repeat(110000)}`);

    assert.deepStrictEqual(warned.mock.calls.map((call) => {
        return call.arguments;
    }), [
        ["Refused a POST request as too large (413, parameters.too.many)."],
        ["Refused a POST request as too large (413, entity.too.large)."],
    ]);
});

test("a token in a badly encoded path reaches neither the page nor the log", async (t) => {
    const logged = t.mock.method(console, "error", () => {});
    const res = await request(server).get("/l/secretToken%");

    assert.strictEqual(res.status, 400);
    assert.doesNotMatch(res.text, /secretToken/);
    assert.strictEqual(logged.mock.callCount(), 0);
});

// A status the app has no page for is a fault on this side, even when the error carries a 4xx of its own, such as
// one passed on from an outside service.
for (const status of [undefined, 401, 418, 503]) {
    test(`an error with status ${status} still answers 500 and is logged`, async (t) => {
        const logged = t.mock.method(console, "error", () => {});
        const app = express();
        app.set("view engine", "ejs");
        app.set("views", views);
        app.get("/boom", () => {
            const error = new Error("upstream detail");
            error.status = status;
            throw error;
        });
        app.use(errorHandler);
        const boom = await listen(app);
        t.after(() => {
            boom.close();
        });

        const res = await request(boom).get("/boom");

        assert.strictEqual(res.status, 500);
        assert.match(res.text, /Something Went Wrong/);
        assert.strictEqual(logged.mock.callCount(), 1);
    });
}
