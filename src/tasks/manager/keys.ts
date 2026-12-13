import type { App, Scope } from 'obsidian';

import { HELP_KEY, type KeyHelpSection } from '../../shared/ui/keyhelp';
import { inTextField, listScope } from '../../shared/ui/listscope';
import { GTD_NOTES, type GtdNote } from '../gtdlist';
import { LEVELS, type Level } from '../levels';
import type { ClearTo } from './clearing';

/** What the task manager's keys do; index.ts lists them. */
export interface KeyCommands {
    /** Move the focus `delta` tasks down or up; without a focus, to the first task. */
    moveFocus(delta: number): void;
    /** Move the focus a page down (1) or up (-1); without a focus, to the first task. */
    page(direction: 1 | -1): void;
    /** Extend the selection `delta` tasks down or up, from where it started to the focus. */
    extend(delta: number): void;
    /** Extend the selection a page down (1) or up (-1). */
    extendPage(direction: 1 | -1): void;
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
    /** Show the keys overlay. */
    help(): void;
    /** Open "New task" at the place of the focused or selected task. */
    newTask(): void;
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
    bind([], 'v', () => run.move());
    bind([], 't', () => run.tag());
    bind([], 'p', () => run.project());
    bind(['Shift'], 'p', () => run.projectFilter());
    bind([], 'h', () => run.heading());
    bind([], 'n', () => run.newTask());
    bind([], 'c', () => run.clear('overview'));
    bind([], 'b', () => run.clear('later'));
    // By the character typed: Shift+3 and Shift+/ on most layouts.
    typed('#', () => run.remove());
    typed(HELP_KEY, () => run.help());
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

/** What the keys overlay (`?`) shows: the keys above, grouped. */
export const TASK_MANAGER_KEYS: readonly KeyHelpSection[] = [
    {
        title: 'Focus and selection',
        rows: [
            { keys: ['↓', 'j'], does: 'Next task' },
            { keys: ['↑', 'k'], does: 'Previous task' },
            { keys: ['→', 'PageDown'], does: 'A page down' },
            { keys: ['←', 'PageUp'], does: 'A page up' },
            { keys: ['Shift+↓'], does: 'Extend the selection down' },
            { keys: ['Shift+↑'], does: 'Extend the selection up' },
            { keys: ['Shift+→', 'Shift+PageDown'], does: 'Extend it a page down' },
            { keys: ['Shift+←', 'Shift+PageUp'], does: 'Extend it a page up' },
            { keys: ['x'], does: 'Select or deselect the focused task' },
            { keys: ['Mod+A'], does: 'Select every visible task' },
            { keys: ['Escape'], does: 'Dismiss the focus, then the selection' },
        ],
    },
    {
        title: 'Selected or focused tasks',
        rows: [
            { keys: ['v'], does: 'Move' },
            { keys: ['t'], does: 'Tag' },
            { keys: ['p'], does: 'Set the project' },
            { keys: ['Mod+L'], does: 'Tick off' },
            { keys: ['#'], does: 'Delete' },
            { keys: ['Enter'], does: 'Edit the focused task' },
            { keys: ['c'], does: 'Move today to overview' },
            { keys: ['b'], does: 'Move today to Later' },
            { keys: ['n'], does: 'New task here' },
            { keys: ['Mod+Z'], does: 'Undo' },
        ],
    },
    {
        title: 'Filters',
        rows: [
            { keys: ['/'], does: 'Search' },
            { keys: ['1–9'], does: 'Tag chips, by their place' },
            { keys: LEVELS.map((level) => level.letter), does: LEVELS.map((level) => `#${level.tag}`).join(', ') },
            { keys: GTD_NOTES.map((note) => note.letter), does: GTD_NOTES.map((note) => note.name).join(', ') },
            { keys: ['h'], does: 'Filter on a heading' },
            { keys: ['Shift+P'], does: 'Filter on a project' },
            { keys: ['Shift+H'], does: 'Show or hide empty headings' },
            { keys: ['0'], does: 'Clear every filter' },
        ],
    },
    {
        title: 'Open',
        rows: [
            { keys: ['o'], does: "The focused task's note" },
            { keys: ['Mod+Enter'], does: 'The same, in a new tab' },
            { keys: [HELP_KEY], does: 'These keys' },
        ],
    },
];
