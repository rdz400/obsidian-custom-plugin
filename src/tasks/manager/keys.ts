import { App, Modifier, Scope } from 'obsidian';

import { GTD_NOTES, type GtdNote } from '../gtdlist';

/** What the task manager's keys do; see the table in view.ts. */
export interface KeyCommands {
    moveCursor(delta: number): void;
    toggleSelected(): void;
    selectAll(): void;
    clearSelection(): void;
    move(): void;
    tag(): void;
    edit(): void;
    tick(): void;
    open(newTab: boolean): void;
    undo(): void;
    focusSearch(): void;
    focusList(): void;
    /** Toggle the chip of a GTD note. */
    toggleNote(note: GtdNote['id']): void;
    /** Toggle the chip a Mod+digit press is for; true when there is one. */
    chip(event: KeyboardEvent): boolean;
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
 * and Escape move the focus to the list. Returning true lets a key through to
 * the field; false means it was handled here.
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
    /** ↓, Enter and Escape leave the search field for the list. */
    const leaving = (modifiers: Modifier[], key: string, action: () => void) => {
        scope.register(modifiers, key, () => {
            const field = inTextField();
            if (field === search) run.focusList();
            else if (field) return true;
            else action();
            return false;
        });
    };

    leaving([], 'ArrowDown', () => run.moveCursor(1));
    bind([], 'j', () => run.moveCursor(1));
    bind([], 'ArrowUp', () => run.moveCursor(-1));
    bind([], 'k', () => run.moveCursor(-1));
    bind([], 'x', () => run.toggleSelected());
    bind(['Mod'], 'a', () => run.selectAll());
    leaving([], 'Escape', () => run.clearSelection());
    bind([], 'v', () => run.move());
    bind([], 't', () => run.tag());
    leaving([], 'Enter', () => run.edit());
    bind(['Mod'], 'l', () => run.tick());
    bind([], 'o', () => run.open(false));
    bind(['Mod'], 'Enter', () => run.open(true));
    bind([], '/', () => run.focusSearch());
    bind(['Mod'], 'z', () => run.undo());
    // The GTD note chips by their home row letters, as in "Switch to GTD
    // note". Alt+1…4 works too, as in "Search tasks", but only where no
    // hotkey of the app claims it first.
    for (const note of GTD_NOTES) bind([], note.letter, () => run.toggleNote(note.id));
    // The chips work in the search field too. Bound here as well as listened
    // for on the view, since the app's own Mod+digit (go to tab) is a hotkey
    // of the scope this one inherits, which may see the press first.
    for (let digit = 1; digit <= 9; digit++) {
        scope.register(['Mod'], String(digit), (event) => !run.chip(event));
    }
    return scope;
}
