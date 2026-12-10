import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import honeypot from "../../src/middleware/honeypot.js";
import contactRoutes from "../../src/routes/contact.js";
import scheduleRoutes from "../../src/routes/schedule.js";
import requestRoutes from "../../src/routes/requests.js";
import createApp from "../../src/app.js";
import { noDb } from "../helpers/noDb.js";

test("the honeypot accepts empty or absent fields and refuses filled or malformed fields", () => {
    for (const value of [undefined, "", "spam", " ", [""], {}, false]) {
        let error;
        honeypot({ body: { website: value } }, {}, (result) => {
            error = result;
        });
        assert.equal(error?.status, value === undefined || value === "" ? undefined : 403);
    }
});

test("each protected form rejects a filled honeypot before querying the database", async () => {
    const app = express();
    let queries = 0;
    app.locals.db = {
        query() {
            queries++;
            throw new Error("A trapped submission must not query the database.");
        },
    };
    app.use(express.urlencoded({ extended: false }));
    app.use((req, res, next) => {
        req.session = { user: { role: "customer", customerId: 1, companyId: 1 } };
        next();
    });
    const limit = (req, res, next) => {
        next();
    };
    // These are the same routers mounted at the bare paths and under each company.
    for (const base of ["", "/w/acme"]) {
        app.use(base || "/", contactRoutes(limit));
        app.use(base || "/", scheduleRoutes(limit));
    }
    app.use(requestRoutes);
    app.use((error, req, res, _next) => {
        if (res.headersSent) {
            return _next(error);
        }

        res.sendStatus(error.status ?? 500);
    });

    for (const path of ["/contact", "/schedule", "/schedule/date", "/requests/1/review",
        "/w/acme/contact", "/w/acme/schedule", "/w/acme/schedule/date"]) {
        const response = await request(app).post(path).type("form").send({ website: "spam.example" });
        assert.equal(response.status, 403, path);
    }
    assert.equal(queries, 0);
});

test("public forms render the trap and legitimate visitors pass it", async () => {
    // noDb has no company 1, so the bare addresses do not redirect here and serve the forms themselves.
    const agent = request.agent(createApp({ sessionSecret: "test-secret", ...noDb() }));

    for (const path of ["/contact", "/schedule"]) {
        const page = await agent.get(path);
        assert.equal(page.status, 200);
        assert.match(page.text, /<div hidden aria-hidden="true">/);
        assert.match(page.text, /name="website"[^>]*tabindex="-1"[^>]*autocomplete="off"/);
        const token = page.text.match(/name="_csrf" value="([^"]+)"/)[1];
        // Invalid normal input reaches form validation rather than the trap, without a database.
        const response = await agent.post(path).type("form").send({ _csrf: token, website: "" });
        assert.equal(response.status, 400);
        const trapped = await agent.post(path).type("form").send({ _csrf: token, website: "spam" });
        assert.equal(trapped.status, 403);
    }
});
