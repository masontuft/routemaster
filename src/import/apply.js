import { withTransaction } from "../db/transaction.js";
import * as ImportBatch from "../models/importBatch.js";
import { SpreadsheetImportError } from "./errors.js";
import { addHistory } from "../models/serviceRequest.js";
import { normalizeAddress, normalizeName, normalizePhone } from "../utils/normalize.js";
import { personKey } from "../utils/personName.js";

// Writes a plan. Everything happens in one transaction, so a failure anywhere leaves the database as it was.
// The statements are set-based (a few per thousand rows), because a 20,000-row sheet written one row at a time
// would be tens of thousands of round trips to the database.

// Any fixed number will do. Every import of one company takes the same lock, so two imports of a company can never run
// at once; the company is the second half of the lock, so two companies' imports do not wait for each other.
const IMPORT_LOCK_KEY = 90210033;
const CHUNK_SIZE = 1000;
const STALE_MESSAGE = "The sheet or the data changed since this preview. Review the preview again.";
const NOON_UTC = "(t.day + time '12:00') AT TIME ZONE 'UTC'";

function chunksOf(list) {
    const groups = [];
    for (let start = 0; start < list.length; start += CHUNK_SIZE) {
        groups.push(list.slice(start, start + CHUNK_SIZE));
    }
    return groups;
}

const SEQUENCE_TABLES = ["customers", "properties", "service_requests"];

// Ids are taken from the table's own sequence first and then written explicitly. That way each new row's id is
// known without depending on the order a multi-row INSERT returns its rows in.
async function allocateIds(client, table, count) {
    if (SEQUENCE_TABLES.includes(table) === false) {
        throw new Error("Unknown table.");
    }

    const { rows } = await client.query(
        `SELECT nextval(pg_get_serial_sequence('${table}', 'id'))::int AS id FROM generate_series(1, $1::int)`,
        [count],
    );
    return rows.map((row) => {
        return row.id;
    });
}

function lookUp(map, ref, what) {
    const id = ref.id ?? map.get(ref.key);
    if (id === undefined) {
        throw new Error(`The plan refers to a ${what} it did not create.`);
    }
    return id;
}

async function writeAreas(client, companyId, plan) {
    const names = new Map();
    for (const entry of [...plan.properties, ...plan.areaUpdates]) {
        if (entry.area !== null && names.has(normalizeName(entry.area)) === false) {
            names.set(normalizeName(entry.area), entry.area);
        }
    }

    if (names.size === 0) {
        return new Map();
    }

    await client.query(
        `INSERT INTO subdivisions (name, name_normalized, company_id)
         SELECT names.name, names.name_normalized, $3 FROM unnest($1::text[], $2::text[]) AS names(name, name_normalized)
         ON CONFLICT (company_id, name_normalized) DO NOTHING`,
        [[...names.values()], [...names.keys()], companyId],
    );
    const { rows } = await client.query(
        "SELECT id, name_normalized FROM subdivisions WHERE name_normalized = ANY($1::text[]) AND company_id = $2",
        [[...names.keys()], companyId],
    );
    return new Map(rows.map((row) => {
        return [row.name_normalized, row.id];
    }));
}

async function writeCustomers(client, companyId, plan, batchId) {
    const created = new Map();

    for (const group of chunksOf(plan.customers)) {
        const ids = await allocateIds(client, "customers", group.length);
        const phones = group.map((customer) => {
            return customer.phone === null ? null : normalizePhone(customer.phone) || null;
        });

        await client.query(
            `INSERT INTO customers (id, name, name_normalized, phone, phone_normalized, import_batch_id, company_id)
             SELECT t.id, t.name, t.name_normalized, t.phone, t.phone_normalized, $6, $7
             FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[])
                  AS t(id, name, name_normalized, phone, phone_normalized)`,
            [
                ids,
                group.map((customer) => {
                    return customer.name;
                }),
                group.map((customer) => {
                    return personKey(customer.name);
                }),
                group.map((customer) => {
                    return customer.phone;
                }),
                phones,
                batchId,
                companyId,
            ],
        );

        group.forEach((customer, index) => {
            created.set(customer.key, ids[index]);
        });
    }

    return created;
}

