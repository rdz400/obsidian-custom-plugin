import { placeAfter, sectionInsertAfter, type SectionCache } from '../headingmove';
import { listItemsFrom, outdent, withoutLines } from '../listblocks';
import { taskMarker } from '../../shared/taskline';
import { findTaskLine, type TaskItem } from '../taskitems';

/**
 * Moving and deleting tasks with the task manager, as text: taking them out
 * of a note with their subtrees, and putting them in at the end of a note or
 * of a heading's section. movetasks.ts and deletetasks.ts read and write the
 * notes.
 */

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
}

/**
 * The blocks of `tasks` in `text`, whose cache is `cache`: each task with its
 * subtasks, plain sub-bullets and their continuation lines. A task under
 * another one that moves goes along with it, once. A subtask that moves
 * without its parent is outdented to the top level, as "Move line(s) to …"
 * does.
 */
export function takeTasks(text: string, cache: SectionCache, tasks: readonly TaskItem[]): Taken {
    const lines = text.split('\n');
    const missing: TaskItem[] = [];
    const quoted: TaskItem[] = [];
    const starts = new Map<number, TaskItem>();
    for (const task of tasks) {
        const index = findTaskLine(lines, task);
        if (index === undefined) missing.push(task);
        else if (/^\s*>/.test(lines[index]!)) quoted.push(task);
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
    return { lines: moved, text: taken, missing, quoted };
}

/** Where tasks go: the end of a note, or the end of a heading's section in it. */
export type MoveTarget =
    | { kind: 'note' }
    | { kind: 'heading'; level: number; text: string; line: number };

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

/** What to add to `content` to end it with `text` on lines of its own, as `textToAppend`. */
function appended(content: string, text: string): string {
    const separator = content.length > 0 && !content.endsWith('\n') ? '\n' : '';
    return separator + text + '\n';
}

/**
 * `text` with `blocks` put in at `target`, and the lines in `remove` taken
 * out, for a note that is a source of the move too. Undefined when the
 * target heading isn't there.
 *
 * A note's end is after all its text. A heading's section ends at the next
 * heading of any level, and the blocks go right below its last line with
 * text, so blank lines before the next heading stay where they are; right
 * below the heading when the section is empty. That is the rule of "Move
 * line(s) to heading".
 */
export function insertTasks(
    text: string,
    cache: SectionCache,
    target: MoveTarget,
    blocks: readonly string[],
    remove: ReadonlySet<number> = new Set(),
): string | undefined {
    const lines = text.split('\n');
    if (target.kind === 'note') {
        const kept = withoutLines(lines, new Set(remove)).join('\n');
        return kept + appended(kept, blocks.join('\n'));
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
