import type { ListItemCache } from 'obsidian';

import { textToAppend } from '../../shared/markdown';
import { taskMarker } from '../../shared/taskline';
import { underHeading } from '../dayheading';
import { placeAfter, sectionInsertAfter, type SectionCache } from '../headingmove';
import { listItemsFrom, outdent, withoutLines } from '../listblocks';
import { removeTag } from '../taglines';
import { findTaskLine, type TaskItem } from '../taskitems';
import { headingsOf } from './cards';
import { findLater, inLater } from './later';

/**
 * Moving and deleting tasks with the task manager, as text: taking them out
 * of a note with their subtrees, and putting them in at the end of a note or
 * of a heading's section, under today's heading in overview (`c`) or in
 * today's Later (`b`). movetasks.ts and deletetasks.ts read and write the
 * notes.
 */

/** Why a task found in its note stays where it is: finished, for klaar (`c`), or in Later already (`b`). */
export type Stay = 'finished' | 'later';

/** A task that was found but stays, and why. */
export interface Stayed {
    task: TaskItem;
    why: Stay;
}

/** The blocks to take out of one note. */
export interface Taken {
    /** The lines that go: the tasks with their subtrees. */
    lines: Set<number>;
    /** Those lines, in note order, each block's root outdented to the top level. */
    text: string[];
    /** Tasks not found in the text: changed or gone since they were read. */
    missing: TaskItem[];
    /** Tasks in a callout or block quote, which aren't taken out of it. */
    quoted: TaskItem[];
    /** Tasks that stay by the rule of the move's target, unless they go along with a parent. */
    stayed: Stayed[];
}

/**
 * The blocks of `tasks` in `text`, whose cache is `cache`: each task with its
 * subtasks, plain sub-bullets and their continuation lines. A task under
 * another one that moves goes along with it, once. A subtask that moves
 * without its parent is outdented to the top level, as "Move line(s) to …"
 * does. `stays` tells, from a task's line, whether it stays where it is
 * (see `staysFor`).
 */
export function takeTasks(
    text: string,
    cache: SectionCache,
    tasks: readonly TaskItem[],
    stays?: (line: number) => Stay | undefined,
): Taken {
    const lines = text.split('\n');
    const missing: TaskItem[] = [];
    const quoted: TaskItem[] = [];
    const starts = new Map<number, TaskItem>();
    const staying = new Map<number, Stayed>();
    for (const task of tasks) {
        const index = findTaskLine(lines, task);
        const why = index === undefined ? undefined : stays?.(index);
        if (index === undefined) missing.push(task);
        else if (/^\s*>/.test(lines[index]!)) quoted.push(task);
        else if (why) staying.set(index, { task, why });
        else starts.set(index, task);
    }

    const { lines: moved, roots } = listItemsFrom(cache.listItems ?? [], new Set(starts.keys()));
    // A line the cache has no list item for: the cache is of other text.
    for (const [index, task] of starts) {
        if (!moved.has(index)) missing.push(task);
    }

    const indexes = [...moved].sort((a, b) => a - b);
    const taken = outdent(
        indexes.map((i) => lines[i]!),
        new Set(indexes.flatMap((line, i) => (roots.has(line) ? [i] : []))),
    );
    // One that goes along with a parent that moves doesn't stay.
    const stayed = [...staying].flatMap(([index, stay]) => (moved.has(index) ? [] : [stay]));
    return { lines: moved, text: taken, missing, quoted, stayed };
}

/** A task's checkbox that counts as finished for klaar: `[x]`, not `[-]`. */
const isFinished = (item: ListItemCache) => item.task === 'x' || item.task === 'X';

/**
 * Whether the task on `line` and every checkbox in its subtree are finished,
 * as "Move finished tasks to klaar" takes them.
 */
function finishedFrom(items: readonly ListItemCache[], line: number): boolean {
    const { lines } = listItemsFrom([...items], new Set([line]));
    return items.every(
        (item) => !lines.has(item.position.start.line) || item.task === undefined || isFinished(item),
    );
}

/**
 * Which tasks a move to `target` leaves where they are, from their line in a
 * source note whose cache is `cache`; `own` when that note is the target's.
 * `c` leaves finished hierarchies for klaar, `b` leaves tasks in Later.
 * Undefined when every task goes.
 */
