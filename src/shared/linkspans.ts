import { LINK_RE } from './markdown';

/**
 * The wikilinks on a list line, where they stand, and taking some of them
 * out without touching the list marker and checkbox. The tasks feature uses
 * this to set a task's project, the project manager to leave a project's
 * link out of the tasks it shows.
 */

/** A wikilink on a line: where it stands, and its target without heading, block or display text. */
export interface LinkSpan {
    from: number;
    to: number;
    target: string;
}

/** A list line's marker, its checkbox and the one space after it: never changed here. */
const PREFIX_RE = /^\s*[-*+]\s+(?:\[[^\]]\]\s?)?/;

/** Where the text after the list marker and checkbox starts. */
export function bodyStart(line: string): number {
    return PREFIX_RE.exec(line)?.[0].length ?? 0;
}

/** The wikilinks on `line`, in order. An embed (`![[…]]`) isn't a link here. */
export function linkSpans(line: string): LinkSpan[] {
    return Array.from(line.matchAll(LINK_RE))
        .filter((match) => line.charAt(match.index - 1) !== '!')
        .map((match) => ({
            from: match.index,
            to: match.index + match[0].length,
            target: (match[1] ?? '').trim(),
        }));
}

/**
 * `line` without the links whose target `drop` holds, wherever they stand.
 * Each goes with the space before it, or when there is none, the space after
 * it, so no double space is left. The list marker, the checkbox and the
 * space after it are never taken.
 */
export function removeLinks(line: string, drop: (target: string) => boolean): string {
    const start = bodyStart(line);
    let result = line;
    // From the end, so the earlier offsets stay right.
    const spans = linkSpans(line).filter((span) => span.from >= start && drop(span.target));
    for (const { from, to } of spans.reverse()) {
        const spaceBefore = from > start && /\s/.test(result.charAt(from - 1));
        const cut = spaceBefore ? from - 1 : from;
        const end = !spaceBefore && /\s/.test(result.charAt(to)) ? to + 1 : to;
        result = result.slice(0, cut) + result.slice(end);
    }
    return result;
}
