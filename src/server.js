import { posthog } from "./posthog.js";
import createApp from "./app.js";
import { createGeocoder } from "./geocoding/geocoder.js";
import { createPool } from "./db/pool.js";
import { createEmailSender } from "./email/resend.js";
import { missingEnvVariables, sessionSecretProblem } from "./utils/env.js";

const port = Number(process.env.PORT) || 3000;

const missing = missingEnvVariables();

if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(", ")}.`);
    process.exit(1);
}

const secretProblem = sessionSecretProblem(process.env.SESSION_SECRET);

if (secretProblem) {
    console.error(secretProblem);
    process.exit(1);
}

const app = createApp({
    pool: createPool(process.env.DATABASE_URL),
    sessionSecret: process.env.SESSION_SECRET,
    geocode: createGeocoder({ apiKey: process.env.GOOGLE_MAPS_API_KEY ?? "" }),
    serviceState: process.env.SERVICE_STATE ?? "",
    routeStartAddress: process.env.ROUTE_START_ADDRESS ?? "",
    emailSender: createEmailSender({
        apiKey: process.env.PASSWORD_RESET_RESEND_API_KEY,
        from: process.env.EMAIL_FROM,
    }),
    inviteEmailSender: createEmailSender({
        apiKey: process.env.INVITE_RESEND_API_KEY,
        from: process.env.EMAIL_FROM,
    }),
    appBaseUrl: process.env.APP_BASE_URL ?? "",
});

// Bind all interfaces: Render's proxy reaches the container over the network, not loopback.
const server = app.listen(port, "0.0.0.0", () => {
    console.log(`Routemaster listening on port ${port}`);
});

let shuttingDown = false;

function shutdown() {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;
    // Flush queued PostHog events before the process ends, or the last few would be lost.
    server.close(() => {
        void (posthog?.shutdown(3000) ?? Promise.resolve()).finally(() => {
            process.exit(0);
        });
    });
    // A connection that never closes must not hold the process open forever; exit non-zero so it does not look clean.
    globalThis.setTimeout(() => {
        process.exit(1);
    }, 3000).unref();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
