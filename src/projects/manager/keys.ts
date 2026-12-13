import type { App, Scope } from 'obsidian';

import { HELP_KEY, type KeyHelpRow, type KeyHelpSection } from '../../shared/ui/keyhelp';
import { listScope } from '../../shared/ui/listscope';
import { OPEN_STATUSES, PROJECT_STATUSES, type ProjectStatus } from '../statuses';

/** What the project manager's keys do; index.ts lists them. */
export interface ProjectKeyCommands {
    /** Move the focus `delta` projects down or up; without a focus, to the first one. */
    moveFocus(delta: number): void;
    /** Move the focus a page down (1) or up (-1). */
    page(direction: 1 | -1): void;
    /** Extend the selection `delta` projects down or up, from where it started to the focus. */
    extend(delta: number): void;
    /** Extend the selection a page down (1) or up (-1). */
    extendPage(direction: 1 | -1): void;
    toggleSelected(): void;
    selectAll(): void;
    /** Dismiss the focus; without a focus, clear the selection. */
    escape(): void;
    /** Toggle the chip of an open status. */
    toggleStatus(status: string): void;
    /** Give the targets a status. */
    setStatus(status: ProjectStatus): void;
    newProject(): void;
    /** Show the open tasks of the focused project. */
    openTasks(): void;
    milestones(): void;
    open(newTab: boolean): void;
    undo(): void;
    focusSearch(): void;
    focusList(): void;
    clearFilters(): void;
    /** Show the keys overlay. */
    help(): void;
}

/**
 * The keys of the project manager, active while the view has the focus. A
 * status's letter toggles its chip, Shift+the letter sets it; the rest as in
 * the task manager. In the search field every key types, but ↓, Enter and
 * Escape go to the list.
 */
export function projectManagerScope(app: App, search: HTMLInputElement, run: ProjectKeyCommands): Scope {
    const { scope, bind, leaving, typed } = listScope(app, search, () => run.focusList());

    leaving([], 'ArrowDown', () => run.moveFocus(1), true);
    bind([], 'j', () => run.moveFocus(1));
    bind([], 'ArrowUp', () => run.moveFocus(-1));
    bind([], 'k', () => run.moveFocus(-1));
    bind([], 'ArrowRight', () => run.page(1));
    bind([], 'PageDown', () => run.page(1));
    bind([], 'ArrowLeft', () => run.page(-1));
    bind([], 'PageUp', () => run.page(-1));
    bind(['Shift'], 'ArrowDown', () => run.extend(1));
    bind(['Shift'], 'ArrowUp', () => run.extend(-1));
    bind(['Shift'], 'ArrowRight', () => run.extendPage(1));
    bind(['Shift'], 'PageDown', () => run.extendPage(1));
    bind(['Shift'], 'ArrowLeft', () => run.extendPage(-1));
    bind(['Shift'], 'PageUp', () => run.extendPage(-1));
    bind([], 'x', () => run.toggleSelected());
    bind(['Mod'], 'a', () => run.selectAll());
    leaving([], 'Escape', () => run.escape());
    for (const status of OPEN_STATUSES) bind([], status.letter, () => run.toggleStatus(status.value));
    for (const status of PROJECT_STATUSES) bind(['Shift'], status.letter, () => run.setStatus(status));
    bind([], 'n', () => run.newProject());
    bind([], 't', () => run.openTasks());
    bind([], 'm', () => run.milestones());
    leaving([], 'Enter', () => run.open(false));
    bind([], 'o', () => run.open(false));
    bind(['Mod'], 'Enter', () => run.open(true));
    bind([], '/', () => run.focusSearch());
    bind([], '0', () => run.clearFilters());
    bind(['Mod'], 'z', () => run.undo());
    typed(HELP_KEY, () => run.help());
    return scope;
}

/** What the keys overlay (`?`) shows: the keys above, grouped. */
export function projectManagerKeys(): KeyHelpSection[] {
    const project: KeyHelpRow[] = [
        { keys: ['n'], does: 'New project' },
        { keys: ['t'], does: 'Open tasks of the focused project' },
        { keys: ['m'], does: 'Milestones of the focused project' },
        { keys: ['Mod+Z'], does: 'Undo the last status change' },
    ];
    return [
        {
            title: 'Focus and selection',
            rows: [
                { keys: ['↓', 'j'], does: 'Next project' },
                { keys: ['↑', 'k'], does: 'Previous project' },
                { keys: ['→', 'PageDown'], does: 'A page down' },
                { keys: ['←', 'PageUp'], does: 'A page up' },
                { keys: ['Shift+↓'], does: 'Extend the selection down' },
            { keys: ['Shift+↑'], does: 'Extend the selection up' },
            { keys: ['Shift+→', 'Shift+PageDown'], does: 'Extend it a page down' },
            { keys: ['Shift+←', 'Shift+PageUp'], does: 'Extend it a page up' },
            { keys: ['x'], does: 'Select or deselect the focused project' },
                { keys: ['Mod+A'], does: 'Select every visible project' },
                { keys: ['Escape'], does: 'Dismiss the focus, then the selection' },
            ],
        },
        {
            title: 'Set the status',
            rows: PROJECT_STATUSES.map((status) => ({
                keys: [`Shift+${status.letter.toUpperCase()}`],
                does: status.value,
            })),
        },
        { title: 'Projects', rows: project },
        {
            title: 'Filters',
            rows: [
                { keys: ['/'], does: 'Search' },
                { keys: OPEN_STATUSES.map((status) => status.letter), does: OPEN_STATUSES.map((s) => s.value).join(', ') },
                { keys: ['0'], does: 'Clear every filter' },
            ],
        },
        {
            title: 'Open',
            rows: [
                { keys: ['Enter', 'o'], does: "The focused project's note" },
                { keys: ['Mod+Enter'], does: 'The same, in a new tab' },
                { keys: [HELP_KEY], does: 'These keys' },
            ],
        },
    ];
}
