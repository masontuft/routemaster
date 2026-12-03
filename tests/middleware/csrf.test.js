import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import createApp from "../../src/app.js";

test("browser actions reject missing and invalid CSRF tokens before their handlers run", async () => {
    const app = createApp({ sessionSecret: "test-secret" });
    const agent = request.agent(app);
    await agent.get("/login");

    for (const path of ["/register", "/login", "/logout", "/account/email", "/admin/customers", "/contact", "/schedule"]) {
        for (const body of [{}, { _csrf: "invalid-token" }]) {
            const response = await agent.post(path).type("form").send(body);
            assert.equal(response.status, 403, path);
        }
    }
});

test("a CSRF token from another session is rejected", async () => {
    const app = createApp({ sessionSecret: "test-secret" });
    const first = request.agent(app);
    const second = request.agent(app);
    const page = await first.get("/login");
    const token = page.text.match(/name="_csrf" value="([^"]+)"/)[1];
    await second.get("/login");

    const response = await second.post("/logout").type("form").send({ _csrf: token });
    assert.equal(response.status, 403);
});

test("a valid CSRF token lets the browser action run", async () => {
    const agent = request.agent(createApp({ sessionSecret: "test-secret" }));
    const page = await agent.get("/login");
    const token = page.text.match(/name="_csrf" value="([^"]+)"/)[1];

    const response = await agent.post("/logout").type("form").send({ _csrf: token });
    assert.equal(response.status, 302);
    assert.equal(response.headers.location, "/");
});
