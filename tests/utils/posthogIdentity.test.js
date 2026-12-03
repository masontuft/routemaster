import { test } from "node:test";
import assert from "node:assert";
import { identifyProperties } from "../../src/utils/posthogIdentity.js";

test("identifyProperties sends only the role and company", () => {
    const user = { id: 7, email: "pat@example.com", displayName: "Pat", role: "staff", companyId: 3 };

    assert.deepEqual(identifyProperties(user), { role: "staff", company_id: 3 });
});

test("identifyProperties never carries the email or a name, whatever fields the user gains", () => {
    const user = { id: 7, email: "pat@example.com", displayName: "pat@example.com", phone: "555", role: "admin", companyId: 1 };
    const sent = JSON.stringify(identifyProperties(user));

    assert.ok(!sent.includes("pat@example.com"));
    assert.ok(!sent.includes("555"));
});