async function writeProperties(client, plan, customerIds, areaIds, batchId) {
    const created = new Map();

    for (const group of chunksOf(plan.properties)) {
        const ids = await allocateIds(client, "properties", group.length);

        await client.query(
            `INSERT INTO properties
                (id, customer_id, street, city, zip, address_normalized, subdivision_id, import_batch_id)
             SELECT t.id, t.customer_id, t.street, t.city, t.zip, t.address_normalized, t.subdivision_id, $8
             FROM unnest($1::int[], $2::int[], $3::text[], $4::text[], $5::text[], $6::text[], $7::int[])
                  AS t(id, customer_id, street, city, zip, address_normalized, subdivision_id)`,
            [
                ids,
                group.map((property) => {
                    return lookUp(customerIds, property.customer, "customer");
                }),
                group.map((property) => {
                    return property.street;
                }),
                group.map((property) => {
                    return property.city;
                }),
                group.map((property) => {
                    return property.zip;
                }),
                group.map((property) => {
                    return normalizeAddress(property.street);
                }),
                group.map((property) => {
                    return property.area === null ? null : areaIds.get(normalizeName(property.area));
                }),
                batchId,
            ],
        );

        group.forEach((property, index) => {
            created.set(property.key, ids[index]);
        });
    }

    return created;
}

// An existing property gets an area only if it has none: what the owner already set is never overwritten.
async function writeAreaUpdates(client, plan, areaIds) {
    for (const group of chunksOf(plan.areaUpdates)) {
        await client.query(
            `UPDATE properties SET subdivision_id = t.subdivision_id
             FROM unnest($1::int[], $2::int[]) AS t(id, subdivision_id)
             WHERE properties.id = t.id AND properties.subdivision_id IS NULL`,
            [
                group.map((update) => {
                    return update.propertyId;
                }),
                group.map((update) => {
                    return areaIds.get(normalizeName(update.area));
                }),
            ],
        );
    }
}

// A job already on file for the same property, service and date is not made again.
async function jobsAlreadyOnFile(client, jobs, propertyIds, options) {
    const known = [...new Set(jobs.map((job) => {
        return job.property.id;
    }).filter((id) => {
        return id !== undefined;
    }))];

    if (known.length === 0) {
        return new Set();
    }

    const { rows } = await client.query(
        `SELECT property_id, to_char(preferred_date, 'YYYY-MM-DD') AS day
         FROM service_requests WHERE property_id = ANY($1::int[]) AND service_type_id = $2`,
        [known, options.serviceTypeId],
    );
    return new Set(rows.map((row) => {
        return `${row.property_id}|${row.day}`;
    }));
}

async function writeJobs(client, plan, ctx) {
    const { companyId, propertyIds, customerIds, options, batchId, userId } = ctx;
    const status = await client.query("SELECT id FROM request_statuses WHERE name = $1", [options.statusName]);
    if (status.rows.length === 0) {
        throw new Error("Unknown status.");
    }

    // The service comes from the form, so it must be one of this company's.
    const service = await client.query(
        "SELECT id FROM service_types WHERE id = $1 AND company_id = $2",
        [options.serviceTypeId, companyId],
    );
    if (service.rows.length === 0) {
        throw new Error("The service type is not in this company.");
    }

    const onFile = await jobsAlreadyOnFile(client, plan.jobs, propertyIds, options);
    const todo = [];
    let existing = 0;

    for (const job of plan.jobs) {
        const propertyId = lookUp(propertyIds, job.property, "property");
        if (onFile.has(`${propertyId}|${job.date}`)) {
            existing += 1;
        } else {
            todo.push({ ...job, propertyId, customerId: lookUp(customerIds, job.customer, "customer") });
        }
    }

    // A past job is dated by when it happened, so the owner's "this month" numbers are not swamped by an import.
    const booked = options.statusName === "Scheduled" || options.statusName === "Completed";
    const note = `Imported from spreadsheet (batch ${batchId})`;

    for (const group of chunksOf(todo)) {
        const ids = await allocateIds(client, "service_requests", group.length);

        await client.query(
            `INSERT INTO service_requests
                (id, customer_id, property_id, service_type_id, status_id, preferred_date, scheduled_date,
                 notes, amount_cents, created_at, updated_at, import_batch_id, company_id)
             SELECT t.id, t.customer_id, t.property_id, $6, $7, t.day, CASE WHEN $8 THEN t.day END,
                    t.notes, t.amount_cents, ${NOON_UTC}, ${NOON_UTC}, $9, $11
             FROM unnest($1::int[], $2::int[], $3::int[], $4::date[], $5::text[], $10::int[])
                  AS t(id, customer_id, property_id, day, notes, amount_cents)`,
            [
                ids,
                group.map((job) => {
                    return job.customerId;
                }),
                group.map((job) => {
                    return job.propertyId;
                }),
                group.map((job) => {
                    return job.date;
                }),
                group.map((job) => {
                    return job.notes;
                }),
                options.serviceTypeId,
                status.rows[0].id,
                booked,
                batchId,
                group.map((job) => {
                    return job.amountCents;
                }),
                companyId,
            ],
        );

        await client.query(
            `INSERT INTO status_history (service_request_id, status_id, changed_by, note, changed_at)
             SELECT t.id, $3, $4, $5, ${NOON_UTC}
             FROM unnest($1::int[], $2::date[]) AS t(id, day)`,
            [
                ids,
                group.map((job) => {
                    return job.date;
                }),
                status.rows[0].id,
                userId ?? null,
                note,
            ],
        );
    }

    return { created: todo.length, existing };
}

