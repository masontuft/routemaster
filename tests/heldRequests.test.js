import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert";
import request from "supertest";
import { testDb } from "./helpers/db.js";
import { listen } from "./helpers/listen.js";
import createApp from "../src/app.js";
import * as User from "../src/models/user.js";
import * as Customer from "../src/models/customer.js";
import * as Property from "../src/models/property.js";
import * as ServiceRequest from "../src/models/serviceRequest.js";
import * as Lead from "../src/models/lead.js";
import { hashPassword } from "../src/utils/password.js";

const db = testDb("heldrequests");
const pool = db.pool;
let app;
let server;

before(() => {
    return db.reset();
});
beforeEach(async () => {
    await db.reset();
    server?.close();
    app?.locals.sessionStore.close();
    app = createApp({ pool, sessionSecret: "test-secret" });
    server = await listen(app);
});
after(async () => {
    server?.close();
    app?.locals.sessionStore.close();
    await db.close();
});

async function tokenFrom(agent, pagePath) {
    const res = await agent.get(pagePath);
    return res.text.match(/name="_csrf" value="([^"]+)"/)[1];
}

async function post(agent, pagePath, action, fields) {
    const _csrf = await tokenFrom(agent, pagePath);
    return agent.post(action).type("form").send({ _csrf, ...fields });
}

async function loginAs(agent, email, roleName) {
    await User.create(pool, { companyId: 1, email, passwordHash: await hashPassword("longenough"), roleName });
    return post(agent, "/login", "/login", { email, password: "longenough" });
}

async function staffAgent(roleName = "owner") {
    const agent = request.agent(server);
    await loginAs(agent, `${roleName}@example.com`, roleName);
    return agent;
}

