// Session replay. Loaded only on the pages listed in src/middleware/replayPages.js. Everything is masked here, in the
// browser, so what is masked never leaves it. The recording keeps the layout and what was clicked, not what the page
// said.

import { scrubUrl, scrubPostHogEvent } from "./posthogScrub.js";

// Attributes that shape the layout and cannot name a person. Every other attribute is masked, because values, labels,
// titles, link addresses and form addresses carry names, emails, addresses and tokens.
const KEPT_ATTRIBUTES = new Set([
    "aria-current", "aria-expanded", "aria-hidden", "charset", "class", "cols", "colspan", "data-palette", "dir",
    "disabled", "for", "height", "hidden", "id", "lang", "method", "multiple", "name", "open", "readonly", "rel",
    "required", "role", "rows", "rowspan", "size", "span", "tabindex", "type", "width",
    // Added by the recorder itself: the inlined stylesheet and element sizes and scroll positions.
    "_cssText", "rr_height", "rr_scrollLeft", "rr_scrollTop", "rr_width",
]);

export function maskAttribute(name, value, element) {
    if (KEPT_ATTRIBUTES.has(name)) {
        return value;
    }

    // The replay needs the app's own stylesheet to look like the page.
    if (name === "href" && element?.tagName === "LINK" && element.rel === "stylesheet") {
        return value;
    }

    return "*";
}

const ADDRESS = /^(https?:\/\/|\/)/;

// The browser SDK puts addresses in many properties (current page, referrer, first page of the session), and a
// referrer can hold a token. So the rule is by value, not by a list of names: anything that looks like an address is
// scrubbed. Page titles are dropped. Arrays are left alone: the recording itself is one, and is masked at capture.
function scrubValues(values) {
    if (!values || typeof values !== "object" || Array.isArray(values)) {
        return values;
    }

    const clean = {};

    for (const [key, value] of Object.entries(values)) {
        if (key === "title" || key === "$title") {
            continue;
        }

        if (typeof value === "string") {
            clean[key] = ADDRESS.test(value) ? scrubUrl(value) : value;
        } else {
            clean[key] = scrubValues(value);
        }
    }

    return clean;
}

export function scrubBrowserEvent(event) {
    if (!event) {
        return event;
    }

    const clean = { ...scrubPostHogEvent(event) };

    for (const key of ["properties", "$set", "$set_once"]) {
        if (clean[key]) {
            clean[key] = scrubValues(clean[key]);
        }
    }

    return clean;
}

// Replay only. The project's settings in PostHog can switch several collectors on, so each is switched off here.
export function replayOptions(host) {
    return {
        api_host: host,
        // Kept for the browser tab, so one visit across several page loads is one session. No cookie.
        persistence: "sessionStorage",
        person_profiles: "identified_only",
        // Each new tab starts with a new anonymous ID. Do not merge them all into the person at sign-in: PostHog
        // limits how many IDs a person can have, and past it their events stop showing.
        reuseAnonymousId: true,
        autocapture: false,
        rageclick: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_performance: false,
        capture_exceptions: false,
        enable_recording_console_log: false,
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_web_experiments: true,
        advanced_disable_feature_flags: true,
        save_referrer: false,
        save_campaign_params: false,
        // Run only the code this server sent.
        disable_external_dependency_loading: true,
        opt_in_site_apps: false,
        before_send: scrubBrowserEvent,
        // Started by hand below, once the identity is right: a recording keeps the ID it began with.
        disable_session_recording: true,
        session_recording: {
            maskAllInputs: true,
            maskTextSelector: "*",
            maskAttributeFn: maskAttribute,
            // Also applied to the page address shown in the replay player.
            maskCapturedNetworkRequestFn: (request) => {
                return { ...request, name: scrubUrl(request.name) };
            },
            recordHeaders: false,
            recordBody: false,
            captureCanvas: { recordCanvas: false },
            recordCrossOriginIframes: false,
        },
    };
}

// Ties the recording to the numeric user id, the same identity the server's events use, with no other detail.
// `userId` is null when nobody is signed in, which forgets whoever was signed in before in this tab. Any change,
// signing in included, starts over with reset(), so each recording belongs to one identity.
export function syncIdentity(client, userId) {
    const known = client.get_property("$user_id") ?? null;

    if (known === userId) {
        return;
    }

    client.reset();

    if (userId) {
        client.identify(userId);
    }
}

const tag = globalThis.document?.getElementById("replay");

if (tag) {
    const { default: posthog } = await import("/vendor/posthog.js");

    posthog.init(tag.dataset.token, replayOptions(tag.dataset.host));
    syncIdentity(posthog, tag.dataset.user || null);
    posthog.startSessionRecording();
}
