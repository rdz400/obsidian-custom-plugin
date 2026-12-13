import type { ListItemCache } from 'obsidian';

import { descendsFrom, outdent, subtreeEnd, type LineRange } from '../shared/bullets';
import { isDoneMarker } from '../shared/taskline';
import type { FilterChip } from '../shared/ui/filterbar';

/** A task hierarchy in a note: a task under no other task, with all that hangs under it. */
export interface TaskHierarchy extends LineRange {
    /** The top-level task is ticked off. */
    done: boolean;
}

/** Chip value of the chip that hides finished milestones; on by default. */
export const OPEN_TASKS = 'open';

/** The chip row under the status chips: Alt+1. */
export const TASK_CHIPS: readonly FilterChip[] = [
    { value: OPEN_TASKS, type: 'tasks', label: 'open' },
];

/**
 * The task hierarchies of a note, in its order.
 *
 * A task under a plain bullet still starts a hierarchy of its own; the bullet
 * is left out. A task under another task belongs to that one's hierarchy.
 */
export function taskHierarchies(listItems: readonly ListItemCache[]): TaskHierarchy[] {
    const parentOf = new Map(listItems.map((item) => [item.position.start.line, item.parent]));
    const taskLines = listItems
        .filter((item) => item.task !== undefined)
        .map((item) => item.position.start.line);

    const hierarchies: TaskHierarchy[] = [];
    listItems.forEach((item, index) => {
        if (item.task === undefined) return;
        if (taskLines.some((line) => descendsFrom(item.parent, line, parentOf))) return;
        hierarchies.push({
            line: item.position.start.line,
            endLine: subtreeEnd(listItems, index),
            done: isDoneMarker(item.task),
        });
    });
    return hierarchies;
}

/** How many milestones a project note has, and how many of them are reached (`[x]`). */
export interface MilestoneCount {
    reached: number;
    total: number;
}

/** The milestones of a project note: its task hierarchies, counted from the metadata cache. */
export function milestoneCount(listItems: readonly ListItemCache[]): MilestoneCount {
    const hierarchies = taskHierarchies(listItems);
    return { reached: hierarchies.filter((h) => h.done).length, total: hierarchies.length };
}

/**
 * The markdown of a hierarchy, moved left like `bulletMarkdown`, without the
 * tasks in it that are finished: each goes with all that hangs under it. A
 * milestone is finished when it is ticked off (`[x]`); a task in a task note
 * passes `isClosedMarker`, so a cancelled one goes too.
 */
export function openTaskMarkdown(
    lines: readonly string[],
    listItems: readonly ListItemCache[],
    hierarchy: LineRange,
    finished: (marker: string) => boolean = isDoneMarker,
): string {
    const dropped = new Set<number>();
    listItems.forEach((item, index) => {
        const start = item.position.start.line;
        if (start < hierarchy.line || start > hierarchy.endLine) return;
        if (item.task === undefined || !finished(item.task)) return;
        for (let line = start; line <= subtreeEnd(listItems, index); line++) dropped.add(line);
    });

    const kept: string[] = [];
    for (let line = hierarchy.line; line <= hierarchy.endLine; line++) {
        if (!dropped.has(line)) kept.push(lines[line] ?? '');
    }
    return outdent(kept);
}