function daysAhead(days) {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function matchedRequest(name = "Ann Lee", street = "12 Oak Street", phone = "208-555-0101") {
    const customerId = await Customer.create(pool, 1, { name, phone });
    const propertyId = await Property.create(pool, customerId, { street, city: "Rexburg" });
    const id = await ServiceRequest.create(pool, 1, {
        customerId, propertyId, serviceTypeId: 1, preferredDate: daysAhead(10),
    });
    return { id, customerId, propertyId };
}

// Asking again with the same details reuses the lead, as the public form does.
async function unmatchedRequest(contact = { name: "Cy Doe", phone: "208-555-0303", address: "7 Birch Lane" }) {
    const leadId = await Lead.findOrCreate(pool, 1, contact);
    return ServiceRequest.create(pool, 1, { serviceTypeId: 1, preferredDate: daysAhead(10), leadId });
}

async function statusOf(id) {
    const { rows } = await pool.query(
        `SELECT request_statuses.name FROM service_requests
         JOIN request_statuses ON request_statuses.id = service_requests.status_id
         WHERE service_requests.id = $1`, [id]);
    return rows[0].name;
}

const BLANK = { name: "", phone: "", address: "9 Held Road" };

test("staff can fix a held request's name, phone, street and day, and it is recorded", async () => {
    const id = await unmatchedRequest(BLANK);
    const agent = await staffAgent();

    const form = await agent.get(`/staff/requests/${id}/edit`);
    assert.strictEqual(form.status, 200);
    assert.match(form.text, /name="address" maxlength="120" value="9 Held Road"/);

    const saved = await post(agent, `/staff/requests/${id}/edit`, `/staff/requests/${id}/edit`, {
        name: "Dee Fixed", phone: "208-555-0144", address: "9 Held Rd", preferredDate: "2025-10-14",
    });
    assert.strictEqual(saved.status, 302);

    const shown = await agent.get(`/staff/requests/${id}`);
    assert.match(shown.text, /Dee Fixed/);
    assert.match(shown.text, /Preferred Date<\/dt><dd>2025-10-14/);
    assert.match(shown.text, /Details edited by staff/);
    const lead = await pool.query("SELECT name_normalized, address_normalized FROM leads");
    assert.deepStrictEqual(lead.rows, [{ name_normalized: "dee fixed", address_normalized: "9 held rd" }]);
    assert.strictEqual(await statusOf(id), "Needs Review");
});

test("a bad edit shows the errors and changes nothing", async () => {
    const id = await unmatchedRequest();
    const agent = await staffAgent();

    const res = await post(agent, `/staff/requests/${id}/edit`, `/staff/requests/${id}/edit`, {
        name: " ", phone: "123", address: "", preferredDate: "2025-02-30",
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.text, /Enter a name/);
    assert.match(res.text, /at least 10 digits/);
    assert.match(res.text, /Enter a street address/);
    assert.match(res.text, /Choose a valid date/);
    const lead = await pool.query("SELECT name FROM leads");
    assert.strictEqual(lead.rows[0].name, "Cy Doe");
});

test("an edit that would copy another waiting entry is refused", async () => {
    await unmatchedRequest({ name: "Cy Doe", phone: "208-555-0303", address: "7 Birch Lane" });
    const id = await unmatchedRequest(BLANK);
    const agent = await staffAgent();

    const res = await post(agent, `/staff/requests/${id}/edit`, `/staff/requests/${id}/edit`, {
        name: "Cy Doe", phone: "208-555-0303", address: "7 Birch Lane", preferredDate: daysAhead(5),
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.text, /Another waiting entry already has this name/);
});

test("a matched request cannot be edited", async () => {
    const { id } = await matchedRequest();
    const agent = await staffAgent();

    const form = await agent.get(`/staff/requests/${id}/edit`);
    assert.strictEqual(form.status, 302);
    assert.strictEqual(form.headers.location, `/staff/requests/${id}`);
    const res = await post(agent, `/staff/requests/${id}`, `/staff/requests/${id}/edit`, {
        name: "Nope", phone: "", address: "1 Nope St", preferredDate: daysAhead(5),
    });
    assert.strictEqual(res.status, 302);
});

test("the match page ticks the property on the street that was typed", async () => {
    const { propertyId } = await matchedRequest("Ann Lee", "12 Oak Street");
    const id = await unmatchedRequest({ name: "", phone: "", address: "12 Oak St" });
    const agent = await staffAgent();

    const page = await agent.get(`/staff/requests/${id}/match`);

    assert.match(page.text, /A customer already has this street/);
    assert.match(page.text, new RegExp(`value="${propertyId}" checked> 12 Oak Street, Rexburg \\(same street\\)`));
});

test("a request with no name cannot become a new customer until it is edited", async () => {
    const id = await unmatchedRequest(BLANK);
    const agent = await staffAgent();

    const res = await post(agent, `/staff/requests/${id}/match`, `/staff/requests/${id}/match/new`, {
        city: "Rexburg", zip: "",
    });

    assert.strictEqual(res.status, 400);
    assert.match(res.text, /has no name/);
    assert.strictEqual(await statusOf(id), "Needs Review");
    assert.strictEqual((await pool.query("SELECT 1 FROM customers")).rowCount, 0);
});

test("a dispatcher cannot edit a held request, and does not see the link", async () => {
    const id = await unmatchedRequest(BLANK);
    const agent = await staffAgent("dispatcher");

    assert.strictEqual((await agent.get(`/staff/requests/${id}/edit`)).status, 403);
    const res = await post(agent, `/staff/requests/${id}`, `/staff/requests/${id}/edit`, {
        name: "Dee Fixed", phone: "", address: "9 Held Rd", preferredDate: daysAhead(5),
    });
    assert.strictEqual(res.status, 403);
    assert.doesNotMatch((await agent.get(`/staff/requests/${id}`)).text, /Edit Details/);
    assert.match((await agent.get(`/staff/requests/${id}`)).text, /Match to a Customer/);
});

async function statusAndLinks(id) {
    const { rows } = await pool.query(
        `SELECT request_statuses.name AS status, service_requests.customer_id, service_requests.property_id
         FROM service_requests JOIN request_statuses ON request_statuses.id = service_requests.status_id
         WHERE service_requests.id = $1`, [id]);
    return rows[0];
}

test("a held request can add its street as a second property of a customer and match to it", async () => {
    const { customerId } = await matchedRequest("Ann Lee", "12 Oak Street");
    const id = await unmatchedRequest({ name: "Ann Lee", phone: "", address: "40 Pine Road" });
    const other = await unmatchedRequest({ name: "Ann Lee", phone: "", address: "40 Pine Road" });
    await pool.query("UPDATE service_requests SET preferred_date = preferred_date + 7 WHERE id = $1", [other]);
    const agent = await staffAgent("dispatcher");

    const res = await post(agent, `/staff/requests/${id}/match`, `/staff/requests/${id}/match/add-property`, {
        customerId, city: "Rexburg", zip: "83440",
    });

    assert.strictEqual(res.status, 302);
    const links = await statusAndLinks(id);
    assert.strictEqual(links.status, "Requested");
    assert.strictEqual(links.customer_id, customerId);
    const added = await pool.query("SELECT street, city, zip FROM properties WHERE id = $1", [links.property_id]);
    assert.deepStrictEqual(added.rows, [{ street: "40 Pine Road", city: "Rexburg", zip: "83440" }]);
    assert.strictEqual((await statusAndLinks(other)).property_id, links.property_id);
    assert.strictEqual((await pool.query("SELECT 1 FROM customers")).rowCount, 1);
});

test("adding a street the customer already has, or one with no city, matches nothing", async () => {
    const { customerId } = await matchedRequest("Ann Lee", "12 Oak Street");
    const id = await unmatchedRequest({ name: "Ann Lee", phone: "", address: "12 Oak St" });
    const agent = await staffAgent();

    const dup = await post(agent, `/staff/requests/${id}/match`, `/staff/requests/${id}/match/add-property`, {
        customerId, city: "Rexburg", zip: "",
    });
    assert.strictEqual(dup.status, 400);
    assert.match(dup.text, /already has this street/);

    const noCity = await post(agent, `/staff/requests/${id}/match`, `/staff/requests/${id}/match/add-property`, {
        customerId, city: "", zip: "",
    });
    assert.strictEqual(noCity.status, 400);
    assert.match(noCity.text, /Enter a city/);
    assert.strictEqual((await statusAndLinks(id)).status, "Needs Review");
    assert.strictEqual((await pool.query("SELECT 1 FROM properties")).rowCount, 1);
});

test("another company's customer, or no customer, cannot be used", async () => {
    await pool.query("INSERT INTO companies (name, slug) VALUES ('Other Co', 'other-co')");
    const company = (await pool.query("SELECT id FROM companies WHERE slug = 'other-co'")).rows[0].id;
    const foreign = await Customer.create(pool, company, { name: "Zed Far", phone: "208-555-0999" });
    const id = await unmatchedRequest();
    const agent = await staffAgent();

    for (const customerId of [foreign, "", "abc"]) {
        const res = await post(agent, `/staff/requests/${id}/match`, `/staff/requests/${id}/match/add-property`, {
            customerId, city: "Rexburg", zip: "",
        });
        assert.strictEqual(res.status, 400);
        assert.match(res.text, /Choose a customer from the list/);
    }
    assert.strictEqual((await statusAndLinks(id)).status, "Needs Review");
});

test("the match page offers the add-street form, filled from the import note's city and ZIP", async () => {
    await matchedRequest("Ann Lee", "12 Oak Street");
    const id = await unmatchedRequest({ name: "Ann Lee", phone: "", address: "40 Pine Road" });
    await pool.query("UPDATE service_requests SET notes = $2 WHERE id = $1", [
        id, "Imported from spreadsheet (batch 3), row 5: details missing or unclear. City: Idaho Falls ZIP: 83402 Sheet notes: gate",
    ]);
    const agent = await staffAgent();

    const page = await agent.get(`/staff/requests/${id}/match`);

    assert.match(page.text, /Add This Street to a Customer/);
    assert.match(page.text, /match\/add-property/);
    assert.match(page.text, /name="city" maxlength="80" value="Idaho Falls"/);
    assert.match(page.text, /name="zip" maxlength="10" value="83402"/);
});

test("the add-street form is not offered for a customer who already has the street", async () => {
    const { customerId } = await matchedRequest("Ann Lee", "12 Oak Street");
    const other = await Customer.create(pool, 1, { name: "Ann Leeds", phone: "208-555-0188" });
    const id = await unmatchedRequest({ name: "Ann Lee", phone: "", address: "12 Oak St" });
    const agent = await staffAgent();

    const page = await agent.get(`/staff/requests/${id}/match`);

    assert.match(page.text, new RegExp(`name="customerId" value="${other}"`));
    assert.doesNotMatch(page.text, new RegExp(`name="customerId" value="${customerId}"`));
});
