import { App, setIcon, SuggestModal, TFile } from 'obsidian';

import { matchesQuery } from '../../shared/bullets';
import { tasksCount } from './actions';
import type { ProjectChoice } from './choices';
import type { ProjectFilter } from './projects';

/**
 * The task manager's two project modals: `p`, which project the targets
 * belong to (§2.17), and `P`, which project the list is filtered on (§2.18).
 */

/** A row of `p`: a project to set, or none to take the project off. */
type PickRow = { kind: 'project'; file: TFile } | { kind: 'none' };

/**
 * Which project the targets belong to: the open projects, in the order
 * given, the one every target has marked. "No project", last, takes it off.
 */
export class ProjectModal extends SuggestModal<PickRow> {
    constructor(
        app: App,
        private readonly projects: readonly TFile[],
        /** The project every target has as its own, if there is one. */
        private readonly current: TFile | undefined,
        /** Whether "No project" is offered: some target has a project of its own. */
        private readonly offerNone: boolean,
        count: number,
        /** Called with the project picked, or undefined for none. */
        private readonly onPick: (project: TFile | undefined) => void,
    ) {
        super(app);
        this.setPlaceholder(`Project for ${tasksCount(count)}…`);
        this.modalEl.addClass('ronald-task-manager-modal');
        this.emptyStateText = 'No open projects';
        this.setInstructions([
            { command: '↵', purpose: 'set' },
            { command: 'esc', purpose: 'cancel' },
        ]);
    }

    getSuggestions(query: string): PickRow[] {
        const q = query.trim();
        const rows: PickRow[] = this.projects
            .filter((file) => q.length === 0 || matchesQuery(file.basename, q))
            .map((file) => ({ kind: 'project', file }));
        if (this.offerNone && (q.length === 0 || matchesQuery('No project', q))) rows.push({ kind: 'none' });
        return rows;
    }

    renderSuggestion(row: PickRow, el: HTMLElement): void {
        el.addClass('ronald-task-manager-heading-choice');
        if (row.kind === 'none') {
            el.addClass('is-clear');
            el.createSpan({ text: 'No project' });
            return;
        }
        el.createSpan({ text: row.file.basename });
        if (row.file === this.current) {
            const mark = el.createSpan({ cls: 'ronald-task-manager-heading-count', attr: { 'aria-label': 'Current' } });
            setIcon(mark, 'check');
        }
    }

    onChooseSuggestion(row: PickRow): void {
        this.onPick(row.kind === 'none' ? undefined : row.file);
    }
}

/** A row of `P`: a filter to set, or "All projects" to clear it. */
type FilterRow = { kind: 'clear' } | { kind: 'none'; count: number } | ({ kind: 'project' } & ProjectChoice);

/**
 * Which project the list is filtered on: the tasks without a project, then
 * the open projects with tasks, each with how many tasks it would show.
 * "All projects", first while a filter is on, clears it.
 */
export class ProjectFilterModal extends SuggestModal<FilterRow> {
    constructor(
        app: App,
        private readonly choices: { none: number; projects: readonly ProjectChoice[] },
        private readonly active: boolean,
        /** Called with the filter picked, or undefined to clear it. */
        private readonly onPick: (filter: ProjectFilter | undefined) => void,
    ) {
        super(app);
        this.setPlaceholder('Filter on project…');
        this.modalEl.addClass('ronald-task-manager-modal');
        this.emptyStateText = 'No projects with tasks';
        this.setInstructions([
            { command: '↵', purpose: 'filter' },
            { command: 'esc', purpose: 'cancel' },
        ]);
    }

    getSuggestions(query: string): FilterRow[] {
        const q = query.trim();
        const rows: FilterRow[] = [];
        if (this.active && q.length === 0) rows.push({ kind: 'clear' });
        const { none, projects } = this.choices;
        if (none > 0 && (q.length === 0 || matchesQuery('Without project', q))) rows.push({ kind: 'none', count: none });
        for (const choice of projects) {
            if (q.length === 0 || matchesQuery(choice.name, q)) rows.push({ kind: 'project', ...choice });
        }
        return rows;
    }

    renderSuggestion(row: FilterRow, el: HTMLElement): void {
        el.addClass('ronald-task-manager-heading-choice');
        if (row.kind === 'clear') {
            el.addClass('is-clear');
            el.createSpan({ text: 'All projects' });
            return;
        }
        el.createSpan({ text: row.kind === 'none' ? 'Without project' : row.name });
        el.createSpan({ cls: 'ronald-task-manager-heading-count', text: String(row.count) });
    }

    onChooseSuggestion(row: FilterRow): void {
        if (row.kind === 'clear') return this.onPick(undefined);
        this.onPick(row.kind === 'none' ? { kind: 'none' } : { kind: 'project', name: row.name });
    }
}
