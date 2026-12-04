import * as Area from "../models/area.js";
import * as LinkBatch from "../models/linkBatch.js";
import * as Rebooking from "../models/rebooking.js";
import { renderResult, renderResults } from "./linkBatches.js";
import { notFound } from "../utils/errors.js";
import { normalizePhone } from "../utils/normalize.js";
import { parseId, todayString, validateRebooking, DEFAULT_REBOOK_MESSAGE } from "../utils/validation.js";
import { companyOf } from "../utils/company.js";
import { posthog } from "../posthog.js";
import { rebookingContext } from "../utils/rebookingContext.js";

async function serviceDaySetup(db, companyId, choice, year, customerIds) {
    const areas = await Area.list(db, companyId, todayString(), year);
    const groups = choice === "all"
        ? await LinkBatch.groupByOwningArea(db, companyId, customerIds)
        : areas.filter((area) => {
            return area.id === Number(choice);
        }).map((area) => {
            return { areaId: area.id, areaName: area.name, customerIds };
        });
    const context = rebookingContext({ rebookingYear: year, rebookingArea: choice });

    return groups.map((group) => {
        const area = areas.find((item) => {
            return item.id === group.areaId;
        });
        return {
            ...group, days: area?.upcoming_days ?? 0, ready: (area?.upcoming_days ?? 0) > 0,
            setupUrl: area ? `/staff/areas/${area.id}${context.query}` : "/staff/customers",
        };
    });
}

// Names and phones, so the page is never cached.
// choice is "all" (every customer), an area id, or null (nothing chosen yet).
async function page(req, res, options) {
    const {
        choice, year, days = 30, template = DEFAULT_REBOOK_MESSAGE, errors = [], status = 200,
        selectedCustomerIds = null, includeActive = false,
    } = options;
    const db = req.app.locals.db;
    const areas = await Area.list(db, companyOf(req), todayString());
    const customers = choice ? await Rebooking.forArea(db, companyOf(req), choice === "all" ? null : choice, year) : [];
    const counts = Rebooking.countByGroup(customers);
    const context = rebookingContext({ rebookingYear: year, rebookingArea: choice });
    const setup = choice ? await serviceDaySetup(db, companyOf(req), choice, year, customers.map((customer) => {
        return customer.id;
    })) : [];
    const readyCustomers = new Set(setup.filter((area) => {
        return area.ready;
    }).flatMap((area) => {
        return area.customerIds;
    }));
    const selected = selectedCustomerIds === null ? null : new Set(selectedCustomerIds);

    res.set("Cache-Control", "no-store");
    res.status(status).render("staff/rebooking", {
        title: "Rebooking", areas, choice, year, days, template, errors, counts, limit: LinkBatch.MAX_BATCH,
        rebookingContext: context, setup, canMakeLinks: setup.some((area) => {
            return area.ready;
        }), includeActive,
        groups: Rebooking.GROUPS.map((group) => {
            return {
                key: group,
                customers: customers.filter((customer) => {
                    return customer.group === group;
                }).map((customer) => {
                    const textable = normalizePhone(customer.phone ?? "").length >= 10;
                    const ready = readyCustomers.has(customer.id);
                    return {
                        ...customer, textable, ready,
                        checked: ready && (selected ? selected.has(customer.id) : group === "not_yet_booked" && textable),
                    };
                }),
            };
        }),
    });
}

function yearFrom(value) {
    const asked = /^\d{4}$/.test(String(value ?? "")) ? Number(value) : null;
    return asked && asked >= 2000 && asked <= 2100 ? asked : Number(todayString().slice(0, 4));
}

export async function show(req, res) {
    const areaId = req.query.areaId === "all" ? null : parseId(req.query.areaId);
    const area = areaId ? await Area.find(req.app.locals.db, companyOf(req), areaId) : null;
    const choice = req.query.areaId === "all" ? "all" : area ? areaId : null;
    await page(req, res, { choice, year: yearFrom(req.query.year) });
}

