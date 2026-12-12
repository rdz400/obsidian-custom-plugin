import { tagsOnLine } from '../../shared/markdown';
import { isLevel, setLevel } from '../levels';
import { addTag, hasOwnTag, normaliseTag, removeTag } from '../taglines';

/**
 * Tagging tasks in the task manager, as text: which tags to offer, whether
 * the targets have one, how a tag's checkbox cycles, and what the changes do
 * to their lines. Only a task's own line counts; a tag it inherits can't be
 * taken off it there.
 */

/** Whether every target has a tag on its own line, some do, or none. */
export type TagState = 'all' | 'some' | 'none';

/** The state of `tag` on `lines`, the targets' lines. */
export function tagState(lines: readonly string[], tag: string): TagState {
    const having = lines.filter((line) => hasOwnTag(line, tag)).length;
    if (having > 0 && having === lines.length) return 'all';
    return having > 0 ? 'some' : 'none';
}

/** What the tag modal asks for: each changed tag, added or removed, in its order. */
export type TagChanges = ReadonlyMap<string, 'add' | 'remove'>;

/**
 * A tag's checkbox after a toggle, given the state it started in: ticked and
 * empty flip, and a tag that started mixed cycles mixed → ticked → empty →
 * mixed, as Gmail's label menu does. Back at mixed means leave it alone.
 */
export function nextTagState(start: TagState, now: TagState): TagState {
    if (start === 'some') return now === 'some' ? 'all' : now === 'all' ? 'none' : 'some';
    return now === 'all' ? 'none' : 'all';
}

/**
 * The changes the checkboxes stand for: a tag ticked where it didn't start
 * ticked is added, one emptied is removed. `states` gives each tag's start
 * and current state, in the modal's order.
 */
export function tagChanges(states: Iterable<[string, { start: TagState; now: TagState }]>): Map<string, 'add' | 'remove'> {
    const changes = new Map<string, 'add' | 'remove'>();
    for (const [tag, { start, now }] of states) {
        if (now === start || now === 'some') continue;
        changes.set(tag, now === 'all' ? 'add' : 'remove');
    }
    return changes;
}

/**
 * `line` with `changes` applied: the tags to remove first, then those to add,
 * in order. A level added takes the place of any other level on the line, so
 * a task keeps one.
 */
export function applyTagChanges(line: string, changes: TagChanges): string {
    let next = line;
    for (const [tag, change] of changes) if (change === 'remove') next = removeTag(next, tag);
    for (const [tag, change] of changes) {
        if (change !== 'add') continue;
        next = isLevel(tag) ? setLevel(next, tag) : addTag(next, tag);
    }
    return next;
}

/**
 * The tags to offer, without repeats: those in `lists` in their order (the
 * levels, the filter tags, the tags to insert), then every other tag on
 * one of `lines`, the most used first.
 */
export function tagCandidates(
    lists: readonly (readonly string[])[],
    lines: readonly string[],
): string[] {
    const tags: string[] = [];
    const add = (tag: string) => {
        if (tag.length > 0 && !tags.includes(tag)) tags.push(tag);
    };
    for (const list of lists) for (const tag of list) add(normaliseTag(tag));

    const uses = new Map<string, number>();
    for (const line of lines) {
        for (const tag of new Set(tagsOnLine(line))) uses.set(tag, (uses.get(tag) ?? 0) + 1);
    }
    [...uses]
        .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
        .forEach(([tag]) => add(tag));
    return tags;
}

/**
 * The tag typed in `query`, normalised, when it is a valid tag: letters,
 * digits, `_`, `-` and `/`, not only digits. Undefined otherwise.
 */
export function typedTag(query: string): string | undefined {
    const tag = normaliseTag(query);
    return /^[\w/-]+$/.test(tag) && !/^\d+$/.test(tag) ? tag : undefined;
}
