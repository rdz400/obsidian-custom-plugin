import type { FilterChip } from '../shared/ui/filterbar';
import type { TaskItem } from './taskitems';

/**
 * Which tasks a query and the chips let through, and how many each chip
 * stands for: one definition for "Search tasks" and the task manager.
 */

/** What a task list is filtered on. */
export interface TaskFilter {
    /** The query, already normalised (see `normaliseQuery`). */
    query: string;
    /** The active tag chips; a task needs every one. */
    tags: ReadonlySet<string>;
    /** The active GTD note chips; a task may be in any one. */
    notes: ReadonlySet<string>;
}

/** The parts of a task the filter reads. */
type Filtered = Pick<TaskItem, 'text' | 'tags' | 'links' | 'gtd'>;

/** The comparable form of a query: lowercased, with a leading "#" dropped. */
export function normaliseQuery(query: string): string {
    return query.toLowerCase().replace(/^#/, '');
}

/** True when the task carries every tag in `wanted` (nested tags count). */
export function matchesTags(task: Filtered, wanted: Iterable<string>): boolean {
    return [...wanted].every((want) =>
        task.tags.some((tag) => tag === want || tag.startsWith(`${want}/`)),
    );
}

/**
 * True when the task is in one of the GTD notes in `wanted` (or `wanted` is
 * empty, in which case every task matches).
 *
 * A task is in one note only, so unlike the tags this is an OR across the
 * active chips: "today" and "inbox" together show the tasks of both.
 */
export function matchesNote(task: Filtered, wanted: ReadonlySet<string>): boolean {
    return wanted.size === 0 || (task.gtd !== undefined && wanted.has(task.gtd));
}

/**
 * True when the normalised query `q` appears in the task's text, tags or links.
 *
 * The tags and links count too: tags are stripped out of the text, and a link
 * inherited from an ancestor never appears in it, so both would otherwise be
 * unsearchable.
 */
export function matchesQuery(task: Filtered, q: string): boolean {
    return (
        task.text.toLowerCase().includes(q) ||
        task.tags.some((tag) => tag.includes(q)) ||
        task.links.some((link) => link.toLowerCase().includes(q))
    );
}

/** True when the task passes the query and both rows of chips. */
export function matchesFilter(task: Filtered, filter: TaskFilter): boolean {
    return (
        matchesTags(task, filter.tags) &&
        matchesNote(task, filter.notes) &&
        matchesQuery(task, filter.query)
    );
}

/**
 * How many tasks each tag chip stands for, given the query and the other chips.
 *
 * The number answers "what happens if I press this?", so a chip is counted
 * against the filters *other* than itself: an inactive chip shows what
 * turning it on would leave, and an active one shows how many tasks it is
 * currently letting through — which for the only active chip is simply the
 * result count. Counting against all active filters instead would make every
 * inactive chip read as its own intersection with the selection, but an active
 * chip would then always equal the result count, which tells the reader
 * nothing.
 *
 * The note row ANDs with this one, so its active chips narrow every count.
 */
export function tagCounts(
    tasks: readonly Filtered[],
    filter: TaskFilter,
    chips: readonly FilterChip[],
): Map<string, number> {
    const counts = new Map<string, number>();
    for (const { value: tag } of chips) {
        const others = [...filter.tags].filter((active) => active !== tag);
        const total = tasks.filter(
            (task) =>
                matchesTags(task, [...others, tag]) &&
                matchesNote(task, filter.notes) &&
                matchesQuery(task, filter.query),
        ).length;
        counts.set(tag, total);
    }
    return counts;
}

/**
 * How many tasks each GTD note chip stands for, given the query and the tags.
 *
 * Note chips are OR'd together (see `matchesNote`), so turning one on only
 * ever adds its own tasks to the result, whichever other note chips are
 * active: the count is how many tasks in that note match the query and the
 * active tags.
 */
export function noteCounts(
    tasks: readonly Filtered[],
    filter: TaskFilter,
    chips: readonly FilterChip[],
): Map<string, number> {
    const counts = new Map<string, number>();
    for (const { value: note } of chips) {
        const total = tasks.filter(
            (task) =>
                task.gtd === note &&
                matchesTags(task, filter.tags) &&
                matchesQuery(task, filter.query),
        ).length;
        counts.set(note, total);
    }
    return counts;
}
