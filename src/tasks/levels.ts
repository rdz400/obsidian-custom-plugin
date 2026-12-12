import type { FilterChip } from '../shared/ui/filterbar';
import { addTag, hasOwnTag, removeTag } from './taglines';

/**
 * Levels: how soon a task should be done, one tag each (docs/domain/task.md).
 * `#p0` very soon and not optional, `#p1` today or tomorrow, `#p2` the coming
 * period. Vague on purpose: a level is the urgency as of the last review, not
 * a deadline. A task has at most one; without one, no urgency is stated.
 *
 * The tags are fixed, not a setting. `letter` is the key that toggles the
 * level's chip: q, w, e in the task manager, with Alt in "Search tasks" and
 * "New task"; the row above a, s, d, f of the GTD notes.
 */
export const LEVELS = [
    { tag: 'p0', letter: 'q' },
    { tag: 'p1', letter: 'w' },
    { tag: 'p2', letter: 'e' },
] as const;

/** One of the level tags, without `#`. */
export type Level = (typeof LEVELS)[number]['tag'];

/** The chips of the level row, in level order; each filters on its tag. */
export const LEVEL_CHIPS: readonly FilterChip[] = LEVELS.map((level) => ({ value: level.tag, type: 'level' }));

/** Whether `tag` (lower case, without `#`) is a level. */
export function isLevel(tag: string): tag is Level {
    return LEVELS.some((level) => level.tag === tag);
}

/**
 * The level of a task with `tags`, its own first and then those it inherits,
 * nearest first (see `listLines`): the first level among them. So a subtask's
 * own level wins over its parent's.
 */
export function levelOf(tags: readonly string[]): Level | undefined {
    return tags.find(isLevel);
}

/** `line` with `level` as its only level tag, or with none when `level` is undefined. */
export function setLevel(line: string, level: Level | undefined): string {
    let next = line;
    for (const { tag } of LEVELS) if (tag !== level) next = removeTag(next, tag);
    return level === undefined ? next : addTag(next, level);
}

/** `line` without `level` when it has it on its own line, else with `level` in place of any other. */
export function toggleLevel(line: string, level: Level): string {
    return hasOwnTag(line, level) ? removeTag(line, level) : setLevel(line, level);
}

/**
 * `tags` with only the first level in it, for a task that is written: a level
 * picked in a chip row comes first, so it wins over one typed.
 */
export function withOneLevel(tags: readonly string[]): string[] {
    const first = levelOf(tags);
    return tags.filter((tag, i) => !isLevel(tag) || (tag === first && tags.indexOf(tag) === i));
}

/** `values` from a link's `tags`, split into the levels and the other tags. */
export function splitLevels(values: readonly string[]): { levels: Level[]; tags: string[] } {
    return {
        levels: values.filter(isLevel),
        tags: values.filter((value) => !isLevel(value)),
    };
}
