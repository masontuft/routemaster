import { MAX_PASSWORD_BYTES } from "./password.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value) {
    return String(value ?? "").trim().toLowerCase();
}

// An email for a login, typed once (an owner changing someone else's) or twice (your own). Returns { email, errors }.
export function validateNewEmail(body, { confirmed = false } = {}) {
    const email = normalizeEmail(body.email);
    const errors = [];

    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
        errors.push("Enter a valid email address.");
    } else if (confirmed && email !== normalizeEmail(body.confirm)) {
        errors.push("The two email addresses do not match.");
    }

    return { email, errors };
}

// The form that changes your own password: the current one, then the new one twice, by the registration
// rules. Returns { current, password, errors }.
export function validatePasswordChange(body) {
    const current = String(body.current ?? "");
    const password = String(body.password ?? "");
    const confirm = String(body.confirm ?? "");
    const errors = [];

    if (current === "") {
        errors.push("Enter your current password.");
    }

    if (password.length < 8) {
        errors.push("The new password must be at least 8 characters.");
    }

    if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
        errors.push(`The new password must be at most ${MAX_PASSWORD_BYTES} bytes.`);
    }

    if (password !== confirm) {
        errors.push("The new passwords do not match.");
    }

    if (password !== "" && password === current) {
        errors.push("The new password must be different from the current one.");
    }

    return { current, password, errors };
}

export function validateResetPassword(body) {
    const password = String(body.password ?? "");
    const confirm = String(body.confirm ?? "");
    const errors = [];

    if (password.length < 8) {
        errors.push("The new password must be at least 8 characters.");
    }

    if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
        errors.push(`The new password must be at most ${MAX_PASSWORD_BYTES} bytes.`);
    }

    if (password !== confirm) {
        errors.push("The new passwords do not match.");
    }

    return { password, errors };
}

export function validateRegistration(body) {
    const email = normalizeEmail(body.email);
    const password = String(body.password ?? "");
    const confirm = String(body.confirm ?? "");
    const errors = [];

    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
        errors.push("Enter a valid email address.");
    }

    if (password.length < 8) {
        errors.push("Password must be at least 8 characters.");
    }

    if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
        errors.push(`Password must be at most ${MAX_PASSWORD_BYTES} bytes.`);
    }

    if (password !== confirm) {
        errors.push("Passwords do not match.");
    }

    return { email, password, errors };
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export function todayString(now = new Date()) {
    return now.toISOString().slice(0, 10);
}

// A real calendar date from today up to one year ahead.
export function validatePreferredDate(value, today = todayString()) {
    const date = String(value ?? "");
    const parsed = new Date(`${date}T00:00:00Z`);

    if (!DATE_PATTERN.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
        return "Choose a valid date.";
    }

    if (date < today) {
        return "Choose a date that is today or later.";
    }

    if (parsed.getTime() - new Date(`${today}T00:00:00Z`).getTime() > 366 * DAY_MS) {
        return "Choose a date within the next year.";
    }

    return null;
}

// The typed details of a request waiting in Needs Review. The day only has to be a real date, because an imported row
// can be from a past season. A phone may be blank; a name and street may not, since matching needs them.
export function validateHeldRequest(body) {
    const values = {
        name: String(body.name ?? "").trim(),
        phone: String(body.phone ?? "").trim(),
        address: String(body.address ?? "").trim(),
        preferredDate: String(body.preferredDate ?? "").trim(),
    };
    const errors = [];
    const parsed = new Date(`${values.preferredDate}T00:00:00Z`);

    if (!values.name || values.name.length > 100) {
        errors.push("Enter a name of up to 100 characters.");
    }

    if (values.phone && (values.phone.length > 30 || values.phone.replace(/\D/g, "").length < 10)) {
        errors.push("Enter a phone number with at least 10 digits, or leave it blank.");
    }

    if (!values.address || values.address.length > 120) {
        errors.push("Enter a street address of up to 120 characters.");
    }

    if (!DATE_PATTERN.test(values.preferredDate) || Number.isNaN(parsed.getTime())
        || parsed.toISOString().slice(0, 10) !== values.preferredDate) {
        errors.push("Choose a valid date.");
    }

    return { values, errors };
}

