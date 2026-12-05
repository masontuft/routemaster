import { dayLabel } from "./dayLabel.js";

const DAY_MS = 86400000;

export function calendarMonth(value, fallback) {
    return typeof value === "string" && /^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(value) ? value : fallback;
}

export function calendarBounds(month) {
    const next = new Date(`${month}-01T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    return { start: `${month}-01`, end: next.toISOString().slice(0, 10) };
}

// UTC arithmetic keeps date-only assignments on their saved day in every server time zone.
export function areaCalendar(month, assignments, today) {
    const { start, end } = calendarBounds(month);
    const first = new Date(`${start}T00:00:00Z`);
    const next = new Date(`${end}T00:00:00Z`);
    const previous = new Date(first);
    previous.setUTCMonth(previous.getUTCMonth() - 1);
    const byDay = new Map();
    for (const assignment of assignments) {
        if (!byDay.has(assignment.day)) {
            byDay.set(assignment.day, []);
        }
        byDay.get(assignment.day).push(assignment);
    }
    const days = [];
    for (let date = first; date < next; date = new Date(date.getTime() + DAY_MS)) {
        const day = date.toISOString().slice(0, 10);
        days.push({ day, number: date.getUTCDate(), label: dayLabel(day), areas: byDay.get(day) ?? [] });
    }
    return {
        month,
        label: first.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
        start, end,
        previous: calendarMonth(previous.toISOString().slice(0, 7), null),
        next: calendarMonth(next.toISOString().slice(0, 7), null),
        offset: first.getUTCDay(), days, today,
        hasAssignments: days.some((day) => {
            return day.areas.length > 0;
        }),
    };
}
