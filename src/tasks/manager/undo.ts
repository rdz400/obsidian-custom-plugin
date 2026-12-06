import type { TFile } from 'obsidian';

/**
 * The task manager's undo stack: each action that wrote something, with the
 * full text of every note it wrote before and after. Undoing one is up to
 * actions.ts, which puts the notes back only while all of them still read as
 * the action left them.
 */

/** One write to a note. */
export interface NoteChange {
    file: TFile;
    before: string;
    after: string;
}

/** One action of the view: what to call it, and the notes it wrote. */
export interface UndoAction {
    /** What was done, for the notice: "moved 3 tasks to overview". */
    label: string;
    changes: NoteChange[];
}

/** How many actions the stack keeps; the oldest go first. */
const MAX_ACTIONS = 20;

/** The undoable actions, newest last; in memory only, for as long as the view is open. */
export class UndoStack {
    private readonly actions: UndoAction[] = [];

    /** Add an action, unless it wrote nothing. */
    push(action: UndoAction): void {
        if (action.changes.length === 0) return;
        this.actions.push(action);
        if (this.actions.length > MAX_ACTIONS) this.actions.shift();
    }

    /** The newest action, if any. */
    peek(): UndoAction | undefined {
        return this.actions[this.actions.length - 1];
    }

    pop(): UndoAction | undefined {
        return this.actions.pop();
    }

    get size(): number {
        return this.actions.length;
    }

    clear(): void {
        this.actions.length = 0;
    }
}