export function parseId(value) {
    return /^\d{1,9}$/.test(String(value)) ? Number(value) : null;
}

export function validateProperty(body) {
    const street = String(body.street ?? "").trim();
    const city = String(body.city ?? "").trim();
    const zip = String(body.zip ?? "").trim();
    const errors = [];

    if (!street || street.length > 120) {
        errors.push("Enter a street address.");
    }

    if (!city || city.length > 80) {
        errors.push("Enter a city.");
    }

    if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) {
        errors.push("Enter a valid ZIP code.");
    }

    return { values: { street, city, zip, notes: String(body.notes ?? "").trim().slice(0, 500) }, errors };
}

// Edits check only the fields that were posted and that the role may change. A blank city, ZIP or note is allowed,
// because a property imported from a spreadsheet may not have them yet. Name and street can never be blank.
export function validateCustomerEdit(body, fields) {
    const values = {};
    const errors = [];

    if (fields.includes("name") && "name" in body) {
        values.name = String(body.name ?? "").trim();
        if (!values.name || values.name.length > 100) {
            errors.push("Enter a name of up to 100 characters.");
        }
    }

    if (fields.includes("phone") && "phone" in body) {
        values.phone = String(body.phone ?? "").trim();
        if (values.phone && (values.phone.length > 30 || values.phone.replace(/\D/g, "").length < 10)) {
            errors.push("Enter a phone number with at least 10 digits, or leave it blank.");
        }
    }

    if (fields.includes("email") && "email" in body) {
        values.email = normalizeEmail(body.email);
        if (values.email && (!EMAIL_PATTERN.test(values.email) || values.email.length > 254)) {
            errors.push("Enter a valid email address, or leave it blank.");
        }
    }

    return { values, errors };
}

export function validatePropertyEdit(body, fields) {
    const values = {};
    const errors = [];

    if (fields.includes("street") && "street" in body) {
        values.street = String(body.street ?? "").trim();
        if (!values.street || values.street.length > 120) {
            errors.push("Enter a street address.");
        }
    }

    if (fields.includes("city") && "city" in body) {
        values.city = String(body.city ?? "").trim();
        if (values.city.length > 80) {
            errors.push("Enter a city of up to 80 characters, or leave it blank.");
        }
    }

    if (fields.includes("zip") && "zip" in body) {
        values.zip = String(body.zip ?? "").trim();
        if (values.zip && !/^\d{5}(-\d{4})?$/.test(values.zip)) {
            errors.push("Enter a valid ZIP code, or leave it blank.");
        }
    }

    if (fields.includes("notes") && "notes" in body) {
        values.notes = String(body.notes ?? "").trim().slice(0, 500);
    }

    // Blank means no area. Whether the id names a real area is checked where the database is available.
    if (fields.includes("subdivisionId") && "subdivisionId" in body) {
        const raw = String(body.subdivisionId ?? "").trim();
        values.subdivisionId = raw === "" ? null : parseId(raw);
        if (raw !== "" && values.subdivisionId === null) {
            errors.push("Choose an area from the list.");
        }
    }

    return { values, errors };
}

export function validateAreaName(value) {
    const name = String(value ?? "").trim();
    return name && name.length <= 80 ? { name, errors: [] } : { name, errors: ["Enter an area name of up to 80 characters."] };
}

// An area's city: blank clears it, otherwise up to 100 characters.
export function validateAreaCity(value) {
    const city = String(value ?? "").trim();
    return city.length <= 100 ? { city, errors: [] } : { city, errors: ["Enter a city of up to 100 characters."] };
}

