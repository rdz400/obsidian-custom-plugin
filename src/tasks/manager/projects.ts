import { linksOnLine } from '../../shared/markdown';
import { linkSpans, removeLinks } from '../../shared/linkspans';
import { type TaskItem, taskText } from '../taskitems';

/**
 * A task's projects as the task manager shows and filters them (§2.17,
 * §2.18): the project links on its own line, and those it inherits from the
 * list items it hangs under. Which link is a project the view tells through
 * the metadata cache (`ProjectLookup`); the tests pass a map.
 */

/** A project note: its path, and its name, the file name it is shown by. */
export interface ProjectRef {
    path: string;
    name: string;
}

/** The project a link in the note at `from` goes to, if it goes to one. */
export type ProjectLookup = (link: string, from: string) => ProjectRef | undefined;

/** No link is a project: the task manager without the projects feature. */
export const NO_PROJECTS: ProjectLookup = () => undefined;

/** What the project filter lets through: the tasks without a project, or those of one project. */
export type ProjectFilter = { kind: 'none' } | { kind: 'project'; name: string };

/** The view state's value for "Without project". */
export const WITHOUT_PROJECT = '-';

/** The view state's `project` as a filter: empty for none, `-` for without project, else a name. */
export function projectFilterOf(value: string): ProjectFilter | undefined {
    const name = value.trim();
    if (name.length === 0) return undefined;
    return name === WITHOUT_PROJECT ? { kind: 'none' } : { kind: 'project', name };
}

/** A filter as the view state keeps it; see `projectFilterOf`. */
export function projectFilterValue(filter: ProjectFilter | undefined): string {
    if (!filter) return '';
    return filter.kind === 'none' ? WITHOUT_PROJECT : filter.name;
}

/** A project's name as the filter compares it: trimmed, case ignored. */
export function projectName(name: string): string {
    return name.trim().toLowerCase();
}

/** Whether two filters are the same. */
export function sameProjectFilter(a: ProjectFilter | undefined, b: ProjectFilter | undefined): boolean {
    return projectFilterValue(a).toLowerCase() === projectFilterValue(b).toLowerCase();
}

/** A task's projects: those linked on its own line, and those it inherits. */
export interface TaskProjects {
    own: ProjectRef[];
    inherited: ProjectRef[];
}

/** `refs` with each project once. */
function unique(refs: readonly (ProjectRef | undefined)[]): ProjectRef[] {
    const seen = new Set<string>();
    return refs.filter((ref): ref is ProjectRef => {
        if (!ref || seen.has(ref.path)) return false;
        seen.add(ref.path);
        return true;
    });
}

/**
 * The projects of `task`: the links on its own line that go to a project
 * (embeds left out), and the projects of the list items it hangs under that
 * aren't among them.
 */
export function taskProjects(
    task: Pick<TaskItem, 'file' | 'raw' | 'links'>,
    lookup: ProjectLookup,
): TaskProjects {
    const from = task.file.path;
    const own = unique(linkSpans(task.raw).map((span) => lookup(span.target, from)));
    const onLine = linksOnLine(task.raw);
    const inherited = unique(
        task.links.filter((link) => !onLine.includes(link)).map((link) => lookup(link, from)),
    ).filter((ref) => !own.some((o) => o.path === ref.path));
    return { own, inherited };
}

/** Whether a task with `projects` passes `filter`; every task does without one. */
export function matchesProject(projects: TaskProjects, filter: ProjectFilter | undefined): boolean {
    if (!filter) return true;
    const all = [...projects.own, ...projects.inherited];
    if (filter.kind === 'none') return all.length === 0;
    const name = projectName(filter.name);
    return all.some((ref) => projectName(ref.name) === name);
}

/**
 * The text a task's row shows: its text without the links to projects,
 * which show below it. When nothing else is left, the text with them, so
 * no row is empty.
 */
export function displayText(task: Pick<TaskItem, 'file' | 'raw' | 'text'>, lookup: ProjectLookup): string {
    const from = task.file.path;
    const isProject = (target: string) => lookup(target, from) !== undefined;
    if (!linkSpans(task.raw).some((span) => isProject(span.target))) return task.text;
    const text = taskText(removeLinks(task.raw, isProject));
    return text.length > 0 ? text : task.text;
}

/**
 * The open projects to offer for `p`, in order: the one picked last, then
 * by how many open tasks belong to them (`counts`, by path), most first,
 * then by name.
 */
export function projectOrder<T extends ProjectRef>(
    open: readonly T[],
    counts: ReadonlyMap<string, number>,
    last: string | undefined,
): T[] {
    const rank = (ref: ProjectRef) => (ref.path === last ? 1 : 0);
    return [...open].sort(
        (a, b) =>
            rank(b) - rank(a) ||
            (counts.get(b.path) ?? 0) - (counts.get(a.path) ?? 0) ||
            a.name.localeCompare(b.name),
    );
}
