import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert";
import request from "supertest";
import { testDb } from "./helpers/db.js";
import { listen } from "./helpers/listen.js";
import createApp from "../src/app.js";
import * as User from "../src/models/user.js";
import * as Customer from "../src/models/customer.js";
import * as Property from "../src/models/property.js";
import * as Area from "../src/models/area.js";
import { hashPassword } from "../src/utils/password.js";

const db = testDb("staffprops");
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

async function agentFor(roleName, companyId = 1) {
    const agent = request.agent(server);
    const email = `${roleName}${companyId}@example.com`;
    await User.create(pool, { companyId, email, passwordHash: await hashPassword("longenough"), roleName });
    const page = await agent.get("/login");
    const _csrf = page.text.match(/name="_csrf" value="([^"]+)"/)[1];
    await agent.post("/login").type("form").send({ _csrf, email, password: "longenough" });
    return agent;
}

test("lists a property with its customer, address, city, ZIP code and area", async () => {
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    const propertyId = await Property.create(pool, ann, { street: "12 Oak Street", city: "Rexburg", zip: "83440" });
    const areaId = await Area.create(pool, 1, "North Hills");
    await pool.query("UPDATE properties SET subdivision_id = $1 WHERE id = $2", [areaId, propertyId]);

    const res = await (await agentFor("dispatcher")).get("/staff/properties");

    assert.strictEqual(res.status, 200);
    for (const text of ["Ann Lee", "12 Oak Street", "Rexburg", "83440", "North Hills"]) {
        assert.ok(res.text.includes(text), `missing ${text}`);
    }
    assert.ok(res.text.includes(`/staff/customers/${ann}`));
    assert.ok(res.text.includes(`/staff/properties/${propertyId}/edit`));
});

test("still lists a property that has no area, city or ZIP code", async () => {
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    await pool.query(
        "INSERT INTO properties (customer_id, street, address_normalized) VALUES ($1, '5 Pine Road', '5 pine road')",
        [ann],
    );

    const res = await (await agentFor("owner")).get("/staff/properties");

    assert.ok(res.text.includes("5 Pine Road"));
    assert.ok(res.text.includes("—"));
});

test("shows only the signed-in company's properties", async () => {
    await pool.query("INSERT INTO companies (name, slug) VALUES ('Second Co', 'second-co')");
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    await Property.create(pool, ann, { street: "12 Oak Street", city: "Rexburg", zip: "83440" });
    const bo = await Customer.create(pool, 2, { name: "Bo Kim", phone: "(208) 555-0202" });
    await Property.create(pool, bo, { street: "9 Elm Street", city: "Rigby", zip: "83442" });

    const res = await (await agentFor("dispatcher")).get("/staff/properties");

    assert.ok(res.text.includes("12 Oak Street"));
    assert.ok(!res.text.includes("9 Elm Street"));
    assert.ok(!res.text.includes("Bo Kim"));
});

test("says so when there are no properties", async () => {
    const res = await (await agentFor("dispatcher")).get("/staff/properties");
    assert.ok(res.text.includes("No properties yet."));
});

test("refuses people who are not staff", async () => {
    const anonymous = await request(server).get("/staff/properties");
    assert.notStrictEqual(anonymous.status, 200);

    const customer = await (await agentFor("customer")).get("/staff/properties");
    assert.notStrictEqual(customer.status, 200);
});

// 55 properties on one customer, streets "001 Test Road" to "055 Test Road", so the sort order is easy to predict.
async function addManyProperties() {
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    await pool.query(
        `INSERT INTO properties (customer_id, street, address_normalized)
         SELECT $1, lpad(n::text, 3, '0') || ' Test Road', lpad(n::text, 3, '0') || ' test road'
         FROM generate_series(1, 55) AS n`,
        [ann],
    );
}

test("searches by customer name, street and city", async () => {
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    const bo = await Customer.create(pool, 1, { name: "Bo Kim", phone: "(208) 555-0202" });
    await Property.create(pool, ann, { street: "12 Oak Street", city: "Rexburg", zip: "83440" });
    await Property.create(pool, bo, { street: "9 Elm Street", city: "Rigby", zip: "83442" });
    const agent = await agentFor("dispatcher");

    const byName = await agent.get("/staff/properties?q=bo+kim");
    assert.ok(byName.text.includes("9 Elm Street") && !byName.text.includes("12 Oak Street"));

    const byStreet = await agent.get("/staff/properties?q=oak");
    assert.ok(byStreet.text.includes("12 Oak Street") && !byStreet.text.includes("9 Elm Street"));

    const byCity = await agent.get("/staff/properties?q=rigby");
    assert.ok(byCity.text.includes("9 Elm Street") && !byCity.text.includes("12 Oak Street"));

    const none = await agent.get("/staff/properties?q=zzz");
    assert.ok(none.text.includes("No properties found."));
});