const REVIEW_REASONS = {
    blocked: "details missing or unclear",
    flagged: "the street already belongs to another customer",
};

// What staff see on the request: where the row came from, why it is here, and the sheet values a lead has no
// column for. A lead holds name, phone and street only, so the city, zip and the sheet's own notes ride here.
function reviewNote(entry, batchId) {
    const parts = [
        `Imported from spreadsheet (batch ${batchId}), row ${entry.rowNumber}: ${REVIEW_REASONS[entry.reason]}.`,
        ...entry.issues,
    ];
    if (entry.date === null) {
        parts.push("No usable date in the sheet, so today's date is used.");
    }
    for (const [label, value] of [["City", entry.city], ["ZIP", entry.zip], ["Sheet notes", entry.notes]]) {
        if (value !== null) {
            parts.push(`${label}: ${value}`);
        }
    }
    return parts.join(" ");
}

// The match key of a lead, the same three values the public form uses. A missing value is empty text.
function leadParts(entry) {
    const name = entry.name ?? "";
    const phone = entry.phone ?? "";
    const street = entry.street ?? "";
    return { name, phone, street, keys: [personKey(name), normalizePhone(phone), normalizeAddress(street)] };
}

function leadKey(entry) {
    return leadParts(entry).keys.join("|");
}

function column(list, pick) {
    return list.map(pick);
}

// A lead is the typed name, phone and street, and every one of those columns is NOT NULL, so a missing value is
// stored as empty text. Rows with the same three values share a lead, which is what the public form does too.
async function writeLeads(client, companyId, entries) {
    const leads = new Map();
    for (const entry of entries) {
        if (leads.has(leadKey(entry)) === false) {
            leads.set(leadKey(entry), leadParts(entry));
        }
    }

    const wanted = [...leads.values()];
    const { rows } = await client.query(
        `INSERT INTO leads (name, name_normalized, phone, phone_normalized, address, address_normalized, company_id)
         SELECT t.name, t.name_normalized, t.phone, t.phone_normalized, t.address, t.address_normalized, $7
         FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[])
              AS t(name, name_normalized, phone, phone_normalized, address, address_normalized)
         ON CONFLICT (company_id, name_normalized, phone_normalized, address_normalized)
         DO UPDATE SET name = leads.name
         RETURNING id, name_normalized, phone_normalized, address_normalized`,
        [
            column(wanted, (lead) => { return lead.name; }),
            column(wanted, (lead) => { return lead.keys[0]; }),
            column(wanted, (lead) => { return lead.phone; }),
            column(wanted, (lead) => { return lead.keys[1]; }),
            column(wanted, (lead) => { return lead.street; }),
            column(wanted, (lead) => { return lead.keys[2]; }),
            companyId,
        ],
    );
    return new Map(rows.map((row) => {
        return [`${row.name_normalized}|${row.phone_normalized}|${row.address_normalized}`, row.id];
    }));
}

