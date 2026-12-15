import { withTransaction } from "../db/transaction.js";
import * as Staff from "./staff.js";
import * as Rebooking from "./rebooking.js";
import { addHistory } from "./serviceRequest.js";

// The most requests one post can schedule, so a forged form cannot make the server loop without end.
export const MAX_SCHEDULE = 200;

const BOARD_SELECT = `
    SELECT service_requests.id, request_statuses.name AS status, service_types.name AS service_type,
           customers.name AS customer_name, customers.phone AS customer_phone,
           properties.street, properties.city, subdivisions.name AS area,
           to_char(service_requests.preferred_date, 'YYYY-MM-DD') AS preferred_date,
           service_requests.notes, service_requests.tentative
    FROM service_requests
    JOIN request_statuses ON request_statuses.id = service_requests.status_id
    JOIN service_types ON service_types.id = service_requests.service_type_id
    JOIN customers ON customers.id = service_requests.customer_id
    JOIN properties ON properties.id = service_requests.property_id
    LEFT JOIN subdivisions ON subdivisions.id = properties.subdivision_id
`;

// What staff see for one day: requests that asked for it and are still waiting, and requests already booked for it.
// Ordered by area then street, so customers who share a street sit together on the page.
export async function forDay(pool, companyId, day) {
    const waiting = await pool.query(
        `${BOARD_SELECT}
         WHERE request_statuses.name = 'Requested' AND service_requests.preferred_date = $1::date
           AND service_requests.company_id = $2
         ORDER BY subdivisions.name NULLS LAST, properties.street, service_requests.id`,
        [day, companyId],
    );
    const booked = await pool.query(
        `${BOARD_SELECT}
         WHERE request_statuses.name = 'Scheduled' AND service_requests.scheduled_date = $1::date
           AND service_requests.company_id = $2
         ORDER BY subdivisions.name NULLS LAST, properties.street, service_requests.id`,
        [day, companyId],
    );
    return { waiting: waiting.rows, booked: booked.rows };
}

// Areas assigned to the day and areas that are not, so staff can assign more from the board. Both lists are company
// scoped through the area's own company, and an area never appears in both.
export async function areasForDay(pool, companyId, day) {
    const { rows } = await pool.query(
        `SELECT subdivisions.id, subdivisions.name,
                EXISTS (SELECT 1 FROM area_days
                        WHERE area_days.subdivision_id = subdivisions.id AND area_days.day = $1::date) AS assigned
         FROM subdivisions WHERE subdivisions.company_id = $2
         ORDER BY subdivisions.name, subdivisions.id`,
        [day, companyId],
    );
    return {
        assigned: rows.filter((area) => {
            return area.assigned;
        }),
        available: rows.filter((area) => {
            return !area.assigned;
        }),
    };
}

// Days that have waiting requests, with how many, so staff can see which days need attention.
export async function busyDays(pool, companyId, today) {
    const { rows } = await pool.query(
        `SELECT to_char(service_requests.preferred_date, 'YYYY-MM-DD') AS day, count(*)::int AS waiting
         FROM service_requests
         JOIN request_statuses ON request_statuses.id = service_requests.status_id
         WHERE request_statuses.name = 'Requested' AND service_requests.preferred_date >= $1::date
           AND service_requests.company_id = $2
         GROUP BY service_requests.preferred_date
         ORDER BY service_requests.preferred_date`,
        [today, companyId],
    );
    return rows;
}

// Books each request for the day through the same status change a single request uses, so the transition rules and
// the history entry are the same. Only requests still in Requested are booked here: a Scheduled one would pass the
// transition rules as a reschedule, and moving a booked job to another day is not what this board is for. Anything
// else (booked, cancelled, not matched, unknown id) is counted as skipped and does not stop the rest.
// A request of another company is skipped like an unknown id.
export async function scheduleMany(pool, companyId, ids, { day, changedBy }) {
    const wanted = ids.slice(0, MAX_SCHEDULE);
    const { rows } = await pool.query(
        `SELECT service_requests.id
         FROM service_requests
         JOIN request_statuses ON request_statuses.id = service_requests.status_id
         WHERE service_requests.id = ANY($1::int[]) AND request_statuses.name = 'Requested'
           AND service_requests.company_id = $2
         ORDER BY service_requests.id`,
        [wanted, companyId],
    );
    const result = { scheduled: 0, skipped: wanted.length - rows.length };

    for (const { id } of rows) {
        const outcome = await Staff.changeStatus(pool, companyId, id, {
            to: "Scheduled", scheduledDate: day, note: "Booked from the day board", changedBy,
        });

        if (outcome.ok) {
            result.scheduled += 1;
        } else {
            result.skipped += 1;
        }
    }

    return result;
}

