import * as Area from "../models/area.js";
import { notFound } from "../utils/errors.js";
import { dayLabel, WEEKDAYS } from "../utils/dayLabel.js";
import {
    parseId, todayString, validateAreaName, validateAreaDays, validateAreaCity,
} from "../utils/validation.js";
import { companyOf } from "../utils/company.js";
import { rebookingContext } from "../utils/rebookingContext.js";

const NAME_TAKEN = "An area with that name already exists.";

function contextFrom(req) {
    return rebookingContext(req.method === "GET" ? req.query : req.body);
}

function areaLocation(req, id) {
    return `/staff/areas/${id}${contextFrom(req)?.query ?? ""}`;
}

async function listPage(req, res, { errors = [], values = {}, status = 200 } = {}) {
    const context = contextFrom(req);
    const areas = await Area.list(req.app.locals.db, companyOf(req), todayString(), context?.year ?? null);
    res.status(status).render("staff/areas", { title: "Areas", areas, errors, values, rebookingContext: context });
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

    res.redirect(303, `/staff/areas${contextFrom(req)?.query ?? ""}`);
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

    res.redirect(303, `/staff/areas${contextFrom(req)?.query ?? ""}`);
}
