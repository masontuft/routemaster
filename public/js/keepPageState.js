// Keeps the Areas page where staff left it after a form submit. Before a form leaves the page, remember which
// <details> sections are open and how far the page is scrolled; after the redirect, put both back once. Without this
// file the server still reopens the calendar, so the page works either way.

const KEY = "keepPageState";
const MAX_AGE_MS = 60000;

// Pure so it can be tested without a browser: the saved snapshot applies only to the same path, and only briefly.
export function usable(saved, path, now) {
    return Boolean(saved)
        && saved.path === path
        && Array.isArray(saved.open)
        && Number.isFinite(saved.scrollY)
        && now - saved.at <= MAX_AGE_MS;
}

export function snapshot(path, openFlags, scrollY, now) {
    return { path, open: openFlags, scrollY, at: now };
}

function sections() {
    return Array.from(globalThis.document.querySelectorAll("details"));
}

function save() {
    const flags = sections().map((section) => {
        return section.open;
    });
    globalThis.sessionStorage.setItem(KEY, JSON.stringify(
        snapshot(globalThis.location.pathname, flags, globalThis.scrollY, Date.now()),
    ));
}

function restore() {
    let saved = null;
    try {
        saved = JSON.parse(globalThis.sessionStorage.getItem(KEY));
    } catch {
        saved = null;
    }
    globalThis.sessionStorage.removeItem(KEY);

    if (!usable(saved, globalThis.location.pathname, Date.now())) {
        return;
    }

    sections().forEach((section, index) => {
        if (saved.open[index] === true) {
            section.open = true;
        }
    });

    // The browser scrolls to the #calendar-heading anchor once the page has loaded, which would undo this, so wait
    // for that and then put the page back where it was.
    const scrollBack = () => {
        globalThis.requestAnimationFrame(() => {
            globalThis.scrollTo(0, saved.scrollY);
        });
    };

    if (globalThis.document.readyState === "complete") {
        scrollBack();
    } else {
        globalThis.addEventListener("load", scrollBack, { once: true });
    }
}

if (globalThis.document && globalThis.sessionStorage) {
    globalThis.history.scrollRestoration = "manual";
    restore();
    globalThis.document.addEventListener("submit", save);
}
