import { posthog } from "./posthog.js";
import createApp from "./app.js";
import { createGeocoder } from "./geocoding/geocoder.js";
import { createPool } from "./db/pool.js";
import { createEmailSender } from "./email/resend.js";
import { databasePoolMax, missingEnvVariables, sessionSecretProblem } from "./utils/env.js";
import { createShutdown } from "./utils/shutdown.js";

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

const poolMax = databasePoolMax();

if (poolMax === null) {
    console.error("DB_POOL_MAX must be a positive whole number.");
    process.exit(1);
}

const pool = createPool(process.env.DATABASE_URL, { max: poolMax });

const app = createApp({
    pool,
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

const shutdown = createShutdown({ server, pool, analytics: posthog });

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
