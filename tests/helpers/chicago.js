const LOWER = new Set([
    "a", "an", "the", "and", "but", "for", "nor", "or", "so", "yet",
    "of", "to", "in", "on", "at", "by", "with", "without", "from", "into", "as", "up", "off", "over", "per",
]);

// Modified Chicago case: first and last word capitalized, minor words lowercase, everything else capitalized.
// Colons and semicolons count as a period, so the word after one is capitalized like any other.
export function chicagoProblems(text) {
    const words = text.split(/\s+/).filter(Boolean);
    const problems = [];

    words.forEach((word, index) => {
        const parts = word.split("-");
        const edge = index === 0 || index === words.length - 1 || /[:;]$/.test(words[index - 1] ?? "");

        parts.forEach((part) => {
            const bare = part.replace(/[^A-Za-z0-9]/g, "");

            if (!bare || /^\d/.test(bare)) {
                return;
            }

            const minor = LOWER.has(bare.toLowerCase()) && !edge && parts.length === 1;
            const capitalized = bare[0] === bare[0].toUpperCase();

            if (minor === capitalized) {
                problems.push(`"${bare}" in "${text}"`);
            }
        });
    });

    return problems;
}
