// Shows the "Select your preferred date" field only while "None of these work for me" is chosen. The page works
// without this file: the field is visible until it runs, and the server ignores it unless that choice was posted.
//
// A hidden field is also disabled, so a date typed earlier is not posted, and is kept for when the choice returns.

// select is { value }, group is { hidden }, field is { disabled, required }. These take plain objects so they can
// be tested without a browser.
export function showOtherDate(select, group, field) {
    const show = select.value === "other";
    group.hidden = !show;
    field.disabled = !show;
    field.required = show;
}

export function wire(select, group, field) {
    const refresh = () => {
        showOtherDate(select, group, field);
    };

    select.addEventListener("change", refresh);
    refresh();
}

const select = globalThis.document?.getElementById("preferredDate");
const group = globalThis.document?.querySelector("[data-other-date]");
const field = globalThis.document?.getElementById("otherDate");

if (select && group && field) {
    wire(select, group, field);
}
