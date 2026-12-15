// The page numbers a pager shows. With few pages, every number. With many, the first and last page and the pages
// around the current one, with "…" standing in for each longer run that is left out. A gap of exactly one page shows
// that page instead, because "…" would take as much room as the number.
export const ALL_PAGES_UP_TO = 10;
const NEIGHBOURS = 2;

export function pageList(page, totalPages) {
    if (totalPages <= ALL_PAGES_UP_TO) {
        return Array.from({ length: totalPages }, (_, index) => {
            return index + 1;
        });
    }

    const wanted = new Set([1, totalPages]);

    for (let number = page - NEIGHBOURS; number <= page + NEIGHBOURS; number++) {
        if (number >= 1 && number <= totalPages) {
            wanted.add(number);
        }
    }

    const sorted = [...wanted].sort((a, b) => {
        return a - b;
    });
    const items = [];

    sorted.forEach((number, index) => {
        const gap = index === 0 ? 1 : number - sorted[index - 1];

        if (gap === 2) {
            items.push(number - 1);
        } else if (gap > 2) {
            items.push("…");
        }

        items.push(number);
    });

    return items;
}
