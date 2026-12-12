import type { MilestoneCount } from '../projecttasks';
import { fieldText, findStatus, hasEind, isOpenStatus, OPEN_STATUSES } from '../statuses';

/**
 * What the project manager lists, worked out from what the notes hold:
 * which projects are open, their cards by status, the filter, the chip
 * counts and what is out of step. No Obsidian here, so it is tested.
 */

/** A project note as read from the metadata cache and the task counts. */
export interface ProjectInput {
    path: string;
    name: string;
    /** The frontmatter `status`, as it is. */
    status: unknown;
    /** The frontmatter `eind`, as it is. */
    eind: unknown;
    milestones: MilestoneCount;
    openTasks: number;
}

/** One open project as the view shows it. */
export interface ProjectRow {
    /** The note's path: the row's key. */
    path: string;
    name: string;
    /** The status as text; '' when there is none. */
    status: string;
    /** What is out of step, for the tooltip of its cue; undefined when nothing is. */
    drift: string | undefined;
    milestones: MilestoneCount;
    openTasks: number;
}

/** The projects of one status, under that status. */
export interface ProjectCard {
    /** The status as text; '' for the projects without one. */
    status: string;
    /** Whether the status is one of the list; false for none and unknown ones. */
    known: boolean;
    rows: ProjectRow[];
}

/** What the list is filtered on. */
export interface ProjectFilter {
    /** Lower case; empty for none. */
    query: string;
    /** The status chips that are on; none on shows every open project. */
    statuses: ReadonlySet<string>;
}

/** What is out of step in an open project, or undefined (docs/domain/project.md, P1 and P2). */
function driftOf(status: string, input: ProjectInput): string | undefined {
    if (status.length > 0 && typeof input.status !== 'string') return 'status is not plain text';
    if (status.length > 0 && !findStatus(input.status)) return `"${status}" is not a project status`;
    if (hasEind(input.eind)) return `eind is set (${fieldText(input.eind)}), but the project is open`;
    return undefined;
}

/** The open projects as rows: closed ones are never listed. */
export function openRows(inputs: readonly ProjectInput[]): ProjectRow[] {
    return inputs
        .filter((input) => isOpenStatus(input.status))
        .map((input) => {
            const status = fieldText(input.status);
            return {
                path: input.path,
                name: input.name,
                status,
                drift: driftOf(status, input),
                milestones: input.milestones,
                openTasks: input.openTasks,
            };
        });
}

function matchesQuery(row: ProjectRow, query: string): boolean {
    return query.length === 0 || row.name.toLowerCase().includes(query);
}

/** Whether `row` passes `filter`: its name holds the query, and its status's chip is on, or none is. */
export function matches(row: ProjectRow, filter: ProjectFilter): boolean {
    if (!matchesQuery(row, filter.query)) return false;
    return filter.statuses.size === 0 || filter.statuses.has(row.status);
}

/**
 * The cards to draw: the rows that pass `filter`, a card per status in the
 * order of the statuses, then the projects without a status, then each
 * unknown status in alphabetical order; within a card by name.
 */
export function buildCards(rows: readonly ProjectRow[], filter: ProjectFilter): ProjectCard[] {
    const byStatus = new Map<string, ProjectRow[]>();
    for (const row of rows) {
        if (!matches(row, filter)) continue;
        const list = byStatus.get(row.status) ?? [];
        list.push(row);
        byStatus.set(row.status, list);
    }
    const known = OPEN_STATUSES.map((status) => status.value);
    const unknown = [...byStatus.keys()]
        .filter((status) => status.length > 0 && !known.includes(status))
        .sort((a, b) => a.localeCompare(b));
    return [...known, '', ...unknown].flatMap((status) => {
        const list = byStatus.get(status);
        if (!list) return [];
        const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name));
        return [{ status, known: known.includes(status), rows: sorted }];
    });
}

/** How many projects each status chip would show, given the query: its own projects, whatever the other chips. */
export function chipCounts(rows: readonly ProjectRow[], query: string): Map<string, number> {
    const counts = new Map<string, number>();
    for (const row of rows) {
        if (matchesQuery(row, query)) counts.set(row.status, (counts.get(row.status) ?? 0) + 1);
    }
    return counts;
}
