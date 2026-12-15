// Drag and drop for the Areas calendar. The page works without this file: the "Assign Several Areas" form already
// assigns ticked areas to a date. This file only lets staff drop areas onto a calendar day instead of typing the
// date, and drag an assignment (or a whole day) to another day. A drop fills in that same form and submits it, so the
// server checks every rule again.
//
// HTML drag and drop does not work on most touch screens, so phones keep using the form.

const AREA_ID = /^\d{1,9}$/;

// Days staff may change are the ones from minDay to maxDay (inclusive 'YYYY-MM-DD' strings compare correctly).
export function canDrop(day, minDay, maxDay) {
    return typeof day === "string" && day >= minDay && day <= maxDay;
}

// Dragging an area that is ticked carries every ticked area; dragging one that is not carries just that area.
export function areasToDrag(draggedId, tickedIds) {
    return tickedIds.includes(draggedId) ? [...new Set(tickedIds)] : [draggedId];
}

// What a drop on targetDay should send, or null when the drop means nothing: no areas, an id that is not a number,
// or a move onto the day it came from. fromDay is "" for areas that came from the checklist (an add).
export function planDrop(payload, targetDay) {
    const ids = Array.isArray(payload?.areaIds) ? payload.areaIds.map(String) : [];
    const fromDay = typeof payload?.fromDay === "string" ? payload.fromDay : "";

    if (ids.length === 0 || !ids.every((id) => {
        return AREA_ID.test(id);
    })) {
        return null;
    }

    return fromDay === targetDay ? null : { areaIds: ids, fromDay, day: targetDay };
}

function readPayload(event) {
    try {
        return JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch {
        return null;
    }
}

function startDrag(event, payload) {
    event.dataTransfer.setData("text/plain", JSON.stringify(payload));
    event.dataTransfer.effectAllowed = "move";
}

export function wire(form, calendar) {
    const minDay = form.elements.day.min;
    const maxDay = form.elements.day.max;
    const boxes = () => {
        return Array.from(form.querySelectorAll('input[name="areaIds"]'));
    };
    const ticked = () => {
        return boxes().filter((box) => {
            return box.checked;
        }).map((box) => {
            return box.value;
        });
    };

    for (const chip of form.querySelectorAll("[data-area-chip]")) {
        chip.draggable = true;
        chip.addEventListener("dragstart", (event) => {
            startDrag(event, { areaIds: areasToDrag(chip.dataset.areaId, ticked()), fromDay: "" });
        });
    }

    for (const item of calendar.querySelectorAll("[data-assignment]")) {
        item.draggable = true;
        item.addEventListener("dragstart", (event) => {
            event.stopPropagation();
            startDrag(event, { areaIds: [item.dataset.areaId], fromDay: item.dataset.fromDay });
        });
    }

    for (const handle of calendar.querySelectorAll("[data-move-day]")) {
        handle.draggable = true;
        handle.addEventListener("dragstart", (event) => {
            startDrag(event, { areaIds: handle.dataset.areaIds.split(","), fromDay: handle.dataset.moveDay });
        });
    }

    for (const cell of calendar.querySelectorAll("[data-drop-day]")) {
        const day = cell.dataset.dropDay;

        if (!canDrop(day, minDay, maxDay)) {
            continue;
        }

        cell.addEventListener("dragover", (event) => {
            event.preventDefault();
            cell.classList.add("calendar-day-over");
        });
        cell.addEventListener("dragleave", () => {
            cell.classList.remove("calendar-day-over");
        });
        cell.addEventListener("drop", (event) => {
            event.preventDefault();
            cell.classList.remove("calendar-day-over");
            const plan = planDrop(readPayload(event), day);

            if (!plan) {
                return;
            }

            for (const box of boxes()) {
                box.checked = plan.areaIds.includes(box.value);
            }

            form.elements.day.value = plan.day;
            form.elements.fromDay.value = plan.fromDay;
            // A drop means this one day, whatever dates were listed in the form.
            for (const field of form.querySelectorAll('input[name="days"]')) {
                field.remove();
            }
            form.requestSubmit();
        });
    }

    for (const hint of globalThis.document.querySelectorAll("[data-drag-hint]")) {
        hint.hidden = false;
    }
}

const form = globalThis.document?.getElementById("assign-areas-form");
const calendar = globalThis.document?.querySelector(".area-calendar");

if (form && calendar) {
    wire(form, calendar);
}