test("a search with a percent sign is a literal, not a wildcard", async () => {
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    await Property.create(pool, ann, { street: "12 Oak Street", city: "Rexburg", zip: "83440" });

    const res = await (await agentFor("dispatcher")).get("/staff/properties?q=%25");

    assert.ok(!res.text.includes("12 Oak Street"));
});

test("a blank search keeps properties that have no city", async () => {
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    await pool.query(
        "INSERT INTO properties (customer_id, street, address_normalized) VALUES ($1, '5 Pine Road', '5 pine road')",
        [ann],
    );

    const res = await (await agentFor("dispatcher")).get("/staff/properties?q=+");

    assert.ok(res.text.includes("5 Pine Road"));
});

test("pages hold 50 properties and the links walk between them", async () => {
    await addManyProperties();
    const agent = await agentFor("dispatcher");

    const first = await agent.get("/staff/properties");
    assert.ok(first.text.includes("001 Test Road") && first.text.includes("050 Test Road"));
    assert.ok(!first.text.includes("051 Test Road"));
    assert.ok(first.text.includes('href="/staff/properties?page=2"'));
    assert.ok(!first.text.includes('rel="prev"'));

    const second = await agent.get("/staff/properties?page=2");
    assert.ok(second.text.includes("051 Test Road") && second.text.includes("055 Test Road"));
    assert.ok(!second.text.includes("050 Test Road"));
    assert.ok(second.text.includes('href="/staff/properties"'));
    assert.ok(!second.text.includes('rel="next"'));
});

test("page links number every page and mark the current one", async () => {
    await addManyProperties();

    const res = await (await agentFor("dispatcher")).get("/staff/properties");

    assert.ok(res.text.includes('href="/staff/properties?page=2"'));
    assert.ok(res.text.includes('aria-current="page"'));
    assert.ok(!res.text.includes('href="/staff/properties?page=3"'));
});

test("a page past the end lands on the last page, and a bad page number means page 1", async () => {
    await addManyProperties();
    const agent = await agentFor("dispatcher");

    const past = await agent.get("/staff/properties?page=9");
    assert.ok(past.text.includes("055 Test Road"));
    assert.ok(past.text.includes('rel="prev"'));
    assert.ok(!past.text.includes('rel="next"'));

    const bad = await agent.get("/staff/properties?page=abc");
    assert.ok(bad.text.includes("001 Test Road"));
});

test("no page links when everything fits on one page", async () => {
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    await Property.create(pool, ann, { street: "12 Oak Street", city: "Rexburg", zip: "83440" });

    const res = await (await agentFor("dispatcher")).get("/staff/properties");

    assert.ok(!res.text.includes('class="pager"'));
});

test("paging keeps the search term in the links", async () => {
    await addManyProperties();

    const res = await (await agentFor("dispatcher")).get("/staff/properties?q=test");

    assert.ok(res.text.includes('href="/staff/properties?q=test&amp;page=2"'));
});

test("the customers list pages the same way and keeps its city filter", async () => {
    await pool.query(
        `INSERT INTO customers (name, name_normalized, company_id)
         SELECT 'Cust ' || lpad(n::text, 3, '0'), 'cust ' || lpad(n::text, 3, '0'), 1 FROM generate_series(1, 55) AS n`,
    );
    const agent = await agentFor("dispatcher");

    const first = await agent.get("/staff/customers");
    assert.ok(first.text.includes("Cust 050") && !first.text.includes("Cust 051"));
    assert.ok(first.text.includes('href="/staff/customers?page=2"'));

    const second = await agent.get("/staff/customers?page=2");
    assert.ok(second.text.includes("Cust 051") && second.text.includes("Cust 055"));
    assert.ok(!second.text.includes("Cust 050"));

    const filtered = await agent.get("/staff/customers?q=cust&needs=city");
    assert.ok(filtered.text.includes("No customers found."));
});

test("the customer count counts a customer with several properties once", async () => {
    const ann = await Customer.create(pool, 1, { name: "Ann Lee", phone: "(208) 555-0101" });
    await Property.create(pool, ann, { street: "12 Oak Street", city: "Rexburg", zip: "83440" });
    await Property.create(pool, ann, { street: "14 Oak Street", city: "Rexburg", zip: "83440" });

    assert.strictEqual(await Customer.countSearch(pool, 1, ""), 1);
    assert.strictEqual(await Customer.countSearch(pool, 2, ""), 0);
    assert.strictEqual(await Property.countForCompany(pool, 1), 2);
    assert.strictEqual(await Property.countForCompany(pool, 1, { term: "14 oak" }), 1);
    assert.strictEqual(await Property.countForCompany(pool, 2), 0);
});

