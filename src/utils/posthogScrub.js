// Runs on every PostHog event just before it is sent (the `beforeSend` hook). The request-context helper stamps the
// full URL, query string and client IP on every event and exception, so this is where secrets and personal data
// come out.

// Routes whose path carries a secret. Keep this list in step with the `:token` routes: tests/utils/posthogScrub.test.js
// reads src/routes and fails when a `:token` route is missing here.
const TOKEN_ROUTES = [
    { pattern: /^\/reset-password\/[^/]+/, replacement: "/reset-password/:token" },
    { pattern: /^\/staff-invite\/[^/]+/, replacement: "/staff-invite/:token" },
    { pattern: /^\/l\/[^/]+/, replacement: "/l/:token" },
    { pattern: /^\/api\/messenger\/batches\/[^/]+/, replacement: "/api/messenger/batches/:token" },
];

const ORIGIN = /^https?:\/\/[^/]+/;

// Drops the query string and fragment (either can carry a token), then masks the token segment of the known routes.
export function scrubUrl(url) {
    if (typeof url !== "string") {
        return url;
    }

    const origin = url.match(ORIGIN)?.[0] ?? "";
    let rest = url.slice(origin.length).split(/[?#]/)[0];

    for (const { pattern, replacement } of TOKEN_ROUTES) {
        rest = rest.replace(pattern, replacement);
    }

    return origin + rest;
}

export function scrubPostHogEvent(event) {
    if (!event?.properties) {
        return event;
    }

    const properties = { ...event.properties };

    for (const key of ["$current_url", "$request_path", "$pathname"]) {
        if (key in properties) {
            properties[key] = scrubUrl(properties[key]);
        }
    }

    // The client address is personal data and no report needs it.
    delete properties.$ip;

    return { ...event, properties };
}
