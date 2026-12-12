import { App, Modifier, Scope } from 'obsidian';

import { GTD_NOTES, type GtdNote } from '../gtdlist';
import { LEVELS, type Level } from '../levels';
import type { ClearTo } from './clearing';

/** What the task manager's keys do; index.ts lists them. */
export interface KeyCommands {
    /** Move the focus `delta` tasks down or up; without a focus, to the first task. */
    moveFocus(delta: number): void;
    /** Move the focus a page down (1) or up (-1); without a focus, to the first task. */
    page(direction: 1 | -1): void;
    toggleSelected(): void;
    selectAll(): void;
    /** Dismiss the focus; without a focus, clear the selection. */
    escape(): void;
    move(): void;
    tag(): void;
    /** Ask which project the targets belong to. */
    project(): void;
    /** Ask which project to filter on. */
    projectFilter(): void;
    remove(): void;
    /** Clear today: to overview (c) or to its Later section (b). */
    clear(to: ClearTo): void;
    /** Ask which heading to filter on. */
    heading(): void;
    edit(): void;
    tick(): void;
    open(newTab: boolean): void;
    undo(): void;
    focusSearch(): void;
    focusList(): void;
    /** Toggle the chip of a GTD note. */
    toggleNote(note: GtdNote['id']): void;
    /** Toggle the chip of a level. */
    toggleLevel(level: Level): void;
    /** Toggle the tag chip a digit press is for; true when there is one. */
    chip(event: KeyboardEvent): boolean;
    /** Show or hide the headings without visible tasks. */
    toggleEmptyHeadings(): void;
    /** Clear the query, every chip and the heading filter. */
    clearFilters(): void;
}

/** Whether a text field has the focus, where keys type rather than act. */
function inTextField(): HTMLElement | null {
    const active = activeDocument.activeElement;
    return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
        ? active
        : null;
}

/**
 * The keys of the task manager, active while the view has the focus.
 *
 * In a text field every key types, except that in the search field ↓, Enter
 * and Escape move the focus to the list, and ↓ focuses the first task too.
 * Returning true lets a key through to the field; false means it was
 * handled here.
 */
export function managerScope(app: App, search: HTMLInputElement, run: KeyCommands): Scope {
    const scope = new Scope(app.scope);
    const bind = (modifiers: Modifier[], key: string, action: () => void) => {
        scope.register(modifiers, key, () => {
            if (inTextField()) return true;
            action();
            return false;
        });
    };
    /**
     * ↓, Enter and Escape leave the search field for the list; `alsoThere`
     * says whether the key then acts in the list too.
     */
    const leaving = (modifiers: Modifier[], key: string, action: () => void, alsoThere = false) => {
        scope.register(modifiers, key, () => {
            const field = inTextField();
            if (field && field !== search) return true;
            if (field === search) run.focusList();
            if (!field || alsoThere) action();
            return false;
        });
    };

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
    bind([], 'v', () => run.move());
    bind([], 't', () => run.tag());
    bind([], 'p', () => run.project());
    bind(['Shift'], 'p', () => run.projectFilter());
    bind([], 'h', () => run.heading());
    bind([], 'c', () => run.clear('overview'));
    bind([], 'b', () => run.clear('later'));
    // `#` by the character typed: Shift+3 on most layouts, so with any
    // modifiers but Mod, Ctrl and Meta, which leave the app its chords.
    scope.register(null, '#', (event) => {
        if (inTextField() || event.metaKey || event.ctrlKey) return true;
        run.remove();
        return false;
    });
    leaving([], 'Enter', () => run.edit());
    bind(['Mod'], 'l', () => run.tick());
    bind([], 'o', () => run.open(false));
    bind(['Mod'], 'Enter', () => run.open(true));
    bind([], '/', () => run.focusSearch());
    bind(['Shift'], 'h', () => run.toggleEmptyHeadings());
    bind([], '0', () => run.clearFilters());
    bind(['Mod'], 'z', () => run.undo());
    // The chips by plain keys in the list: the GTD notes by their home row
    // letters, as in "Switch to GTD note", the levels by the row above (q, w,
    // e), the tags by their place in the row. No Mod or Alt chord, so the
    // app's own (Mod+1…9 goes to a tab) work here.
    for (const note of GTD_NOTES) bind([], note.letter, () => run.toggleNote(note.id));
    for (const level of LEVELS) bind([], level.letter, () => run.toggleLevel(level.tag));
    for (let digit = 1; digit <= 9; digit++) {
        scope.register([], String(digit), (event) => (inTextField() ? true : !run.chip(event)));
    }
    return scope;
}