// One day ({ day }) or every chosen weekday between two dates ({ weekday, from, to }). Every date goes through
// validatePreferredDate, so a day is a real date from today to a year out. weekday 0 is Sunday.
export function validateAreaDays(body, today = todayString()) {
    if (String(body.day ?? "") !== "") {
        const error = validatePreferredDate(body.day, today);
        return error ? { days: [], errors: [error] } : { days: [String(body.day)], errors: [] };
    }

    const weekday = /^[0-6]$/.test(String(body.weekday ?? "")) ? Number(body.weekday) : null;
    const errors = [];

    if (weekday === null) {
        errors.push("Choose a weekday, or enter a single date.");
    }

    for (const field of ["from", "to"]) {
        const error = validatePreferredDate(body[field], today);
        if (error) {
            errors.push(`The ${field === "from" ? "start" : "end"} date: ${error.charAt(0).toLowerCase()}${error.slice(1)}`);
        }
    }

    if (errors.length === 0 && body.from > body.to) {
        errors.push("The end date must be on or after the start date.");
    }

    if (errors.length > 0) {
        return { days: [], errors };
    }

    const days = [];
    const last = new Date(`${body.to}T00:00:00Z`);

    for (let date = new Date(`${body.from}T00:00:00Z`); date <= last; date = new Date(date.getTime() + DAY_MS)) {
        if (date.getUTCDay() === weekday) {
            days.push(date.toISOString().slice(0, 10));
        }
    }

    return { days, errors: [] };
}

export function validateIdentity(body) {
    const name = String(body.name ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const address = String(body.address ?? "").trim();
    const errors = [];

    if (!name || name.length > 100) {
        errors.push("Enter your name.");
    }

    if (phone.replace(/\D/g, "").length < 10) {
        errors.push("Enter a phone number with at least 10 digits.");
    }

    if (!address || address.length > 160) {
        errors.push("Enter your street address.");
    }

    return { values: { name, phone, address }, errors };
}

export function validateReview(body) {
    const rating = Number(body.rating);
    const text = String(body.body ?? "").trim();
    const errors = [];

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        errors.push("Choose a rating from 1 to 5.");
    }

    if (text.length > 1000) {
        errors.push("Keep your review to 1000 characters.");
    }

    return { values: { rating, body: text }, errors };
}

export function validateContact(body) {
    const name = String(body.name ?? "").trim();
    const email = normalizeEmail(body.email);
    const phone = String(body.phone ?? "").trim();
    const message = String(body.message ?? "").trim();
    const errors = [];

    if (!name || name.length > 100) {
        errors.push("Enter your name.");
    }

    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
        errors.push("Enter a valid email address.");
    }

    if (phone.length > 30) {
        errors.push("Phone number is too long.");
    }

    if (!message || message.length > 2000) {
        errors.push("Enter a message of up to 2000 characters.");
    }

    return { values: { name, email, phone, message }, errors };
}

export const DEFAULT_REBOOK_MESSAGE = "Hi {name}, it is time to book your sprinkler service for this year. Choose a day here: {link}";

export const DEFAULT_LINK_MESSAGE = "Hi {name}, you can choose a day for your sprinkler service here: {link}";

// A link message must hold {link}, or the customer would be texted nothing to open.
export function isValidLinkMessage(template) {
    return template !== "" && template.length <= 500 && template.includes("{link}");
}

// Which area, how long the links last, whether customers who already have a working link get another, and the
// text of the message. The message must hold {link}, or the customer would be texted nothing to open.
export function validateLinkBatch(body) {
    const areaId = parseId(body.areaId);
    const days = /^\d{1,3}$/.test(String(body.days ?? "")) ? Number(body.days) : null;
    const template = String(body.template ?? "").trim();
    const errors = [];

    if (!areaId) {
        errors.push("Choose an area.");
    }

    if (days === null || days < 1 || days > 120) {
        errors.push("Choose a link lifetime from 1 to 120 days.");
    }

    if (!isValidLinkMessage(template)) {
        errors.push("Write a message of up to 500 characters that includes {link}.");
    }

    return {
        values: { areaId, days, includeActive: body.includeActive === "1", template },
        errors,
    };
}

