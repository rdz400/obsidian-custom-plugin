/**
 * Format `date` with the subset of moment tokens used by daily-note formats.
 * Longest tokens first so `YYYY` wins over `YY`, `MM` over `M`, etc.
 */
export function formatDate(date: Date, format: string): string {
    const tokens: Record<string, string> = {
        YYYY: String(date.getFullYear()),
        YY: String(date.getFullYear()).slice(2),
        MM: pad2(date.getMonth() + 1),
        M: String(date.getMonth() + 1),
        DD: pad2(date.getDate()),
        D: String(date.getDate()),
        HH: pad2(date.getHours()),
        mm: pad2(date.getMinutes()),
        ss: pad2(date.getSeconds()),
    };
    // `[...]` escapes literal text in moment formats; leave its contents alone.
    return format.replace(
        /\[([^\]]*)\]|YYYY|YY|MM|M|DD|D|HH|mm|ss/g,
        (match: string, literal?: string) =>
            literal !== undefined ? literal : tokens[match] ?? match,
    );
}

/** Zero-pad a number to two digits. */
function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

/**
 * A `datum` frontmatter value as a `YYYYMMDD` number, or undefined when it is
 * not a date.
 *
 * Both spellings found in the vault are accepted: `2024-02-03` and the bare
 * `20251230`, which YAML may hand over as a number. Anything else — an unfilled
 * `{{date}}` placeholder from a template, a stray word — yields undefined.
 */
export function parseDatum(value: unknown): number | undefined {
    const text = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
    const match = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(text);
    if (!match) return undefined;

    const [, year, month, day] = match;
    // Guards against a valid-looking string that is not a valid date, such as
    // month 00 or 13, which the pattern alone would let through.
    if (Number(month) < 1 || Number(month) > 12) return undefined;
    if (Number(day) < 1 || Number(day) > 31) return undefined;

    return Number(`${year}${month}${day}`);
}

/** A `YYYYMMDD` number as `DD-MM-YYYY`, the way dates read in this vault. */
export function formatDatum(sortKey: number): string {
    const text = String(sortKey);
    return `${text.slice(6, 8)}-${text.slice(4, 6)}-${text.slice(0, 4)}`;
}

/** `date` as a `YYYYMMDD` number, comparable with what `parseDatum` gives. */
export function dateKey(date: Date): number {
    return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}
