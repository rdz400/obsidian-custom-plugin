import type { App, Scope } from 'obsidian';

import { listScope } from '../../shared/ui/listscope';
import { OPEN_STATUSES, PROJECT_STATUSES, type ProjectStatus } from '../statuses';

/** What the project manager's keys do; index.ts lists them. */
export interface ProjectKeyCommands {
    /** Move the focus `delta` projects down or up; without a focus, to the first one. */
    moveFocus(delta: number): void;
    /** Move the focus a page down (1) or up (-1). */
    page(direction: 1 | -1): void;
    toggleSelected(): void;
    selectAll(): void;
    /** Dismiss the focus; without a focus, clear the selection. */
    escape(): void;
    /** Toggle the chip of an open status. */
    toggleStatus(status: string): void;
    /** Give the targets a status. */
    setStatus(status: ProjectStatus): void;
    newProject(): void;
    newTask(): void;
    milestones(): void;
    open(newTab: boolean): void;
    undo(): void;
    focusSearch(): void;
    focusList(): void;
    clearFilters(): void;
}

/**
 * The keys of the project manager, active while the view has the focus. A
 * status's letter toggles its chip, Shift+the letter sets it; the rest as in
 * the task manager. In the search field every key types, but ↓, Enter and
 * Escape go to the list.
 */
export function projectManagerScope(app: App, search: HTMLInputElement, run: ProjectKeyCommands): Scope {
    const { scope, bind, leaving } = listScope(app, search, () => run.focusList());

    leaving([], 'ArrowDown', () => run.moveFocus(1), true);
    bind([], 'j', () => run.moveFocus(1));
    bind([], 'ArrowUp', () => run.moveFocus(-1));
    bind([], 'k', () => run.moveFocus(-1));
    bind([], 'ArrowRight', () => run.page(1));
    bind([], 'PageDown', () => run.page(1));
    bind([], 'ArrowLeft', () => run.page(-1));
    bind([], 'PageUp', () => run.page(-1));
    bind([], 'x', () => run.toggleSelected());
    bind(['Mod'], 'a', () => run.selectAll());
    leaving([], 'Escape', () => run.escape());
    for (const status of OPEN_STATUSES) bind([], status.letter, () => run.toggleStatus(status.value));
    for (const status of PROJECT_STATUSES) bind(['Shift'], status.letter, () => run.setStatus(status));
    bind([], 'n', () => run.newProject());
    bind([], 't', () => run.newTask());
    bind([], 'm', () => run.milestones());
    leaving([], 'Enter', () => run.open(false));
    bind([], 'o', () => run.open(false));
    bind(['Mod'], 'Enter', () => run.open(true));
    bind([], '/', () => run.focusSearch());
    bind([], '0', () => run.clearFilters());
    bind(['Mod'], 'z', () => run.undo());
    return scope;
}
