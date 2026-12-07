// Render uses this to decide whether the service is up, so it checks the database too.
// app.js mounts it before the session and CSRF middleware: Render probes every few seconds with no cookie, and each
// probe would otherwise save a new session row.
// With no pool there is nothing to check (tests build the app that way).
export function createHealthCheck({ report }) {
    // True from the first failed probe until one succeeds, so one outage is reported once and not at every probe.
    let failing = false;

    return async function check(req, res) {
        const pool = req.app.locals.db;

        if (pool) {
            try {
                await pool.query("SELECT 1");
            } catch (error) {
                console.error("Health check failed:", error.message);

                if (!failing) {
                    failing = true;
                    report(error);
                }

                return res.status(503).send("database unavailable");
            }
        }

        failing = false;
        res.status(200).send("ok");
    };
}
