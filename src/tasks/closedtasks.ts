import type { ListItemCache } from 'obsidian';

import { isClosedMarker } from '../shared/taskline';
import { type ItemLines, listItemsFrom } from './listblocks';

/**
 * The closed tasks "Move finished tasks to klaar" takes: every task that is
 * closed (`[x]`, `[-]`, any marker but `[ ]`) and has no open checkbox below it,
 * wherever it sits: at the top level, under a plain bullet, or under an open
 * task. Each goes with everything below it; one below another taken task goes
 * along with that one. A closed task with an open task below it stays, as
 * the open work does, but closed subtasks of it that have no open work below
 * them go.
 *
 * Tasks in a quote or callout (a line starting with `>`) stay: moving them
 * would break it.
 *
 * `lines` is the note's text by line, which the cache in `items` describes.
 */
export function closedSubtrees(items: readonly ListItemCache[], lines: readonly string[]): ItemLines {
    // Children come after their parent, so going backwards every item has
    // heard from all of its children before its own turn.
    const openWork = new Set<number>();
    for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i]!;
        const line = item.position.start.line;
        const open = (item.task !== undefined && !isClosedMarker(item.task)) || openWork.has(line);
        if (!open) continue;
        openWork.add(line);
        if (item.parent >= 0) openWork.add(item.parent);
    }

    const starts = new Set(
        items
            .filter(
                (item) =>
                    item.task !== undefined &&
                    !openWork.has(item.position.start.line) &&
                    !/^\s*>/.test(lines[item.position.start.line] ?? ''),
            )
            .map((item) => item.position.start.line),
    );
    return listItemsFrom([...items], starts);
}
