import { PostHog } from "posthog-node";
import { scrubPostHogEvent } from "../public/js/posthogScrub.js";

const projectToken = process.env.POSTHOG_PROJECT_TOKEN;
const host = process.env.POSTHOG_HOST;

// Only `pnpm dev` (NODE_ENV=development) warns. Tests and production run without PostHog configured on purpose.
if (!projectToken && process.env.NODE_ENV === "development") {
    console.warn("POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_PROJECT_TOKEN is configured");
}

if (!host && process.env.NODE_ENV === "development") {
    console.warn("POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_HOST is configured");
}

export const posthog = projectToken && host
    ? new PostHog(projectToken, { host, enableExceptionAutocapture: true, beforeSend: scrubPostHogEvent })
    : null;
