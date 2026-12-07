// Longest the process waits for a clean stop.
export const SHUTDOWN_TIMEOUT_MS = 3000;

function exitProcess(code) {
    process.exit(code);
}

// Returns the signal handler that stops the app. `analytics` is the PostHog client, or null when it is not set up.
export function createShutdown({ server, pool, analytics, exit = exitProcess, timeoutMs = SHUTDOWN_TIMEOUT_MS }) {
    let shuttingDown = false;

    return function shutdown() {
        if (shuttingDown) {
            return;
        }

        shuttingDown = true;
        // Running requests still need the database, so the pool closes only after the server has finished them.
        // Closing it tells the pooler to free this instance's clients, and the PostHog flush sends queued events.
        // Neither waits for the other, and a failure in one still lets the process exit.
        server.close(() => {
            void Promise.allSettled([pool.end(), analytics?.shutdown(timeoutMs)]).then(() => {
                exit(0);
            });
        });
        // A connection that never closes must not hold the process open; exit non-zero so it does not look clean.
        globalThis.setTimeout(() => {
            exit(1);
        }, timeoutMs).unref();
    };
}
