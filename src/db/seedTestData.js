import * as Customer from "../models/customer.js";
import * as Property from "../models/property.js";
import * as Area from "../models/area.js";
import * as ServiceRequest from "../models/serviceRequest.js";
import * as Staff from "../models/staff.js";
import * as DayBoard from "../models/dayBoard.js";
import * as RoutePlan from "../models/routePlan.js";
import { DEFAULT_COMPANY_ID } from "../config/company.js";

// Fictional customers at real public venues in two nearby Idaho Falls clusters. These are test locations, not clients.
// Addresses are listed in docs/setup/local-development.md; points were checked with OpenStreetMap on 2026-12-04.
// Keep the points fixed so seeding never needs a network connection.
export const TEST_ROUTE_START = { address: "308 Constitution Way, Idaho Falls, ID 83402", lat: 43.4940857, lng: -112.0384641 };
const AREAS = ["Willow Creek", "Heron Landing"];
export const TEST_CUSTOMERS = [
    { name: "Avery Holt", street: "457 W Broadway St", place: "Idaho Falls Public Library", area: 0, lat: 43.4913694, lng: -112.0425194, outcome: "Scheduled" },
    { name: "Blake Ortiz", street: "450 A St", place: "Colonial Theater", area: 0, lat: 43.4926655, lng: -112.0408188, outcome: "Scheduled" },
    { name: "Casey Lindqvist", street: "200 N Eastern Ave", place: "Museum of Idaho", area: 0, lat: 43.490512, lng: -112.03836, outcome: "Scheduled" },
    { name: "Drew Maddox", street: "2940 Carnival Way", place: "Idaho Falls Zoo", area: 1, lat: 43.4719716, lng: -112.0409791, outcome: "Requested" },
    { name: "Emery Castellanos", street: "535 W 21st St", place: "Senior Citizens Community Center", area: 1, lat: 43.479113, lng: -112.044537, outcome: "Requested" },
    { name: "Finley Broadbent", street: "390 Rogers St", place: "Joe Marmo / Wayne Lehto Ice Arena", area: 1, lat: 43.4718421, lng: -112.0385578, outcome: "Requested" },
    { name: "Gray Nakamura", street: "300 S Capital Ave", place: "The Art Museum of Eastern Idaho", area: 0, lat: 43.489658, lng: -112.044706, outcome: "Completed" },
    { name: "Harper Quist", street: "2800 S Boulevard", place: "Tautphaus Park", area: 1, lat: 43.472763, lng: -112.033681, outcome: "Cancelled" },
];
const SERVICE_MINUTES = 20;
const MARKER_EMAIL = "seed.customer1@example.com";

function isoDay(today, offset) {
    return new Date(today.getTime() + offset * 86400000).toISOString().slice(0, 10);
}

// Straight-line miles between two map points, enough for believable numbers on a seeded route.
function miles(from, to) {
    const radius = 3958.8;
    const rad = Math.PI / 180;
    const a = Math.sin(((to.lat - from.lat) * rad) / 2) ** 2
        + Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * Math.sin(((to.lng - from.lng) * rad) / 2) ** 2;
    return 2 * radius * Math.asin(Math.sqrt(a));
}

// Adds the sample customers, areas, requests in every status, and one built route for tomorrow. Dates are relative
// to today, so the data never goes stale. Returns { seeded: false } when it has already run: the first sample
// customer's email is the marker. Not transactional, so after a failed run start over with --reset.
export async function seedTestData(pool, { today = new Date(), dispatcherId = null } = {}) {
    const marker = await pool.query("SELECT 1 FROM customers WHERE email = $1", [MARKER_EMAIL]);

    if (marker.rowCount > 0) {
        return { seeded: false };
    }

    const types = await pool.query("SELECT id FROM service_types ORDER BY id LIMIT 1");
    const serviceTypeId = types.rows[0].id;
    const workDay = isoDay(today, 1);

    const areaIds = [];
    for (const name of AREAS) {
        const id = await Area.create(pool, DEFAULT_COMPANY_ID, name);
        await Area.addDays(pool, DEFAULT_COMPANY_ID, id, [1, 2, 3].map((offset) => {
            return isoDay(today, offset);
        }));
        areaIds.push(id);
    }

    const requests = [];
    for (const [index, sample] of TEST_CUSTOMERS.entries()) {
        const customerId = await Customer.create(pool, DEFAULT_COMPANY_ID, {
            name: sample.name, phone: `208-555-01${String(index).padStart(2, "0")}`,
            email: `seed.customer${index + 1}@example.com`,
        });
        const propertyId = await Property.create(pool, customerId, {
            street: sample.street, city: "Idaho Falls", zip: "83402",
            notes: `Sample location: ${sample.place}. Fictional customer; not a service account for this venue.`,
        });
        await Property.saveLocation(pool, propertyId, { lat: sample.lat, lng: sample.lng });
        await pool.query("UPDATE properties SET subdivision_id = $2 WHERE id = $1", [propertyId, areaIds[sample.area]]);
        const requestId = await ServiceRequest.create(pool, DEFAULT_COMPANY_ID, {
            customerId, propertyId, serviceTypeId, preferredDate: workDay, notes: "Seeded sample request",
        });
        requests.push({ ...sample, requestId });
    }

    const toBook = requests.filter((request) => {
        return request.outcome === "Scheduled" || request.outcome === "Completed";
    });
    await DayBoard.scheduleMany(pool, DEFAULT_COMPANY_ID, toBook.map((request) => {
        return request.requestId;
    }), { day: workDay, changedBy: dispatcherId });

    for (const request of requests) {
        if (request.outcome === "Completed" || request.outcome === "Cancelled") {
            await Staff.changeStatus(pool, DEFAULT_COMPANY_ID, request.requestId, {
                to: request.outcome, changedBy: dispatcherId,
            });
        }
    }

    const stops = [];
    let previous = TEST_ROUTE_START;
    let clock = 8 * 60;
    for (const request of requests.filter((item) => {
        return item.outcome === "Scheduled";
    })) {
        const legMiles = miles(previous, request);
        const legMinutes = Math.max(1, Math.round((legMiles / 25) * 60));
        stops.push({
            requestId: request.requestId, legMiles, legMinutes,
            arriveMinutes: clock + legMinutes, departMinutes: clock + legMinutes + SERVICE_MINUTES,
        });
        clock += legMinutes + SERVICE_MINUTES;
        previous = request;
    }

    await RoutePlan.replaceForDay(pool, DEFAULT_COMPANY_ID, {
        day: workDay, createdBy: dispatcherId, start: TEST_ROUTE_START, startTime: "08:00", serviceMinutes: SERVICE_MINUTES,
        totals: {
            miles: stops.reduce((sum, stop) => {
                return sum + stop.legMiles;
            }, 0),
            travelMinutes: stops.reduce((sum, stop) => {
                return sum + stop.legMinutes;
            }, 0),
        },
        stops,
    });

    return { seeded: true, customers: requests.length, route: workDay };
}
