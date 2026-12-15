// Lets staff choose several dates in the calendar's Add an Assignment and Assign Several Areas forms. Each chosen date
// is a chip with a hidden `days` field, so the form submits them all. Without this file the single date field still
// works on its own; the server accepts either.

const MAX_DAYS = 31;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// 'YYYY-MM-DD' to "Tuesday, 2026-11-10", read in UTC so no time zone moves the day (the server uses the same format).
export function labelFor(day) {
    return `${WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]}, ${day}`;
}

// The list after adding value, kept in date order, or the same list with a reason it was refused. Pure, so it can be
// tested without a browser. The server checks every date again.
export function addDate(list, value, min, max) {
    if (!DAY.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
        return { list, problem: "Choose a date first." };
    }

    if (value < min || value > max) {
        return { list, problem: "That date is outside the days you can change." };
    }

    if (list.includes(value)) {
        return { list, problem: "That date is already in the list." };
    }

    if (list.length >= MAX_DAYS) {
        return { list, problem: `Choose at most ${MAX_DAYS} dates at a time.` };
    }

    return { list: [...list, value].sort(), problem: null };
}

export function removeDate(list, value) {
    return list.filter((day) => {
        return day !== value;
    });
}

export function wire(root) {
    const form = root.closest("form");
    const input = form.querySelector('input[type="date"]');
    const chips = root.querySelector(".date-chips");
    const add = root.querySelector("[data-add-date]");
    const status = root.querySelector("[data-date-status]");
    const current = () => {
        return Array.from(chips.querySelectorAll('input[name="days"]')).map((field) => {
            return field.value;
        });
    };

    function render(list) {
        chips.replaceChildren(...list.map((day) => {
            const item = globalThis.document.createElement("li");
            const field = globalThis.document.createElement("input");
            const text = globalThis.document.createElement("span");
            const remove = globalThis.document.createElement("button");
            field.type = "hidden";
            field.name = "days";
            field.value = day;
            text.textContent = labelFor(day);
            remove.type = "button";
            remove.className = "secondary";
            remove.dataset.removeDate = "";
            remove.textContent = "Remove";
            remove.setAttribute("aria-label", `Remove ${day}`);
            item.append(field, text, remove);
            return item;
        }));
        // A chosen date satisfies the form, so the date box no longer has to be filled in.
        input.required = list.length === 0;
    }

    add.addEventListener("click", () => {
        const result = addDate(current(), input.value, input.min, input.max);
        status.textContent = result.problem ?? `${result.list.length} ${result.list.length === 1 ? "date" : "dates"} chosen`;

        if (!result.problem) {
            render(result.list);
            input.value = "";
        }
    });

    chips.addEventListener("click", (event) => {
        const button = event.target.closest("[data-remove-date]");

        if (button) {
            const day = button.closest("li").querySelector('input[name="days"]').value;
            const list = removeDate(current(), day);
            render(list);
            status.textContent = `${list.length} ${list.length === 1 ? "date" : "dates"} chosen`;
        }
    });

    input.required = current().length === 0;
    add.hidden = false;
}

for (const root of globalThis.document?.querySelectorAll("[data-date-list]") ?? []) {
    wire(root);
}
