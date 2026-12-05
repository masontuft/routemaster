// Settings for session replay in the browser (posthog-js). It uses the same two variables as the server client, so
// replay is on exactly when server analytics is on.

// PostHog Cloud takes events on one host and serves the browser SDK's project configuration from a second one.
const CLOUD_INGESTION_HOST = /^https:\/\/(us|eu)\.i\.posthog\.com$/;

// Returns { token, host, origins } or null. `origins` is every origin the browser SDK has to reach, for the
// Content-Security-Policy. A host that is not an http(s) URL turns replay off instead of reaching the header.
export function replayConfig(env = process.env) {
    const token = env.POSTHOG_PROJECT_TOKEN;
    const url = URL.parse(env.POSTHOG_HOST ?? "");

    if (!token || !url || !["http:", "https:"].includes(url.protocol)) {
        return null;
    }

    const origins = [url.origin];
    const region = url.origin.match(CLOUD_INGESTION_HOST)?.[1];

    if (region) {
        origins.push(`https://${region}-assets.i.posthog.com`);
    }

    return { token, host: url.origin, origins };
}