// Makes links for the ticked customers only, then shows them on the same one-time page as a link batch.
export async function makeLinks(req, res) {
    const { values, errors } = validateRebooking(req.body);

    if (errors.length > 0) {
        return page(req, res, {
            choice: values.allAreas ? "all" : values.areaId, year: yearFrom(req.body.year), days: req.body.days,
            template: values.template, errors, status: 400,
            selectedCustomerIds: values.customerIds, includeActive: values.includeActive,
        });
    }

    // Recheck the selected, textable recipients before creating any links. All areas checks only their owning areas.
    const candidates = await Rebooking.forArea(req.app.locals.db, companyOf(req), values.areaId, values.year);
    const wanted = new Set(values.customerIds);
    const recipients = candidates.filter((customer) => {
        return wanted.has(customer.id) && normalizePhone(customer.phone ?? "").length >= 10
            && (values.includeActive || !customer.hasActiveLink);
    }).map((customer) => {
        return customer.id;
    });
    const choice = values.allAreas ? "all" : values.areaId;
    const setup = recipients.length > 0
        ? await serviceDaySetup(req.app.locals.db, companyOf(req), choice, values.year, recipients) : [];
    const missing = setup.filter((area) => {
        return !area.ready;
    });

    if (missing.length > 0) {
        const areaNames = missing.map((area) => {
            return area.areaName;
        }).join(", ");
        const assignment = missing.some((area) => {
            return area.areaId === null;
        }) ? " Assign customers without an area to an area first." : "";
        return page(req, res, {
            choice, year: values.year, days: values.days, template: values.template, status: 400,
            selectedCustomerIds: values.customerIds, includeActive: values.includeActive,
            errors: [`Set up upcoming service days in ${values.year} for ${areaNames} before making rebooking links.${assignment}`],
        });
    }

    const context = rebookingContext({ rebookingYear: values.year, rebookingArea: choice });

    // Every area at once is one batch per owning area, so no single batch has to fit under the cap.
    if (values.allAreas) {
        const sections = await LinkBatch.createForAllAreas(req.app.locals.db, companyOf(req), {
            createdBy: req.session.user.id, days: values.days, includeActive: values.includeActive,
            customerIds: values.customerIds, requiredYear: values.year,
        });
        const created = sections.filter((section) => {
            return section.batchId;
        });
        const linkCount = created.reduce((count, section) => {
            return count + section.rows.length;
        }, 0);

        if (created.length > 0) {
            posthog?.capture({
                event: "rebooking_links_created",
                properties: { batch_count: created.length, link_count: linkCount, scope: "all_areas" },
            });
        }
        return renderResults(req, res, {
            template: values.template, days: values.days, sections, rebookingContext: context,
        });
    }

    const result = await LinkBatch.create(req.app.locals.db, companyOf(req), {
        areaId: values.areaId, createdBy: req.session.user.id, days: values.days,
        includeActive: values.includeActive, customerIds: values.customerIds, requiredYear: values.year,
    });

    if (result.error === "not_found") {
        throw notFound();
    }

    if (result.error === "service_days") {
        return page(req, res, {
            choice, year: values.year, days: values.days, template: values.template, status: 400,
            selectedCustomerIds: values.customerIds, includeActive: values.includeActive,
            errors: [`Service days changed. Set up upcoming service days in ${values.year} before making links.`],
        });
    }

    if (result.error === "too_many") {
        return page(req, res, {
            choice: values.areaId, year: values.year, days: values.days,
            template: values.template, status: 400,
            errors: [`That would make ${result.count} links. A batch holds at most ${LinkBatch.MAX_BATCH}.`],
        });
    }

    posthog?.capture({
        event: "rebooking_links_created",
        properties: { batch_count: 1, link_count: result.rows.length, scope: "area" },
    });
    await renderResult(req, res, {
        areaId: values.areaId, template: values.template, days: values.days, result, rebookingContext: context,
    });
}
