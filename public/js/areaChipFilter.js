// Filter box for the Assign Several Areas checklist. It only hides and shows chips; the checkboxes, the form and the
// server rules are untouched, and without this file the full list is simply shown.

// A chip matches when every word typed appears somewhere in the name, ignoring case and extra spaces. An empty box
// matches everything.
export function matchesName(name, query) {
    const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const lower = String(name ?? "").toLowerCase();

    return words.every((word) => {
        return lower.includes(word);
    });
}

// A ticked area is never hidden: it would still be submitted, so it must stay in view.
export function isShown(name, query, ticked) {
    return ticked || matchesName(name, query);
}

export function wire(root) {
    const input = root.querySelector("input[type=search]");
    const status = root.querySelector("[data-area-filter-status]");
    const form = root.closest("form");
    const chips = () => {
        return Array.from(form.querySelectorAll("[data-area-chip]"));
    };

    function apply() {
        let shown = 0;

        for (const chip of chips()) {
            const box = chip.querySelector("input");
            const visible = isShown(chip.textContent, input.value, box.checked);
            chip.closest("li").hidden = !visible;
            shown += visible ? 1 : 0;
        }

        for (const group of form.querySelectorAll(".area-chip-group")) {
            const list = group.querySelector(".area-chips");
            const note = group.querySelector("[data-area-group-empty]");

            if (list && note === null) {
                let message = group.querySelector("[data-area-no-match]");
                const any = Array.from(list.children).some((item) => {
                    return !item.hidden;
                });

                if (!any && !message) {
                    message = globalThis.document.createElement("p");
                    message.dataset.areaNoMatch = "";
                    message.textContent = "No areas match.";
                    list.after(message);
                }

                if (message) {
                    message.hidden = any;
                }
            }
        }

        status.textContent = input.value.trim() === "" ? "" : `${shown} of ${chips().length} areas shown`;
    }

    input.addEventListener("input", apply);
    form.addEventListener("change", apply);
    // Enter in the box must not submit the form and assign the ticked areas.
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
        }
    });

    root.hidden = false;
}

const root = globalThis.document?.querySelector("[data-area-filter]");

if (root) {
    wire(root);
}
