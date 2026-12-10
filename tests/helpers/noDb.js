import session from "express-session";

// For tests that load / without a database: the company directory gets no companies, and sessions stay in memory.
export function noDb() {
    const query = async () => {
        return { rows: [] };
    };

    return { pool: { query }, store: new session.MemoryStore() };
}
