import type { TFile } from 'obsidian';

import { GTD_NOTES, type GtdNote } from './gtdlist';

/**
 * The order the task notes are listed in, by "Search tasks" and the task
 * manager: the GTD notes in the order of their chips, then the other task
 * notes by name.
 */

/** A task note, or a task in one: the parts the order reads. */
interface Ordered {
    file: TFile;
    gtd: GtdNote['id'] | undefined;
}

/** Where a note comes in the list: a GTD note by its chip, any other after them. */
export function groupRank(item: Pick<Ordered, 'gtd'>): number {
    const index = GTD_NOTES.findIndex((note) => note.id === item.gtd);
    return index === -1 ? GTD_NOTES.length : index;
}

/** Compare two notes, or tasks in them, for the list order. */
export function compareGroups(a: Ordered, b: Ordered): number {
    return (
        groupRank(a) - groupRank(b) ||
        (a.gtd === undefined && b.gtd === undefined
            ? a.file.basename.localeCompare(b.file.basename) ||
              a.file.path.localeCompare(b.file.path)
            : 0)
    );
}

/**
 * The tasks grouped for the list: the GTD notes first, in the order of their
 * chips, then the other task notes by name. The sort is stable, so within a
 * group the tasks keep the order they have in the note.
 */
export function groupedTasks<T extends Ordered>(tasks: readonly T[]): T[] {
    return [...tasks].sort(compareGroups);
}
