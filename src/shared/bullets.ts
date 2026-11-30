import type { ListItemCache } from 'obsidian';

/** Lines `line` to `endLine` of a note, both included. */
export interface LineRange {
    line: number;
    endLine: number;
}

/**
 * The last line of the item at `index` and everything nested under it. Its
 * descendants follow it directly, so the run ends at the first item that does
 * not descend from it.
 *
 * `listItems` is the metadata cache's list, in document order. A sub-bullet's
 * `parent` is the line its parent item starts on; a top-level bullet's is
 * negative.
 */
export function subtreeEnd(listItems: readonly ListItemCache[], index: number): number {
    const root = listItems[index]!;
    const parentOf = new Map(listItems.map((item) => [item.position.start.line, item.parent]));
    let end = root.position.end.line;

    for (const item of listItems.slice(index + 1)) {
        if (!descendsFrom(item.parent, root.position.start.line, parentOf)) break;
        end = Math.max(end, item.position.end.line);
    }
    return end;
}

/** True when the item whose parent starts on `parent` lies under the item on `rootLine`. */
export function descendsFrom(
    parent: number,
    rootLine: number,
    parentOf: ReadonlyMap<number, number>,
): boolean {
    // Each step goes up a line or more, so this ends at a top-level item.
    while (parent >= 0) {
        if (parent === rootLine) return true;
        parent = parentOf.get(parent) ?? -1;
    }
    return false;
}

/**
 * The markdown of `range` in the note `lines`, moved left by the indentation
 * of its first line, so a sub-bullet renders as a list of its own rather than
 * as an indented code block.
 */
export function bulletMarkdown(lines: readonly string[], range: LineRange): string {
    return outdent(lines.slice(range.line, range.endLine + 1));
}

/** `lines` moved left by the indentation of the first, joined into markdown. */
export function outdent(lines: readonly string[]): string {
    const indent = /^\s*/.exec(lines[0] ?? '')?.[0] ?? '';
    return lines
        .map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()))
        .join('\n');
}

/** True when every word of `query` is in `text`; case is ignored. */
export function matchesQuery(text: string, query: string): boolean {
    const haystack = text.toLowerCase();
    return query
        .toLowerCase()
        .split(/\s+/)
        .every((word) => haystack.includes(word));
}
