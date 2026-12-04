import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert";
import { testDb } from "./helpers/db.js";
import { seedTestData } from "../src/db/seedTestData.js";
import { normalizeAddress } from "../src/utils/normalize.js";
import { buildRoute, mapsLinks } from "../src/routing/engine.js";
import * as RoutePlan from "../src/models/routePlan.js";

const db = testDb("seeddata");
const pool = db.pool;
const today = new Date("2026-11-03T12:00:00Z");

before(() => {
    return db.reset();
});
beforeEach(() => {
    return db.reset();
});
after(() => {
    return db.close();
});

async function count(sql) {
    const { rows } = await pool.query(sql);
    return Number(rows[0].count);
}

test("seeds customers, requests in every status, and one route for tomorrow", async () => {
    const result = await seedTestData(pool, { today });

    assert.deepStrictEqual(result, { seeded: true, customers: 8, route: "2026-11-04" });

    const { rows } = await pool.query(
        `SELECT request_statuses.name, count(*) FROM service_requests
         JOIN request_statuses ON request_statuses.id = service_requests.status_id
         GROUP BY request_statuses.name ORDER BY request_statuses.name`,
    );
    assert.deepStrictEqual(rows.map((row) => {
        return [row.name, Number(row.count)];
    }), [["Cancelled", 1], ["Completed", 1], ["Requested", 3], ["Scheduled", 3]]);

    assert.strictEqual(await count("SELECT count(*) FROM route_stops"), 3);
    assert.strictEqual(await count("SELECT count(*) FROM properties WHERE latitude IS NULL"), 0);
    assert.strictEqual(await count("SELECT count(*) FROM area_days"), 6);
});

test("a second run adds nothing", async () => {
    await seedTestData(pool, { today });
    const before = await count("SELECT count(*) FROM service_requests");

    assert.deepStrictEqual(await seedTestData(pool, { today }), { seeded: false });
    assert.strictEqual(await count("SELECT count(*) FROM service_requests"), before);
    assert.strictEqual(await count("SELECT count(*) FROM customers"), 8);
});

test("sample addresses and map points form two nearby clusters and a usable route", async () => {
    await seedTestData(pool, { today });
    const { rows: properties } = await pool.query(
        `SELECT properties.*, subdivisions.name AS area FROM properties
         JOIN subdivisions ON subdivisions.id = properties.subdivision_id`,
    );

    assert.strictEqual(properties.length, 8);
    assert.strictEqual(new Set(properties.map((property) => {
        return property.street;
    })).size, 8);
    for (const property of properties) {
        assert.strictEqual(property.city, "Idaho Falls");
        assert.strictEqual(property.zip, "83402");
        assert.strictEqual(property.address_normalized, normalizeAddress(property.street));
        assert.strictEqual(property.geocode_status, "ok");
        assert.match(property.notes, /Sample location: .*Fictional customer/);
        assert.ok(property.latitude > 43.46 && property.latitude < 43.50);
        assert.ok(property.longitude > -112.06 && property.longitude < -112.02);
    }
    for (const area of ["Willow Creek", "Heron Landing"]) {
        const points = properties.filter((property) => {
            return property.area === area;
        });
        assert.strictEqual(points.length, 4);
        const latitudes = points.map((point) => {
            return point.latitude;
        });
        const longitudes = points.map((point) => {
            return point.longitude;
        });
        assert.ok(Math.max(...latitudes) - Math.min(...latitudes) < 0.01);
        assert.ok(Math.max(...longitudes) - Math.min(...longitudes) < 0.02);
    }

    const saved = await RoutePlan.findForDay(pool, 1, "2026-11-04");
    const booked = await RoutePlan.bookedForDay(pool, 1, "2026-11-04");
    assert.strictEqual(saved.start_address, "308 Constitution Way, Idaho Falls, ID 83402");
    const route = buildRoute({ lat: 43.4940857, lng: -112.0384641 }, booked.map((job) => {
        return { requestId: job.request_id, lat: job.latitude, lng: job.longitude };
    }), { startTime: "08:00", serviceMinutes: 20 });
    assert.strictEqual(route.stops.length, 3);
    assert.ok(Number.isFinite(route.totals.miles) && route.totals.miles > 0);
    const links = mapsLinks([saved.start_address, ...saved.stops.map((stop) => {
        return `${stop.street}, ${stop.city}, ID ${stop.zip}`;
    })]);
    assert.ok(links.every((link) => {
        return !link.url.includes("Riverbend") && link.url.includes("Idaho+Falls");
    }));
});
