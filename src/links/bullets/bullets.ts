import type { ListItemCache } from 'obsidian';

import { dateKey } from '../../shared/date';
import type { FilterChip } from '../../shared/ui/filterbar';

/**
 * A bullet that links to the target note, with its sub-bullets: lines `line`
 * to `endLine` of the note, both included.
 */
export interface BulletRange {
    line: number;
    endLine: number;
    /** True when the bullet itself is a task (`- [ ]`, `- [x]`, …). */
    task: boolean;
}

/**
 * The bullets in which a link on one of `linkLines` sits, each with all of its
 * sub-bullets, in the order of the note.
 *
 * A link on a line that is part of no list item — a paragraph, a heading — is
 * not a bullet and is skipped. A bullet lying inside another one that was found
 * is left to that one, so a bullet and its sub-bullet that both link here show
 * once, as the outer one.
 *
 * `listItems` is the metadata cache's list, in document order. A sub-bullet's
 * `parent` is the line its parent item starts on; a top-level bullet's is
 * negative.
 */
export function linkedBullets(
    listItems: readonly ListItemCache[],
    linkLines: readonly number[],
): BulletRange[] {
    const holders = new Set<number>();
    for (const line of linkLines) {
        const index = listItems.findIndex(
            (item) => item.position.start.line <= line && line <= item.position.end.line,
        );
        if (index >= 0) holders.add(index);
    }

    const ranges = [...holders]
        .sort((a, b) => a - b)
        .map((index) => ({
            line: listItems[index]!.position.start.line,
            endLine: subtreeEnd(listItems, index),
            task: listItems[index]!.task !== undefined,
        }));

    // Sorted by start, so a range inside another follows the one it is in.
    const outer: BulletRange[] = [];
    for (const range of ranges) {
        const last = outer[outer.length - 1];
        if (last && range.line <= last.endLine) continue;
        outer.push(range);
    }
    return outer;
}

/**
 * The last line of the item at `index` and everything nested under it. Its
 * descendants follow it directly, so the run ends at the first item that does
 * not descend from it.
 */
function subtreeEnd(listItems: readonly ListItemCache[], index: number): number {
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
function descendsFrom(parent: number, rootLine: number, parentOf: ReadonlyMap<number, number>): boolean {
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
export function bulletMarkdown(lines: readonly string[], range: BulletRange): string {
    const slice = lines.slice(range.line, range.endLine + 1);
    const indent = /^\s*/.exec(slice[0] ?? '')?.[0] ?? '';
    return slice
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

/** Chip value of the chip that hides task bullets. */
export const NO_TASKS = 'no-tasks';

/** How many days back each period chip reaches, by its value. */
const PERIOD_DAYS: Record<string, number> = { week: 7, maand: 31, jaar: 365 };

/** The period chips, then the chip that hides tasks: Alt+1…4. */
export const PERIOD_AND_TASK_CHIPS: readonly FilterChip[] = [
    ...Object.keys(PERIOD_DAYS).map((value) => ({ value, type: 'time', label: value })),
    { value: NO_TASKS, type: 'tasks', label: 'geen taken' },
];

/**
 * True when a note dated `datum` (`YYYYMMDD`) falls within one of the `wanted`
 * periods back from `today`, or no period is wanted. Several periods mean any
 * of them, so the longest one counts. A note without a date is in no period.
 */
export function matchesPeriod(
    datum: number | undefined,
    wanted: ReadonlySet<string>,
    today: Date,
): boolean {
    const days = [...wanted].flatMap((value) => PERIOD_DAYS[value] ?? []);
    if (days.length === 0) return true;
    if (datum === undefined) return false;

    const start = new Date(today);
    start.setDate(start.getDate() - Math.max(...days));
    return datum >= dateKey(start);
}

/** What `compareBullets` orders on. */
export interface SortableBullet {
    /** The note's `datum` as `YYYYMMDD`; undefined when it has none. */
    datum: number | undefined;
    path: string;
    line: number;
}

/**
 * Newest note first by its `datum`, notes without one last, by path; the
 * bullets of one note in the order they are written.
 */
export function compareBullets(a: SortableBullet, b: SortableBullet): number {
    return (
        (b.datum ?? 0) - (a.datum ?? 0) ||
        a.path.localeCompare(b.path) ||
        a.line - b.line
    );
}