// Customers staff could pencil in for a day: those in an area that works the day, who were served in an earlier year
// and have nothing booked in the day's year (the rebooking "not yet booked" group). Each appears once.
export async function pencilInCandidates(pool, companyId, day) {
    const year = Number(day.slice(0, 4));
    const areas = await pool.query(
        `SELECT subdivisions.id, subdivisions.name FROM area_days
         JOIN subdivisions ON subdivisions.id = area_days.subdivision_id AND subdivisions.company_id = $2
         WHERE area_days.day = $1::date ORDER BY subdivisions.name, subdivisions.id`,
        [day, companyId],
    );
    const seen = new Set();
    const found = [];

    for (const area of areas.rows) {
        for (const customer of await Rebooking.forArea(pool, companyId, area.id, year)) {
            if (customer.group === "not_yet_booked" && !seen.has(customer.id)) {
                seen.add(customer.id);
                found.push({ ...customer, area: area.name });
            }
        }
    }

    return found;
}

// Pencils each customer in for the day: a Scheduled request marked tentative, on their property in an area that works
// that day, for the service they last had done (or the first active service if that one is gone). Nothing but the
// customer ids comes from the form. A customer is skipped when no property of theirs is in an area that works the day,
// when they are not in the "not yet booked" group for the year (never served, declined, or already booked), or when
// there is no active service. The customer row is locked, and the customer's own booking path takes the same lock,
// so a customer who books themselves at the same moment is not double booked.
export async function pencilIn(pool, companyId, customerIds, { day, changedBy }) {
    const result = { pencilledIn: 0, skipped: 0 };
    const year = Number(day.slice(0, 4));

    for (const customerId of customerIds.slice(0, MAX_SCHEDULE)) {
        const done = await withTransaction(pool, async (client) => {
            const locked = await client.query(
                "SELECT id FROM customers WHERE id = $1 AND company_id = $2 FOR UPDATE",
                [customerId, companyId],
            );
            const property = await client.query(
                `SELECT properties.id FROM properties
                 JOIN subdivisions ON subdivisions.id = properties.subdivision_id AND subdivisions.company_id = $3
                 JOIN area_days ON area_days.subdivision_id = subdivisions.id AND area_days.day = $2::date
                 WHERE properties.customer_id = $1 ORDER BY properties.id LIMIT 1`,
                [customerId, day, companyId],
            );

            if (!locked.rows[0] || !property.rows[0]) {
                return false;
            }

            // The same test the candidate list uses, run again here with the row locked: only a customer served in
            // an earlier year with nothing booked or cancelled this year may be penciled in, whatever the form says.
            if (await Rebooking.groupOf(client, customerId, year) !== "not_yet_booked") {
                return false;
            }

            const service = await client.query(
                `SELECT id FROM (
                     SELECT service_types.id, 0 AS rank,
                            COALESCE(service_requests.scheduled_date, service_requests.preferred_date) AS day
                     FROM service_requests
                     JOIN request_statuses ON request_statuses.id = service_requests.status_id
                     JOIN service_types ON service_types.id = service_requests.service_type_id
                     WHERE service_requests.customer_id = $1 AND request_statuses.name = 'Completed'
                       AND service_types.active AND service_types.company_id = $2
                     UNION ALL
                     SELECT service_types.id, 1, NULL FROM service_types
                     WHERE service_types.active AND service_types.company_id = $2
                 ) AS choices
                 ORDER BY rank, day DESC NULLS LAST, id LIMIT 1`,
                [customerId, companyId],
            );

            if (!service.rows[0]) {
                return false;
            }

            const created = await client.query(
                `INSERT INTO service_requests
                    (customer_id, property_id, service_type_id, status_id, preferred_date, scheduled_date, tentative,
                     company_id)
                 SELECT $1, $2, $3, id, $4::date, $4::date, true, $5 FROM request_statuses WHERE name = 'Scheduled'
                 RETURNING id`,
                [customerId, property.rows[0].id, service.rows[0].id, day, companyId],
            );
            await addHistory(
                client, created.rows[0].id, "Scheduled", changedBy,
                `Penciled in for ${day}; the customer has not confirmed`,
            );
            return true;
        });

        result[done ? "pencilledIn" : "skipped"] += 1;
    }

    return result;
}
