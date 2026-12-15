import { URLSearchParams } from "node:url";
import * as Area from "../models/area.js";
import { notFound } from "../utils/errors.js";
import { dayLabel, WEEKDAYS } from "../utils/dayLabel.js";
import {
    parseId, todayString, validateAreaName, validateAreaDays, validateAreaCity, validatePreferredDate,
} from "../utils/validation.js";
import { companyOf } from "../utils/company.js";
import { rebookingContext } from "../utils/rebookingContext.js";
import { areaCalendar, calendarMonth, calendarBounds } from "../utils/areaCalendar.js";

const NAME_TAKEN = "An area with that name already exists.";

function contextFrom(req) {
    return rebookingContext(req.method === "GET" ? req.query : req.body);
}

function areaLocation(req, id) {
    return `/staff/areas/${id}${contextFrom(req)?.query ?? ""}`;
}

function listLocation(req, month, calendarOpen = false) {
    const query = new URLSearchParams(contextFrom(req)?.query.slice(1) ?? "");
    if (month) {
        query.set("month", month);
    }
    if (calendarOpen) {
        query.set("calendar", "open");
    }
    return `/staff/areas${query.size > 0 ? `?${query}` : ""}${calendarOpen ? "#calendar-heading" : ""}`;
}

async function listPage(req, res, { errors = [], values = {}, status = 200, calendarOpen = false } = {}) {
    const context = contextFrom(req);
    const today = todayString();
    const source = req.method === "GET" ? req.query : req.body;
    const defaultMonth = context && context.year !== Number(today.slice(0, 4))
        ? `${context.year}-01` : today.slice(0, 7);
    const month = calendarMonth(source.month, defaultMonth);
    const { start, end } = calendarBounds(month);
    const areas = await Area.list(req.app.locals.db, companyOf(req), today, context?.year ?? null);
    const assignments = await Area.daysInMonth(req.app.locals.db, companyOf(req), start, end);
    const horizon = new Date(Date.parse(`${today}T00:00:00Z`) + 366 * 86400000).toISOString().slice(0, 10);
    const minDay = context ? [today, `${context.year}-01-01`].sort().at(-1) : today;
    const maxDay = context ? [horizon, `${context.year}-12-31`].sort()[0] : horizon;
    res.status(status).render("staff/areas", {
        title: "Areas", areas, errors, values, rebookingContext: context,
        calendar: areaCalendar(month, assignments, today), minDay, maxDay,
        calendarOpen: calendarOpen || req.query.calendar === "open",
        calendarUrl: (selectedMonth) => {
            return listLocation(req, selectedMonth, true);
        },
    });
}

// Both calendar layouts submit the same explicit add/remove actions, with no script dependency.
export async function editCalendarDay(req, res) {
    const id = parseId(req.body.areaId);
    const area = id && await Area.find(req.app.locals.db, companyOf(req), id);
    if (!area) {
        throw notFound();
    }
    const day = typeof req.body.day === "string" ? req.body.day : "";
    const error = validatePreferredDate(day);
    const context = contextFrom(req);
    const errors = error ? [error] : [];
    if (context && !day.startsWith(`${context.year}-`)) {
        errors.push(`Choose service days in ${context.year} for this rebooking setup.`);
    }
    if (!["add", "remove"].includes(req.body.operation)) {
        errors.push("Choose whether to add or remove an assignment.");
    }
    if (errors.length > 0) {
        return listPage(req, res, { errors, values: req.body, status: 400, calendarOpen: true });
    }
    if (req.body.operation === "add") {
        await Area.addDays(req.app.locals.db, companyOf(req), area.id, [day]);
    } else if (!await Area.removeDay(req.app.locals.db, companyOf(req), area.id, day)) {
        return listPage(req, res, {
            errors: ["That assignment was already removed. Refresh and try again."], status: 400, calendarOpen: true,
        });
    }
    res.redirect(303, listLocation(req, calendarMonth(req.body.month, day.slice(0, 7)), true));
}

// Many areas to one day (add), or many areas from one day to another (move, when fromDay is sent). Both come from
// the same form, whether the areas were ticked and a date typed or dragged onto a calendar day. Every day must be one
// staff may change today, and both days must be in the rebooking year during rebooking setup.
export async function assignCalendarDays(req, res) {
    const db = req.app.locals.db;
    const ids = [...new Set([].concat(req.body.areaIds ?? []).map(parseId).filter(Boolean))];
    const day = typeof req.body.day === "string" ? req.body.day : "";
    const fromDay = typeof req.body.fromDay === "string" ? req.body.fromDay : "";
    const moving = fromDay !== "";
    const context = contextFrom(req);
    const errors = [];
    const dayError = validatePreferredDate(day);
    const fromError = moving ? validatePreferredDate(fromDay) : null;

    if (ids.length === 0) {
        errors.push("Choose at least one area.");
    } else if (ids.length > Area.MAX_BULK_AREAS) {
        errors.push(`Choose at most ${Area.MAX_BULK_AREAS} areas at a time.`);
    }

    if (dayError || fromError) {
        errors.push(dayError ?? fromError);
    } else if (moving && fromDay === day) {
        errors.push("Choose a different day to move to.");
    } else if (context && ![day, ...(moving ? [fromDay] : [])].every((chosen) => {
        return chosen.startsWith(`${context.year}-`);
    })) {
        errors.push(`Choose service days in ${context.year} for this rebooking setup.`);
    }

    if (errors.length > 0) {
        return listPage(req, res, { errors, values: req.body, status: 400, calendarOpen: true });
    }

    const changed = moving
        ? (await Area.moveAreasToDay(db, companyOf(req), ids, fromDay, day)).length
        : await Area.assignAreasToDay(db, companyOf(req), ids, day);

    if (changed === 0) {
        return listPage(req, res, {
            errors: [moving
                ? "Those areas are no longer assigned to that day. Refresh and try again."
                : "Those areas could not be assigned. Refresh and try again."],
            status: 400, calendarOpen: true,
        });
    }

    res.redirect(303, listLocation(req, calendarMonth(req.body.month, day.slice(0, 7)), true));
}