// The form that builds a day's route. day goes through validatePreferredDate, so it is a real date from today to a
// year out. startTime is 24-hour HH:MM, and serviceMinutes is the time at each customer.
export function validateRouteBuild(body, today = todayString()) {
    const day = String(body.day ?? "");
    const startAddress = String(body.startAddress ?? "").trim();
    const startTime = String(body.startTime ?? "");
    const serviceMinutes = /^\d{1,3}$/.test(String(body.serviceMinutes ?? "")) ? Number(body.serviceMinutes) : null;
    const errors = [];
    const dayError = validatePreferredDate(day, today);

    if (dayError) {
        errors.push(dayError);
    }

    if (startAddress.length < 5 || startAddress.length > 200) {
        errors.push("Enter the address the route starts from, up to 200 characters.");
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
        errors.push("Choose a start time.");
    }

    if (serviceMinutes === null || serviceMinutes < 5 || serviceMinutes > 120) {
        errors.push("Enter 5 to 120 minutes at each stop.");
    }

    return { values: { day, startAddress, startTime, serviceMinutes }, errors };
}

// The rebooking form: the same area, lifetime and message rules as a link batch, plus the year being rebooked and
// the ticked customers. The ids are checked against the area again when the links are made.
export function validateRebooking(body) {
    // "all" means every customer, not one area. validateLinkBatch wants a real area id, so it is given a placeholder
    // for that check and the area is cleared afterward.
    const allAreas = String(body.areaId ?? "") === "all";
    const { values, errors } = validateLinkBatch(allAreas ? { ...body, areaId: "1" } : body);
    const year = /^\d{4}$/.test(String(body.year ?? "")) ? Number(body.year) : null;
    const customerIds = [...new Set([].concat(body.customerIds ?? []).map(parseId).filter(Boolean))];

    if (year === null || year < 2000 || year > 2100) {
        errors.push("Choose a year.");
    }

    if (customerIds.length === 0) {
        errors.push("Tick at least one customer.");
    }

    return { values: { ...values, areaId: allAreas ? null : values.areaId, allAreas, year, customerIds }, errors };
}

const MESSENGER_STATUSES = ["sent", "failed", "skipped"];
export const MAX_MESSENGER_RESULTS = 500;

// The body Messenger posts back: { results: [{ recipientId, status, at?, error? }] }. Anything off rejects the whole
// upload, so a half-understood list is never saved. at is turned into an ISO string here, so the database never has to
// parse a phone's own date format.
export function validateMessengerResults(body) {
    const list = body?.results;

    if (!Array.isArray(list) || list.length === 0 || list.length > MAX_MESSENGER_RESULTS) {
        return { results: [], errors: [`Send between 1 and ${MAX_MESSENGER_RESULTS} results.`] };
    }

    const results = [];

    for (const item of list) {
        const at = item?.at === undefined ? null : new Date(item.at);
        const bad = !Number.isInteger(item?.recipientId) || item.recipientId < 1
            || !MESSENGER_STATUSES.includes(item.status)
            || (at !== null && (typeof item.at !== "string" || Number.isNaN(at.getTime())))
            || (item.error !== undefined && (typeof item.error !== "string" || item.error.length > 200));

        if (bad) {
            return {
                results: [],
                errors: ["Each result needs a recipientId, a status of sent, failed or skipped, and an optional at date and error."],
            };
        }

        results.push({
            recipientId: item.recipientId,
            status: item.status,
            at: at?.toISOString() ?? null,
            error: item.error ?? null,
        });
    }

    return { results, errors: [] };
}
