import { normalizePhone, normalizeAddress } from "../utils/normalize.js";
import { personKey } from "../utils/personName.js";

// A lead is someone who asked for service on the public form and is not a customer yet (migration 025).
// All three functions take a pool or a transaction client, because staff convert a lead inside a transaction, and the
// company first (ADR 0018): a lead belongs to one company, and the same person asking two companies is two leads.

// Finds the lead with this name, phone and street, or makes one. ON CONFLICT is what keeps two visitors who submit
// the same details at the same moment from making two leads: the loser of the race updates the winner's row to
// itself, which makes RETURNING hand back its id. Returns the lead id.
export async function findOrCreate(db, companyId, { name, phone, address }) {
    const { rows } = await db.query(
        `INSERT INTO leads (name, name_normalized, phone, phone_normalized, address, address_normalized, company_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (company_id, name_normalized, phone_normalized, address_normalized)
         DO UPDATE SET name = leads.name
         RETURNING id`,
        [name, personKey(name), phone, normalizePhone(phone), address, normalizeAddress(address), companyId],
    );
    return rows[0].id;
}

export async function findById(db, companyId, id) {
    const { rows } = await db.query(
        "SELECT id, name, phone, address, customer_id FROM leads WHERE id = $1 AND company_id = $2",
        [id, companyId],
    );
    return rows[0] ?? null;
}

// Records which customer the lead became. Only a lead that has not been converted changes, so a second call cannot
// point a converted lead at a different customer. Returns true when this call converted it.
export async function markConverted(db, companyId, id, customerId) {
    const result = await db.query(
        "UPDATE leads SET customer_id = $2 WHERE id = $1 AND company_id = $3 AND customer_id IS NULL",
        [id, customerId, companyId],
    );
    return result.rowCount === 1;
}

// Fixes what was typed, for example a name or street the spreadsheet left blank. The match key is worked out again, so
// the lead still matches the same person the next time. Only a lead that has not become a customer changes. The
// unique key can refuse the new details when another lead already has them: that comes back as "duplicate".
// Returns true, "duplicate", or false when there was nothing to change. Inside a transaction a "duplicate" has
// aborted it, so the caller must return at once and run no further query (Staff.editUnmatched does).
export async function update(db, companyId, id, { name, phone, address }) {
    try {
        const result = await db.query(
            `UPDATE leads SET name = $3, name_normalized = $4, phone = $5, phone_normalized = $6,
                              address = $7, address_normalized = $8
             WHERE id = $1 AND company_id = $2 AND customer_id IS NULL`,
            [id, companyId, name, personKey(name), phone, normalizePhone(phone), address, normalizeAddress(address)],
        );
        return result.rowCount === 1;
    } catch (error) {
        if (error.code === "23505") {
            return "duplicate";
        }
        throw error;
    }
}