export async function list(req, res) {
    await listPage(req, res);
}

export async function create(req, res) {
    const { name, errors } = validateAreaName(req.body.name);

    if (errors.length === 0 && await Area.create(req.app.locals.db, companyOf(req), name) === null) {
        errors.push(NAME_TAKEN);
    }

    if (errors.length > 0) {
        return listPage(req, res, { errors, values: { name }, status: 400 });
    }

    res.redirect(303, listLocation(req, calendarMonth(req.body.month, null)));
}

async function loadArea(req) {
    const id = parseId(req.params.id);
    const area = id && await Area.find(req.app.locals.db, companyOf(req), id);

    if (!area) {
        throw notFound();
    }

    return area;
}

async function areaPage(req, res, area, { errors = [], values = {}, status = 200 } = {}) {
    const days = await Area.upcomingDays(req.app.locals.db, companyOf(req), area.id, todayString());
    const context = contextFrom(req);
    const serviceDays = context ? days.filter((day) => {
        return day.startsWith(`${context.year}-`);
    }) : [];
    const minDay = context ? [todayString(), `${context.year}-01-01`].sort().at(-1) : todayString();
    const horizon = new Date(Date.parse(`${todayString()}T00:00:00Z`) + 366 * 86400000).toISOString().slice(0, 10);
    const maxDay = context ? [horizon, `${context.year}-12-31`].sort()[0] : horizon;
    res.status(status).render("staff/area", {
        title: area.name, area, errors, values, today: todayString(), weekdays: WEEKDAYS,
        rebookingContext: context, serviceDays, minDay, maxDay, setupUnavailable: minDay > maxDay,
        days: days.map((day) => {
            return { day, label: dayLabel(day) };
        }),
    });
}

export async function show(req, res) {
    await areaPage(req, res, await loadArea(req));
}

export async function rename(req, res) {
    const area = await loadArea(req);
    const { name, errors } = validateAreaName(req.body.name);

    if (errors.length === 0 && await Area.rename(req.app.locals.db, companyOf(req), area.id, name) === false) {
        errors.push(NAME_TAKEN);
    }

    if (errors.length > 0) {
        return areaPage(req, res, area, { errors, values: { name }, status: 400 });
    }

    res.redirect(303, areaLocation(req, area.id));
}

export async function addDays(req, res) {
    const area = await loadArea(req);
    const { days, errors } = validateAreaDays(req.body);
    const context = contextFrom(req);

    if (context && days.some((day) => {
        return !day.startsWith(`${context.year}-`);
    })) {
        errors.push(`Choose service days in ${context.year} for this rebooking setup.`);
    }

    if (errors.length > 0) {
        return areaPage(req, res, area, { errors, values: req.body, status: 400 });
    }

    await Area.addDays(req.app.locals.db, companyOf(req), area.id, days);
    res.redirect(303, areaLocation(req, area.id));
}

export async function removeDay(req, res) {
    const area = await loadArea(req);
    const day = String(req.body.day ?? "");

    // Only a real date reaches the query; anything else is treated as a day that is not there.
    const removed = /^\d{4}-\d{2}-\d{2}$/.test(day)
        && await Area.removeDay(req.app.locals.db, companyOf(req), area.id, day);

    if (!removed) {
        throw notFound();
    }

    res.redirect(303, areaLocation(req, area.id));
}

const MAX_CITY_EDITS = 500;

// One form sets many cities: every field named city_<area id> is an area's city. Nothing is saved unless every one
// is valid. An id that is not an area is ignored. Setting a city where it did not change touches nothing.
export async function setCities(req, res) {
    const entries = Object.entries(req.body)
        .map(([key, value]) => {
            return [/^city_(\d{1,9})$/.exec(key)?.[1], value];
        })
        .filter(([id]) => {
            return id !== undefined;
        })
        .slice(0, MAX_CITY_EDITS);
    const checked = entries.map(([id, value]) => {
        return { id: Number(id), ...validateAreaCity(value) };
    });
    const bad = checked.filter((entry) => {
        return entry.errors.length > 0;
    });

    if (bad.length > 0) {
        return listPage(req, res, { errors: ["Enter a city of up to 100 characters for each area."], status: 400 });
    }

    for (const { id, city } of checked) {
        await Area.setCity(req.app.locals.db, companyOf(req), id, city);
    }

    res.redirect(303, listLocation(req, calendarMonth(req.body.month, null)));
}