test("the page links show above and below both lists, with different names", async () => {
    await addManyProperties();
    await pool.query(
        `INSERT INTO customers (name, name_normalized, company_id)
         SELECT 'Cust ' || lpad(n::text, 3, '0'), 'cust ' || lpad(n::text, 3, '0'), 1 FROM generate_series(1, 55) AS n`,
    );
    const agent = await agentFor("dispatcher");

    for (const path of ["/staff/properties", "/staff/customers"]) {
        const res = await agent.get(path);
        assert.strictEqual(res.text.split('class="pager"').length - 1, 2, path);
        assert.ok(res.text.includes('aria-label="Pages, top"'));
        assert.ok(res.text.includes('aria-label="Pages, bottom"'));
    }
});

// True when every text appears in the page, in the order given.
function inOrder(html, texts) {
    const positions = texts.map((text) => {
        return html.indexOf(text);
    });
    return positions.every((position, index) => {
        return position !== -1 && (index === 0 || position > positions[index - 1]);
    });
}

async function sortFixture() {
    const zed = await Customer.create(pool, 1, { name: "Zed Adams", phone: "(208) 555-0301" });
    const amy = await Customer.create(pool, 1, { name: "Amy Brown", phone: "(208) 555-0302" });
    const east = await Area.create(pool, 1, "East Side");
    const west = await Area.create(pool, 1, "West Side");
    const one = await Property.create(pool, zed, { street: "10 Birch Lane", city: "Rigby", zip: "83442" });
    const two = await Property.create(pool, amy, { street: "20 Aspen Court", city: "Rexburg", zip: "83440" });
    await pool.query("INSERT INTO properties (customer_id, street, address_normalized) VALUES ($1, '30 Cedar Way', '30 cedar way')", [amy]);
    await pool.query("UPDATE properties SET subdivision_id = $1 WHERE id = $2", [west, one]);
    await pool.query("UPDATE properties SET subdivision_id = $1 WHERE id = $2", [east, two]);
}

test("sorts properties by street by default, and by customer, city or area on request", async () => {
    await sortFixture();
    const agent = await agentFor("dispatcher");

    const street = await agent.get("/staff/properties");
    assert.ok(inOrder(street.text, ["10 Birch Lane", "20 Aspen Court", "30 Cedar Way"]));

    const customer = await agent.get("/staff/properties?sort=customer");
    assert.ok(inOrder(customer.text, ["20 Aspen Court", "30 Cedar Way", "10 Birch Lane"]));

    const city = await agent.get("/staff/properties?sort=city");
    assert.ok(inOrder(city.text, ["20 Aspen Court", "10 Birch Lane", "30 Cedar Way"]), "no city sorts last");

    const area = await agent.get("/staff/properties?sort=area");
    assert.ok(inOrder(area.text, ["20 Aspen Court", "10 Birch Lane", "30 Cedar Way"]), "no area sorts last");
});

test("an unknown sort falls back to the default, and no request text reaches the SQL", async () => {
    await sortFixture();
    const agent = await agentFor("dispatcher");

    for (const sort of ["nope", "street;DROP TABLE properties", "__proto__", "constructor"]) {
        const res = await agent.get(`/staff/properties?sort=${encodeURIComponent(sort)}`);
        assert.strictEqual(res.status, 200, sort);
        assert.ok(inOrder(res.text, ["10 Birch Lane", "20 Aspen Court", "30 Cedar Way"]), sort);
    }

    const repeated = await agent.get("/staff/properties?sort=city&sort=area");
    assert.strictEqual(repeated.status, 200);
});

test("the sort dropdown marks the current choice and the page links keep it", async () => {
    await addManyProperties();

    const res = await (await agentFor("dispatcher")).get("/staff/properties?sort=city");

    assert.ok(res.text.includes('<option value="city" selected>'));
    assert.ok(res.text.includes('href="/staff/properties?sort=city&amp;page=2"'));
    const plain = await (await agentFor("owner")).get("/staff/properties");
    assert.ok(plain.text.includes('href="/staff/properties?page=2"'), "the default sort stays out of the link");
});

test("sorts customers by name, A to Z or Z to A", async () => {
    await sortFixture();
    const agent = await agentFor("dispatcher");

    const up = await agent.get("/staff/customers");
    assert.ok(inOrder(up.text, ["Amy Brown", "Zed Adams"]));

    const down = await agent.get("/staff/customers?sort=name-desc");
    assert.ok(inOrder(down.text, ["Zed Adams", "Amy Brown"]));
    assert.ok(down.text.includes('<option value="name-desc" selected>'));

    const bad = await agent.get("/staff/customers?sort=city");
    assert.ok(inOrder(bad.text, ["Amy Brown", "Zed Adams"]));
});
