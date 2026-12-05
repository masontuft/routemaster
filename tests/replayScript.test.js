import { test } from "node:test";
import assert from "node:assert";
import { maskAttribute, replayOptions, scrubBrowserEvent, syncIdentity } from "../public/js/replay.js";

test("layout attributes are kept and every other attribute is masked", () => {
    assert.equal(maskAttribute("class", "app"), "app");
    assert.equal(maskAttribute("type", "checkbox"), "checkbox");

    for (const name of ["value", "href", "action", "aria-label", "title", "alt", "placeholder", "data-group", "src", "d"]) {
        assert.equal(maskAttribute(name, "Pat Example"), "*", name);
    }
});

test("only a stylesheet keeps its address", () => {
    assert.equal(maskAttribute("href", "/css/main.css", { tagName: "LINK", rel: "stylesheet" }), "/css/main.css");
    assert.equal(maskAttribute("href", "data:text/csv,Pat", { tagName: "A", rel: "" }), "*");
});

test("every address in a browser event is scrubbed, wherever it sits, and titles are dropped", () => {
    const event = {
        event: "$identify",
        properties: {
            $referrer: "https://example.com/reset-password/secret",
            $session_entry_url: "https://example.com/l/secret?x=1",
            $pathname: "/staff/customers",
            title: "Pat Example | Routemaster",
            $lib: "web",
            nested: { $initial_pathname: "/staff-invite/secret" },
        },
        $set_once: { $initial_current_url: "https://example.com/l/secret" },
    };
    const clean = scrubBrowserEvent(event);

    assert.ok(!JSON.stringify(clean).includes("secret"));
    assert.ok(!JSON.stringify(clean).includes("Pat Example"));
    assert.equal(clean.properties.$pathname, "/staff/customers");
    assert.equal(clean.properties.$lib, "web");
    assert.equal(event.properties.title, "Pat Example | Routemaster", "the input is not changed");
});

test("the recording data itself passes through untouched", () => {
    const data = [{ type: 3, data: { x: 1 } }];
    const clean = scrubBrowserEvent({ event: "$snapshot", properties: { $snapshot_data: data } });

    assert.equal(clean.properties.$snapshot_data, data);
    assert.equal(scrubBrowserEvent(null), null);
});

test("only replay is collected and the recording is masked", () => {
    const options = replayOptions("https://us.i.posthog.com");

    for (const name of [
        "autocapture", "capture_pageview", "capture_pageleave", "capture_dead_clicks", "capture_heatmaps",
        "capture_performance", "capture_exceptions", "enable_recording_console_log", "opt_in_site_apps",
    ]) {
        assert.equal(options[name], false, name);
    }

    assert.equal(options.disable_external_dependency_loading, true);
    assert.equal(options.reuseAnonymousId, true);
    assert.equal(options.disable_session_recording, true, "recording starts only after the identity is set");
    assert.equal(options.session_recording.maskAllInputs, true);
    assert.equal(options.session_recording.maskTextSelector, "*");
    assert.equal(options.session_recording.maskAttributeFn, maskAttribute);
    assert.equal(options.session_recording.maskCapturedNetworkRequestFn({ name: "/l/secret" }).name, "/l/:token");
});

function fakeClient(known) {
    const calls = [];

    return {
        calls,
        get_property: () => {
            return known;
        },
        identify: (id) => {
            calls.push(["identify", id]);
        },
        reset: () => {
            calls.push(["reset"]);
        },
    };
}

test("each change of identity, signing in included, starts over so a recording has one owner", () => {
    const cases = [
        [undefined, "7", [["reset"], ["identify", "7"]]],
        ["7", "7", []],
        ["7", null, [["reset"]]],
        ["7", "8", [["reset"], ["identify", "8"]]],
        [undefined, null, []],
    ];

    for (const [known, userId, expected] of cases) {
        const client = fakeClient(known);

        syncIdentity(client, userId);

        assert.deepEqual(client.calls, expected, `${known} then ${userId}`);
    }
});
