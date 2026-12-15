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

export function snapshot(path, openKeys, scrollY, now) {
    return { path, open: openKeys, scrollY, at: now };
}

// A section is known by its id when it has one (the calendar's "show more" sections come and go as areas move, so
// their position is not stable), otherwise by its position among the sections that have no id.
export function keyFor(id, position) {
    return id ? `id:${id}` : `pos:${position}`;
}

function keyed() {
    let position = 0;

    return Array.from(globalThis.document.querySelectorAll("details")).map((section) => {
        return { section, key: keyFor(section.id, section.id ? -1 : position++) };
    });
}

function save() {
    const openKeys = keyed().filter(({ section }) => {
        return section.open;
    }).map(({ key }) => {
        return key;
    });
    globalThis.sessionStorage.setItem(KEY, JSON.stringify(
        snapshot(globalThis.location.pathname, openKeys, globalThis.scrollY, Date.now()),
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

    for (const { section, key } of keyed()) {
        if (saved.open.includes(key)) {
            section.open = true;
        }
    }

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
