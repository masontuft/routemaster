import { parseId } from "./validation.js";

// Only a year and an area choice travel between existing pages, never an arbitrary return URL.
export function rebookingContext(values = {}) {
    const text = String(values.rebookingYear ?? "");
    const year = /^\d{4}$/.test(text) ? Number(text) : null;
    const choice = values.rebookingArea === "all" ? "all" : parseId(values.rebookingArea);

    if (year === null || year < 2000 || year > 2100 || !choice) {
        return null;
    }

    const query = `?rebookingYear=${year}&rebookingArea=${choice}`;
    return {
        year, choice, query,
        returnUrl: `/staff/rebooking?areaId=${choice}&year=${year}`,
        areasUrl: `${choice === "all" ? "/staff/areas" : `/staff/areas/${choice}`}${query}`,
    };
}
