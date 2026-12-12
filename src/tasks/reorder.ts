import type { CachedMetadata, ListItemCache } from 'obsidian';

import { isClosedMarker } from '../shared/taskline';

/** The parts of the metadata cache read here; it must describe exactly the text. */
export type TaskCache = Pick<CachedMetadata, 'listItems' | 'tags' | 'frontmatterPosition'>;

/** A line of the note; `task` marks a task's own text, so it survives moving. */
interface Line {
    text: string;
    task: boolean;
}

/**
 * A top-level task and its subtasks: lines [from, to], both inclusive.
 * `finished` when every checkbox in it, the root's included, is closed:
 * done (`[x]`) or cancelled (`[-]`).
 */
interface Block {
    root: ListItemCache;
    from: number;
    to: number;
    finished: boolean;
}

const isBlank = (line: Line | undefined) => line !== undefined && line.text.trim() === '';

/** A task whose checkbox isn't closed (`[x]`, `[X]`, `[-]`). Plain bullets aren't. */
const isOpenTask = (item: ListItemCache) => item.task !== undefined && !isClosedMarker(item.task);

/**
 * Every top-level task with its subtree.
 *
 * A child's `parent` is the line its parent starts on, and parents come first,
 * so one pass maps every item to its root. Indented roots (lists in a callout
 * or blockquote) are left out: moving them would break the callout.
 */
function hierarchies(cache: TaskCache): Block[] {
    const blocks = new Map<number, Block>();
    const rootLine = new Map<number, number>();
    for (const item of cache.listItems ?? []) {
        const line = item.position.start.line;
        const root = item.parent < 0 ? line : rootLine.get(item.parent) ?? line;
        rootLine.set(line, root);
        const block = blocks.get(root);
        if (block) {
            block.to = Math.max(block.to, item.position.end.line);
            if (isOpenTask(item)) block.finished = false;
        } else {
            const finished = !isOpenTask(item);
            blocks.set(root, { root: item, from: line, to: item.position.end.line, finished });
        }
    }
    return [...blocks.values()].filter(
        (b) => b.root.task !== undefined && b.root.position.start.col === 0,
    );
}

/** The tags on the root task itself, lower case and without `#`. */
function rootTags(block: Block, cache: TaskCache): string[] {
    const { start, end } = block.root.position;
    return (cache.tags ?? [])
        .filter((t) => t.position.start.line >= start.line && t.position.start.line <= end.line)
        .map((t) => t.tag.slice(1).toLowerCase());
}

/** The tags on the note's top-level tasks, sorted. */
export function topLevelTaskTags(cache: TaskCache): string[] {
    const tags = new Set(hierarchies(cache).flatMap((block) => rootTags(block, cache)));
    return [...tags].sort();
}

/** The note's lines, marking which belong to a task's own text. */
function noteLines(text: string, cache: TaskCache): Line[] {
    const taskLines = new Set<number>();
    for (const item of cache.listItems ?? []) {
        if (item.task === undefined) continue;
        for (let i = item.position.start.line; i <= item.position.end.line; i++) taskLines.add(i);
    }
    return text.split('\n').map((text, i): Line => ({ text, task: taskLines.has(i) }));
}

/**
 * `lines` without the blocks, which are in note order. One between two blank
 * lines takes one of them along, so no double gap is left behind.
 */
function takeOut(lines: Line[], blocks: Block[]): Line[] {
    const kept: Line[] = [];
    let next = 0;
    for (const { from, to } of blocks) {
        kept.push(...lines.slice(next, from));
        next = to + 1;
        if (isBlank(kept[kept.length - 1]) && isBlank(lines[next])) next++;
    }
    kept.push(...lines.slice(next));
    return kept;
}

/** The first non-blank line after the frontmatter, if any. */
function firstBodyLine(lines: Line[], cache: TaskCache): Line | undefined {
    const start = (cache.frontmatterPosition?.end.line ?? -1) + 1;
    return lines.slice(start).find((line) => !isBlank(line));
}

/**
 * Move the top-level tasks tagged `tag`, with their subtasks, in front of the
 * first non-blank body line, keeping their order, followed by a `---` line.
 * Then drop the blank lines between tasks; blank lines next to anything else
 * stay. `moved` counts the top-level tasks taken up.
 */
export function moveTaggedToTop(
    text: string,
    cache: TaskCache,
    tag: string,
): { text: string; moved: number } {
    const lines = noteLines(text, cache);
    const tagged = hierarchies(cache).filter((block) => rootTags(block, cache).includes(tag));
    const kept = takeOut(lines, tagged);

    const start = (cache.frontmatterPosition?.end.line ?? -1) + 1;
    let at = start;
    while (at < kept.length && isBlank(kept[at])) at++;
    // A body of nothing but blank lines: insert after the first, keeping the last.
    if (at === kept.length) at = start + 1 < kept.length ? start + 1 : start;

    // A rule closes off the moved tasks, unless one from an earlier move already does.
    const rule =
        tagged.length > 0 && kept[at]?.text.trim() !== '---' ? [{ text: '---', task: false }] : [];
    const moved = tagged.flatMap(({ from, to }) => lines.slice(from, to + 1));
    const all = [...kept.slice(0, at), ...moved, ...rule, ...kept.slice(at)];

    // Drop runs of blank lines that go from a task to a task.
    const result: Line[] = [];
    for (let i = 0; i < all.length; i++) {
        let j = i;
        while (isBlank(all[j])) j++;
        if (j > i && result[result.length - 1]?.task && all[j]?.task) i = j - 1;
        else result.push(all[i]!);
    }
    return { text: result.map((line) => line.text).join('\n'), moved: tagged.length };
}

/**
 * Take out the top-level tasks, with their subtasks, that `destination` sends
 * somewhere, given the root task's tags in the order they are written and
 * whether the task and every checkbox below it are finished; it returns
 * undefined for a task that stays. `taken` holds, per destination, the
 * tasks' text in note order and how many there are. A `---` rule left heading
 * the body, as the one closing off tasks moved to the top would be, goes too.
 */
export function takeByDestination<D>(
    text: string,
    cache: TaskCache,
    destination: (tags: string[], finished: boolean) => D | undefined,
): { text: string; taken: Map<D, { text: string; moved: number }> } {
    const lines = noteLines(text, cache);
    const routed = hierarchies(cache).flatMap((block) => {
        const to = destination(rootTags(block, cache), block.finished);
        return to === undefined ? [] : [{ block, to }];
    });

    const taken = new Map<D, { text: string; moved: number }>();
    for (const { block, to } of routed) {
        const blockText = lines.slice(block.from, block.to + 1).map((line) => line.text).join('\n');
        const entry = taken.get(to);
        if (entry) {
            entry.text += `\n${blockText}`;
            entry.moved++;
        } else {
            taken.set(to, { text: blockText, moved: 1 });
        }
    }

    let kept = takeOut(lines, routed.map(({ block }) => block));
    const first = firstBodyLine(kept, cache);
    if (first && first !== firstBodyLine(lines, cache) && first.text.trim() === '---') {
        const i = kept.indexOf(first);
        kept = [...kept.slice(0, i), ...kept.slice(i + 1)];
    }
    return { text: kept.map((line) => line.text).join('\n'), taken };
}
