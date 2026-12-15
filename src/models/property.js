import { normalizeAddress } from "../utils/normalize.js";
import { normalizePersonName } from "../utils/personName.js";

export async function create(pool, customerId, { street, city, zip, notes }) {
    const { rows } = await pool.query(
        `INSERT INTO properties (customer_id, street, city, zip, address_normalized, notes)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [customerId, street, city, zip || null, normalizeAddress(street), notes || null],
    );
    return rows[0].id;
}

// A property has no company of its own: it belongs to a customer, and the customer to a company (ADR 0018). The
// three functions that find properties from a URL, a form or a street name filter through the customer.
export async function findById(pool, companyId, id) {
    const { rows } = await pool.query(
        `SELECT id, customer_id, street, city, zip, notes, subdivision_id FROM properties
         WHERE id = $1 AND customer_id IN (SELECT id FROM customers WHERE company_id = $2)`,
        [id, companyId],
    );
    return rows[0] ?? null;
}

// Changes only the fields given: { street, city, zip, notes, subdivisionId }. A new street also gets a new
// normalized address, which the import and the scheduling form match on. A blank city, ZIP, note or area becomes NULL.
export async function update(pool, companyId, id, fields) {
    const values = [id, companyId];
    const sets = [];
    const set = (column, value) => {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
    };

    if ("street" in fields) {
        set("street", fields.street);
        set("address_normalized", normalizeAddress(fields.street));
    }

    if ("subdivisionId" in fields) {
        set("subdivision_id", fields.subdivisionId || null);
    }

    for (const column of ["city", "zip", "notes"]) {
        if (column in fields) {
            set(column, fields[column] || null);
        }
    }

    // A different address means the saved point is stale, so it is cleared and looked up again. A different area counts
    // too, because a property with no city of its own is looked up with its area's city. Saving the same address
    // again keeps the point, because the edit form posts every field each time. Every SET expression sees the old row,
    // so the comparison is between the old values and the new ones.
    const WATCHED = [
        { column: "street", field: "street", cast: "text" },
        { column: "city", field: "city", cast: "text" },
        { column: "zip", field: "zip", cast: "text" },
        { column: "subdivision_id", field: "subdivisionId", cast: "integer" },
    ];

    if (WATCHED.some(({ field }) => {
        return field in fields;
    })) {
        const next = WATCHED.map(({ column, field, cast }) => {
            if (!(field in fields)) {
                return column;
            }

            values.push(column === "street" ? fields.street : fields[field] || null);
            return `$${values.length}::${cast}`;
        });
        const changed = `(street, city, zip, subdivision_id) IS DISTINCT FROM (${next.join(", ")})`;
        sets.push(
            `latitude = CASE WHEN ${changed} THEN NULL ELSE latitude END`,
            `longitude = CASE WHEN ${changed} THEN NULL ELSE longitude END`,
            `geocoded_at = CASE WHEN ${changed} THEN NULL ELSE geocoded_at END`,
            `geocode_status = CASE WHEN ${changed} THEN 'pending' ELSE geocode_status END`,
        );
    }

    if (sets.length === 0) {
        return false;
    }

    const result = await pool.query(
        `UPDATE properties SET ${sets.join(", ")}
         WHERE id = $1 AND customer_id IN (SELECT id FROM customers WHERE company_id = $2)`,
        values,
    );
    return result.rowCount === 1;
}

// The FROM and WHERE shared by the property list and its count, so the two can never disagree about what matches.
// A property has no company of its own, so the join to customers is also the company filter. The area is a LEFT JOIN,
// so a property with no area still appears. A search term matches the customer's name, the street or the city, each as
// a partial match. The name and street are compared in their normalized form (the stored columns), the city as typed
// with LIKE wildcards escaped. A blank term adds no filter at all, because a city test would otherwise drop every
// property that has no city. Parameters $1 to $5; a caller adds its own after them.
function companyPropertySearch(companyId, term) {
    const search = String(term).trim();
    const city = search.replace(/[\\%_]/g, "\\$&");
    // A term such as "%" normalizes to nothing, and "%%" would match every row. NULL matches none.
    const like = (normalized) => {
        return normalized === "" ? null : `%${normalized}%`;
    };
    return {
        sql: `FROM properties
              JOIN customers ON customers.id = properties.customer_id AND customers.company_id = $1
              LEFT JOIN subdivisions ON subdivisions.id = properties.subdivision_id
              WHERE $2::text = ''
                 OR customers.name_normalized LIKE $3
                 OR properties.address_normalized LIKE $4
                 OR properties.city ILIKE $5`,
        params: [
            companyId, search, like(normalizePersonName(search)), like(normalizeAddress(search)), `%${city}%`,
        ],
    };
}

// The orders the property list can be put in. The key comes from the query string, but only these keys are ever used,
// and the ORDER BY text is ours, so no request text reaches the SQL. Empty cities and areas sort last, and the id
// breaks ties so a page never repeats a row. The first key is the default.
export const PROPERTY_SORTS = {
    street: { label: "Street, A to Z", order: "properties.street, properties.id" },
    customer: { label: "Customer, A to Z", order: "customers.name, properties.street, properties.id" },
    city: { label: "City, A to Z", order: "properties.city ASC NULLS LAST, properties.street, properties.id" },
    area: { label: "Area, A to Z", order: "subdivisions.name ASC NULLS LAST, properties.street, properties.id" },
};

// One page of a company's properties, each with its customer and area, in the chosen order (an unknown sort key means
// the default).
export async function listForCompany(pool, companyId, { term = "", sort = "street", limit = 50, offset = 0 } = {}) {
    const { sql, params } = companyPropertySearch(companyId, term);
    const { order } = Object.hasOwn(PROPERTY_SORTS, sort) ? PROPERTY_SORTS[sort] : PROPERTY_SORTS.street;
    const { rows } = await pool.query(
        `SELECT properties.id, properties.street, properties.city, properties.zip,
                customers.id AS customer_id, customers.name AS customer_name,
                subdivisions.name AS area_name
         ${sql}
         ORDER BY ${order}
         LIMIT $6 OFFSET $7`,
        [...params, limit, offset],
    );
    return rows;
}

// How many properties the same search matches, for the page links.
export async function countForCompany(pool, companyId, { term = "" } = {}) {
    const { sql, params } = companyPropertySearch(companyId, term);
    const { rows } = await pool.query(`SELECT count(*)::int AS total ${sql}`, params);
    return rows[0].total;
}

export async function listForCustomer(pool, customerId) {
    const { rows } = await pool.query(
        "SELECT id, street, city, zip FROM properties WHERE customer_id = $1 ORDER BY id",
        [customerId],
    );
    return rows;
}

export async function findForCustomer(pool, id, customerId) {
    const { rows } = await pool.query(
        "SELECT id, street, city, zip FROM properties WHERE id = $1 AND customer_id = $2",
        [id, customerId],
    );
    return rows[0] ?? null;
}

export async function listForCustomers(pool, customerIds) {
    const { rows } = await pool.query(
        "SELECT id, customer_id, street, city, zip FROM properties WHERE customer_id = ANY($1::int[]) ORDER BY id",
        [customerIds],
    );
    return rows;
}

// Read-only lookup for the import preview: every property on any of these normalized streets, in one query.
export async function listByNormalizedAddresses(pool, companyId, addresses) {
    const { rows } = await pool.query(
        `SELECT id, customer_id, address_normalized FROM properties
         WHERE address_normalized = ANY($1::text[])
           AND customer_id IN (SELECT id FROM customers WHERE company_id = $2)
         ORDER BY id`,
        [addresses, companyId],
    );
    return rows;
}

// Properties from the given ids that still need a point, oldest first, at most limit of them. A property with no city
// of its own gets its area's city, if the area has one.
export async function needingLocation(pool, ids, limit) {
    const { rows } = await pool.query(
        `SELECT properties.id, properties.street, COALESCE(properties.city, subdivisions.city) AS city, properties.zip
         FROM properties
         LEFT JOIN subdivisions ON subdivisions.id = properties.subdivision_id
         WHERE properties.id = ANY($1::int[]) AND properties.geocode_status = 'pending'
         ORDER BY properties.id LIMIT $2`,
        [ids, limit],
    );
    return rows;
}

export async function saveLocation(pool, id, { lat, lng }) {
    await pool.query(
        `UPDATE properties SET latitude = $2, longitude = $3, geocode_status = 'ok', geocoded_at = now()
         WHERE id = $1`,
        [id, lat, lng],
    );
}

export async function markLocationFailed(pool, id) {
    await pool.query(
        `UPDATE properties SET latitude = NULL, longitude = NULL, geocode_status = 'failed', geocoded_at = now()
         WHERE id = $1`,
        [id],
    );
}

// Puts failed properties back to pending, for a retry after staff fix the address or a service comes back.
export async function retryFailedLocations(pool, ids) {
    const result = await pool.query(
        `UPDATE properties SET geocode_status = 'pending', geocoded_at = NULL
         WHERE id = ANY($1::int[]) AND geocode_status = 'failed'`,
        [ids],
    );
    return result.rowCount;
}