// Each blocked or flagged row becomes a Needs Review request pointing at a lead, the same shape a visitor's
// request has, so the existing queue and match pages work on it. A request already on file for the same lead,
// service and day is not made again, so running the import twice does not double the queue.
async function writeReview(client, plan, { companyId, options, batchId, userId }) {
    if (plan.review.length === 0) {
        return { created: 0 };
    }

    const leadIds = await writeLeads(client, companyId, plan.review);
    const entries = plan.review.map((entry) => {
        return { ...entry, leadId: leadIds.get(leadKey(entry)), note: reviewNote(entry, batchId) };
    });

    const { rows: onFile } = await client.query(
        `SELECT lead_id, to_char(preferred_date, 'YYYY-MM-DD') AS day FROM service_requests
         WHERE company_id = $1 AND service_type_id = $2 AND lead_id = ANY($3::int[]) AND customer_id IS NULL`,
        [companyId, options.serviceTypeId, [...new Set(column(entries, (entry) => { return entry.leadId; }))]],
    );
    const seen = new Set(onFile.map((row) => {
        return `${row.lead_id}|${row.day}`;
    }));
    const today = new Date().toISOString().slice(0, 10);
    const todo = [];
    for (const entry of entries) {
        const day = entry.date ?? today;
        if (seen.has(`${entry.leadId}|${day}`) === false) {
            seen.add(`${entry.leadId}|${day}`);
            todo.push({ ...entry, day });
        }
    }

    for (const group of chunksOf(todo)) {
        const ids = await allocateIds(client, "service_requests", group.length);
        await client.query(
            `INSERT INTO service_requests
                (id, lead_id, service_type_id, status_id, preferred_date, notes, import_batch_id, company_id)
             SELECT t.id, t.lead_id, $4, status.id, t.day, t.notes, $5, $6
             FROM unnest($1::int[], $2::int[], $3::date[], $7::text[]) AS t(id, lead_id, day, notes)
             CROSS JOIN (SELECT id FROM request_statuses WHERE name = 'Needs Review') AS status`,
            [
                ids,
                column(group, (entry) => { return entry.leadId; }),
                column(group, (entry) => { return entry.day; }),
                options.serviceTypeId, batchId, companyId,
                column(group, (entry) => { return entry.note; }),
            ],
        );
        for (const id of ids) {
            await addHistory(client, id, "Needs Review", userId ?? null, "Added by spreadsheet import");
        }
    }

    return { created: todo.length };
}

// computePlan(client) re-reads the sheet's rows and classifies them against the database through the
// transaction's own connection, so the plan that is hashed is the plan that is written. postedHash is the hash
// the owner saw in the preview. mapping is { sheetId, sheetName, headerRow, columns }, remembered for next time.
export async function applyImport(pool, companyId, { postedHash, computePlan, context, options, mapping, userId }) {
    return withTransaction(pool, async (client) => {
        await client.query("SELECT pg_advisory_xact_lock($1::int, $2::int)", [IMPORT_LOCK_KEY, companyId]);

        const plan = await computePlan(client);
        if (plan.hash !== postedHash) {
            throw new SpreadsheetImportError("stale_plan", STALE_MESSAGE);
        }

        const batchId = await ImportBatch.create(client, companyId, {
            createdBy: userId ?? null,
            sheetId: context.sheetId,
            sheetName: context.sheetName,
            seasonYear: context.seasonYear,
            planHash: plan.hash,
            counts: { customersCreated: 0, propertiesCreated: 0, jobsCreated: 0, jobsExisting: 0, rowsSkipped: 0 },
        });

        const areaIds = await writeAreas(client, companyId, plan);
        const customerIds = await writeCustomers(client, companyId, plan, batchId);
        const propertyIds = await writeProperties(client, plan, customerIds, areaIds, batchId);
        await writeAreaUpdates(client, plan, areaIds);
        const jobs = await writeJobs(client, plan, { companyId, propertyIds, customerIds, options, batchId, userId });

        const review = await writeReview(client, plan, { companyId, options, batchId, userId });

        const counts = {
            customersCreated: plan.customers.length,
            propertiesCreated: plan.properties.length,
            jobsCreated: jobs.created,
            jobsExisting: jobs.existing,
            rowsSkipped: review.created,
        };
        await ImportBatch.setCounts(client, batchId, counts);
        await ImportBatch.saveMapping(client, companyId, {
            ...mapping,
            options: {
                serviceTypeId: options.serviceTypeId,
                statusName: options.statusName,
                defaultCity: options.defaultCity,
            },
        });

        return { batchId, counts };
    });
}
