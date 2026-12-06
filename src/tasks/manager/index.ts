/**
 * Task manager
 * ============
 *
 * A view that stays open in a tab, listing the tasks of the task notes in
 * cards, one per note, as "Search tasks" does, with the note's headings as
 * lines in its card. From the keyboard you move tasks to another note or
 * heading, tag them, edit their text and tick them off, across all task notes
 * at once. The notes are the only data: the view reads them, writes changes
 * back to the lines, and draws again whenever a task note changes, whoever
 * changed it.
 *
 * How to use it
 * -------------
 * - "Open task manager" (also a ribbon icon) opens the view in a new tab, or
 *   shows the one that is open. It can be dragged to a sidebar.
 * - The search field and the chips filter as in "Search tasks": Mod+1…9 for
 *   the tags in "Task filter tags". The GTD note chips go by a, s, d, f
 *   (today, someday, overview, inbox) while the list has the focus, as in
 *   "Switch to GTD note"; Alt+1…4 works too unless a hotkey of the app has
 *   it, which inside a view comes first. The query and the chips are kept
 *   with the view when Obsidian restarts.
 * - ↓/↑ or j/k move the cursor over the tasks. x selects or deselects the
 *   cursor task, Mod+A selects every visible task, Escape clears the
 *   selection. A selected task stays selected when the filter hides it.
 * - A command acts on the selection, or on the cursor task when nothing is
 *   selected:
 *   - v asks where to move the tasks, with their subtasks: the end of a task
 *     note or of a heading's section. Alt+A/S/D/F picks today, someday,
 *     overview or inbox straight away.
 *   - t asks for a tag and toggles it: off when every task has it on its own
 *     line, otherwise on for those that lack it. A tag inherited from a parent
 *     is shown faint; it can't be taken off here.
 *   - Mod+L ticks the tasks off, or reopens them when all are finished.
 * - Enter edits the cursor task's text after its checkbox; Enter saves,
 *   Escape cancels.
 * - o opens the cursor task's note at its line, Mod+Enter in a new tab; / goes
 *   to the search field. A click on a card title or heading opens the note.
 * - Mod+Z, or the undo action in the view's header, undoes the view's last
 *   change, but only while every note it changed is still as it left it.
 * - On the phone a tap selects or deselects a task, and a long press opens its
 *   note at its line. While tasks are selected, a bar at the bottom moves,
 *   tags, edits or ticks them off.
 *
 * No settings of its own: the task folder, the GTD notes and the tag lists of
 * the task settings. The chips are read when the view opens.
 *
 * Where the code is
 * -----------------
 * - view.ts        the view: layout, drawing, cursor and selection, wiring
 * - header.ts      the search field and chips, and what is kept of them on restart
 * - list.ts        the list element and its rows by task key
 * - keys.ts        the keys
 * - commands.ts    v, t and Mod+L on the selection or cursor task
 * - store.ts       the task notes as last read, kept in step with the metadata cache
 * - cards.ts       snapshots of the notes, task keys, and the cards and rows to draw
 * - selection.ts   the cursor and the selection by task key
 * - render.ts      the DOM of the cards, rows and hint line
 * - touch.ts       long press and the floating bar on the phone
 * - editrow.ts     the field that edits a task in its row
 * - opennote.ts    opening a task's note in the tab used last, not the view's own
 * - movemodal.ts   where to move tasks to
 * - tagmodal.ts    which tag to toggle
 * - moves.ts       taking tasks out of a note and putting them in elsewhere, as text
 * - movetasks.ts   a move across notes: target first, then the sources, guarded
 * - tagedits.ts    tag states, toggling and the tags to offer
 * - actions.ts     ticking off, tagging, editing and undoing
 * - writer.ts      reading a note as it is now, and the guarded write
 * - undo.ts        the undo stack
 *
 * Every write reads the note again, finds each task by its line's text, and
 * writes only while the note is still what it read; a snapshot's line numbers
 * are never trusted. A move writes the target before taking the tasks out of
 * their notes, so a task is never in neither.
 */

import { App } from 'obsidian';

import type RonaldPlugin from '../../main';
import type { TabRecency } from '../../shared/tabrecency';
import { TASK_MANAGER_VIEW, TaskManagerView } from './view';

/** Show the task manager, or open one in a new tab when none is open. */
async function openTaskManager(app: App): Promise<void> {
    let leaf = app.workspace.getLeavesOfType(TASK_MANAGER_VIEW)[0];
    if (!leaf) {
        leaf = app.workspace.getLeaf('tab');
        await leaf.setViewState({ type: TASK_MANAGER_VIEW, active: true });
    }
    await app.workspace.revealLeaf(leaf);
    app.workspace.setActiveLeaf(leaf, { focus: true });
    if (leaf.view instanceof TaskManagerView) leaf.view.focusList();
}

/**
 * Register the task manager view, its command and its ribbon icon.
 * `recency` is the plugin's tab history, which tells the tab used last, where
 * a task opens.
 */
export function registerTaskManager(plugin: RonaldPlugin, recency: TabRecency): void {
    plugin.registerView(TASK_MANAGER_VIEW, (leaf) => new TaskManagerView(leaf, plugin, recency));

    plugin.addCommand({
        id: 'open-task-manager',
        name: 'Open task manager',
        icon: 'clipboard-list',
        callback: () => void openTaskManager(plugin.app),
    });

    plugin.addRibbonIcon('clipboard-list', 'Open task manager', () => void openTaskManager(plugin.app));
}
