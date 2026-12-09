import { matchesFilter, type TaskFilter } from '../taskfilter';
import {
    headingName,
    headingsAbove,
    inCardOrder,
    listedUnder,
    type Narrowing,
    type NoteSnapshot,
    type TaskKey,
} from './cards';
import { NO_PROJECTS, type ProjectRef, projectName, taskProjects } from './projects';

/**
 * What the heading filter (h) and the project filter (P) offer: each name
 * once, with how many tasks it would show given the other filters.
 */

/** A heading name the heading filter offers, as first written, with how many tasks it would show. */
export interface HeadingChoice {
    text: string;
    count: number;
}

/**
 * The heading names to offer in the heading filter, each once, in the order
 * they first come up in the cards, with how many of the tasks that pass
 * `filter` and the project filter of `narrowing` sit under one. Names that
 * would show none are left out.
 */
export function headingChoices(
    notes: readonly NoteSnapshot[],
    filter: TaskFilter,
    ticked: ReadonlySet<TaskKey>,
    narrowing: Narrowing = {},
): HeadingChoice[] {
    const others: Narrowing = { ...narrowing, heading: undefined };
    const choices = new Map<string, HeadingChoice>();
    const tasks = new Map<string, Set<TaskKey>>();
    for (const note of inCardOrder(notes)) {
        for (const heading of note.headings) {
            const name = headingName(heading.text);
            if (!choices.has(name)) choices.set(name, { text: heading.text.trim(), count: 0 });
        }
        for (const { key, task } of listedUnder(note, others, ticked)) {
            if (!matchesFilter(task, filter)) continue;
            for (const heading of headingsAbove(note, task.line)) {
                const name = headingName(heading.text);
                const under = tasks.get(name) ?? new Set<TaskKey>();
                under.add(key);
                tasks.set(name, under);
            }
        }
    }
    return [...choices].flatMap(([name, choice]) => {
        const count = tasks.get(name)?.size ?? 0;
        return count > 0 ? [{ ...choice, count }] : [];
    });
}

/** A project the project filter offers, with how many tasks it would show. */
export interface ProjectChoice {
    name: string;
    count: number;
}

/**
 * What the project filter offers: how many tasks have no project, and the
 * open projects (`isOpen`) that tasks belong to, own or inherited, each with
 * how many of the tasks that pass `filter` and the heading filter of
 * `narrowing` it would show, most first, then by name. Projects that would
 * show none are left out.
 */
export function projectChoices(
    notes: readonly NoteSnapshot[],
    filter: TaskFilter,
    ticked: ReadonlySet<TaskKey>,
    narrowing: Narrowing,
    isOpen: (ref: ProjectRef) => boolean,
): { none: number; projects: ProjectChoice[] } {
    const lookup = narrowing.projects ?? NO_PROJECTS;
    const others: Narrowing = { ...narrowing, project: undefined };
    let none = 0;
    const counts = new Map<string, ProjectChoice>();
    for (const note of notes) {
        for (const { task } of listedUnder(note, others, ticked)) {
            if (!matchesFilter(task, filter)) continue;
            const { own, inherited } = taskProjects(task, lookup);
            if (own.length + inherited.length === 0) none++;
            const names = new Set([...own, ...inherited].filter(isOpen).map((ref) => ref.name));
            for (const name of names) {
                const key = projectName(name);
                const choice = counts.get(key) ?? { name, count: 0 };
                choice.count++;
                counts.set(key, choice);
            }
        }
    }
    const projects = [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return { none, projects };
}