export function staysFor(
    target: MoveTarget,
    cache: SectionCache,
    own: boolean,
): ((line: number) => Stay | undefined) | undefined {
    if (target.kind === 'dayHeading') {
        const items = cache.listItems ?? [];
        return (line) => (finishedFrom(items, line) ? 'finished' : undefined);
    }
    if (target.kind === 'later' && own) {
        const later = findLater(headingsOf(cache));
        return (line) => (inLater(later, line) ? 'later' : undefined);
    }
    return undefined;
}

/**
 * Where tasks go: the end of a note, or the end of a heading's section in it;
 * for `c`, the end of overview under `heading` (`## Uit vandaag [[…]]`) with
 * the tag `untag` taken off every line; for `b`, today's Later, added when it
 * isn't there.
 */
export type MoveTarget =
    | { kind: 'note' }
    | { kind: 'heading'; level: number; text: string; line: number }
    | { kind: 'dayHeading'; heading: string; untag: string }
    | { kind: 'later' };

/**
 * The line of `target`'s heading in a note whose cache is `cache`: the heading
 * of that level and text, the one nearest the line it was seen on when it
 * occurs more than once. Undefined when it isn't there anymore.
 */
export function findHeading(
    cache: SectionCache,
    target: Extract<MoveTarget, { kind: 'heading' }>,
): number | undefined {
    let best: number | undefined;
    for (const heading of cache.headings ?? []) {
        if (heading.level !== target.level || heading.heading !== target.text) continue;
        const line = heading.position.start.line;
        if (best === undefined || Math.abs(line - target.line) < Math.abs(best - target.line)) {
            best = line;
        }
    }
    return best;
}

/**
 * `text` with `blocks` put in at `target`, and the lines in `remove` taken
 * out, for a note that is a source of the move too. Undefined when the
 * target heading isn't there.
 *
 * A note's end is after all its text. A heading's section ends at the next
 * heading of any level, and the blocks go right below its last line with
 * text, so blank lines before the next heading stay where they are; below
 * the heading, after a blank line, when the section is empty. That is the
 * rule of "Move line(s) to heading". A heading that ends the note gets a
 * blank line below it too.
 *
 * A day heading goes at the end of the note after a blank line, unless the
 * note's last `##` heading is that one already (`underHeading`). Later is
 * filled like a heading's section, so tasks go above its first subheading;
 * a note without Later gets one at its end, at the note's highest heading
 * level (`##` when it has none).
 */
export function insertTasks(
    text: string,
    cache: SectionCache,
    target: MoveTarget,
    blocks: readonly string[],
    remove: ReadonlySet<number> = new Set(),
): string | undefined {
    const lines = text.split('\n');
    const kept = () => withoutLines(lines, new Set(remove)).join('\n');
    if (target.kind === 'note') {
        const rest = kept();
        return rest + textToAppend(rest, blocks.join('\n'));
    }
    if (target.kind === 'dayHeading') {
        const rest = kept();
        const untagged = target.untag.length === 0 ? blocks : blocks.map((line) => removeTag(line, target.untag));
        return rest + underHeading(rest, target.heading, untagged.join('\n'));
    }
    if (target.kind === 'later') {
        const later = findLater(headingsOf(cache));
        if (later) return placeAfter(lines, sectionInsertAfter(lines, cache, later.line, remove), blocks, remove).join('\n');
        const rest = kept();
        const levels = (cache.headings ?? []).map((heading) => heading.level);
        const level = levels.length > 0 ? Math.min(...levels) : 2;
        return rest + underHeading(rest, `${'#'.repeat(level)} Later`, blocks.join('\n'));
    }
    const heading = findHeading(cache, target);
    if (heading === undefined) return undefined;
    const after = sectionInsertAfter(lines, cache, heading, remove);
    return placeAfter(lines, after, blocks, remove).join('\n');
}

/** What deleting tasks from one note does. */
export interface Deleted {
    /** The note's text without them. */
    text: string;
    taken: Taken;
    /** How many tasks were found and deleted, not counting those that went along. */
    found: number;
    /** How many subtasks went along with them. */
    subtasks: number;
}

/**
 * `text` without `tasks` and their subtrees: what a move would take out of
 * it, with the blank lines tidied as after a move.
 */
export function deleteTasks(text: string, cache: SectionCache, tasks: readonly TaskItem[]): Deleted {
    const taken = takeTasks(text, cache, tasks);
    const lines = text.split('\n');
    const found = tasks.length - taken.missing.length - taken.quoted.length;
    const taskLines = [...taken.lines].filter((i) => taskMarker(lines[i]!) !== undefined).length;
    return {
        text: withoutLines(lines, taken.lines).join('\n'),
        taken,
        found,
        subtasks: taskLines - found,
    };
}
