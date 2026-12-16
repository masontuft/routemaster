// The note on a request that the import held for review. The writer and the reader live together, because the reader
// depends on the exact labels the writer uses.

const REASONS = {
    blocked: "details missing or unclear",
    flagged: "the street already belongs to another customer",
};

// What staff see on the request: where the row came from, why it is here, and the sheet values a lead has no
// column for. A lead holds name, phone and street only, so the city, zip and the sheet's own notes ride here.
export function reviewNote(entry, batchId) {
    const parts = [
        `Imported from spreadsheet (batch ${batchId}), row ${entry.rowNumber}: ${REASONS[entry.reason]}.`,
        ...entry.issues,
    ];
    if (entry.date === null) {
        parts.push("No usable date in the sheet, so today's date is used.");
    }
    for (const [label, value] of [["City", entry.city], ["ZIP", entry.zip], ["Sheet notes", entry.notes]]) {
        if (value !== null) {
            parts.push(`${label}: ${value}`);
        }
    }
    return parts.join(" ");
}

// Reads the city and ZIP back out, to fill the match form. City ends where "ZIP: " begins, or at the end of what is
// read, so a city of several words survives. A note typed some other way gives empty text, which just
// leaves the form blank. Only the imported part is read: the labels come after the reason and issue sentences.
export function cityAndZipFromNote(notes) {
    // The sheet's own notes come last and are free text, so nothing after them is read.
    const text = String(notes ?? "").split(" Sheet notes: ")[0];
    const city = /(?:^|\s)City: (.+?)(?= ZIP: |$)/.exec(text);
    const zip = /(?:^|\s)ZIP: (\S+)/.exec(text);
    return { city: city ? city[1] : "", zip: zip ? zip[1] : "" };
}
