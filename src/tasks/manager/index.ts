/**
 * Task manager
 * ============
 *
 * A view that stays open in a tab, listing the tasks of the task notes in
 * cards, one per note, as "Search tasks" does, with the note's headings as
 * lines in its card. From the keyboard you move tasks to another note or
 * heading, tag them, edit their text, tick them off and delete them, across
 * all task notes at once. The notes are the only data: the view reads them, writes changes
 * back to the lines, and draws again whenever a task note changes, whoever
 * changed it.
 *
 * How to use it
 * -------------
 * docs/taskmanager.md is the user guide; docs/specs/taskmanager.md the spec.
 *
 * - "Open task manager" (also a ribbon icon) opens the view in a new tab, or
 *   shows the one that is open. It can be dragged to a sidebar.
 * - obsidian://ronald-task-manager?query=bel&tags=prio&notes=today&heading=Werk
 *   opens it from a link, filtered: query, tags, notes and heading are what
 *   the search field, the chips and the heading filter would hold. A link
 *   with any of them sets all four, the others to empty; the bare URI keeps
 *   the view's filters, as the command does.
 * - The search field and the chips filter as in "Search tasks". While the
 *   list has the focus, 1…9 toggle the tags in "Task filter tags" and a, s,
 *   d, f the GTD notes (today, someday, overview, inbox), as in "Switch to
 *   GTD note". No Mod or Alt chord is the view's, so Mod+1…9 goes to a tab
 *   here as everywhere. 0, or the filter-x action in the view's header,
 *   clears every filter at once: the query, the chips and the heading.
 * - While nothing but GTD chips filters the list, every heading of a note
 *   shows, also one without open tasks, and a note with headings but no
 *   tasks gets a card. e hides those empty headings, or shows them again;
 *   that is kept with the view too.
 * - h filters on a heading name, in every task note at once, subheadings
 *   included; a chip under the chips clears it. A click on a heading line
 *   filters on it too, or clears it; Mod+click opens the note there. The
 *   query, the chips and the heading are kept with the view when Obsidian
 *   restarts.
 * - ↓/↑ or j/k move the cursor over the tasks, →/← (or PageDown/PageUp) a
 *   page at a time. x selects or deselects the
 *   cursor task, Mod+A selects every visible task, Escape clears the
 *   selection. A selected task stays selected when the filter hides it.
 * - A command acts on the selection, or on the cursor task when nothing is
 *   selected:
 *   - v asks where to move the tasks, with their subtasks: the end of a task
 *     note or of a heading's section. Alt+A/S/D/F picks today, someday,
 *     overview or inbox straight away.
 *   - t shows the tags with a checkbox each: ticked when every task has it
 *     on its own line, mixed when some do. Space toggles, Enter applies every
 *     change at once. A tag inherited from a parent is shown faint; it can't
 *     be taken off here.
 *   - # deletes the tasks with their subtasks, without asking; Mod+Z puts
 *     them back.
 *   - Mod+L ticks the tasks off. They leave the list as soon as the note is
 *     written; Mod+Z brings them back.
 * - c and b clear today, on the selected tasks in today, or without a
 *   selection on every open task in today the list shows, outside Later
 *   (never on the cursor task alone). c moves them to the end of overview
 *   under "## Uit vandaag [[<daily note>]]", without the today tag, and leaves
 *   finished hierarchies for klaar; b moves them to today's Later section
 *   (the first heading "Later"), adding "## Later" when today has none. The
 *   sunset and arrow-down-to-line actions in the view's header do the same,
 *   also on the phone. "Move open tasks to overview" still clears all of
 *   today, Later included.
 * - Enter edits the cursor task's text after its checkbox; Enter saves,
 *   Escape cancels. A block id (^abc123) at the end of the line isn't in the
 *   field: saving puts it back last, so links to it keep working.
 * - A block id shows as a faint link icon, not as text. Every change keeps it
 *   last on its line. Moving a task to another note, or deleting it, says
 *   when notes link to its block: those links still point at the old note.
 * - o opens the cursor task's note at its line, Mod+Enter in a new tab; / goes
 *   to the search field. A click on a card title opens the note.
 * - Mod+Z, or the undo action in the view's header, undoes the view's last
 *   change, but only while every note it changed is still as it left it.
 * - On the phone a tap selects or deselects a task, and a long press opens its
 *   note at its line (on a heading line: at that heading). While tasks are
 *   selected, a bar at the bottom moves, tags, edits, ticks off or deletes
 *   them.
 *
 * No settings of its own: the task folder, the GTD notes and the tag lists of
 * the task settings. The chips are read when the view opens.
 *
 * Where the code is
 * -----------------
 * - view.ts        the view: layout, drawing, cursor and selection, wiring
 * - header.ts      the search field and chips, and what is kept of them on restart
 * - list.ts        the list element, its rows by task key, and paging
 * - keys.ts        the keys
 * - commands.ts    v, t, # and Mod+L on the selection or cursor task; c and b
 * - clearing.ts    which tasks c and b act on
 * - later.ts       today's Later section
 * - store.ts       the task notes as last read, kept in step with the metadata cache
 * - cards.ts       snapshots of the notes, task keys, the cards and rows to draw,
 *                  and the heading filter
 * - selection.ts   the cursor and the selection by task key
 * - render.ts      the DOM of the cards, rows and hint line
 * - touch.ts       long press and the floating bar on the phone
 * - editrow.ts     the field that edits a task in its row
 * - opennote.ts    opening a task's note in the tab used last, not the view's own
 * - movemodal.ts   where to move tasks to
 * - tagmodal.ts    which tags to add or remove, a checkbox each
 * - headingmodal.ts which heading to filter on
 * - moves.ts       taking tasks out of a note and putting them in elsewhere
 *                  (a note, a heading, overview's day heading, Later), or
 *                  deleting them, as text
 * - movetasks.ts   a move across notes: target first, then the sources, guarded
 * - blocklinks.ts  which block ids a move or delete takes have links to them
 * - deletetasks.ts a delete across notes, one guarded write each
 * - tagedits.ts    tag states, the checkbox cycle, the changes, the tags to offer
 * - actions.ts     ticking off, tagging, editing and undoing
 * - writer.ts      reading a note as it is now, and the guarded write
 * - undo.ts        the undo stack
 * - urihandler.ts  obsidian://ronald-task-manager
 *
 * Every write reads the note again, finds each task by its line's text, and
 * writes only while the note is still what it read; a snapshot's line numbers
 * are never trusted. A move writes the target before taking the tasks out of
 * their notes, so a task is never in neither. When the view gets the focus,
 * task notes with typing not saved yet are saved, so the list catches up;
 * the spec (§4.5) lists where the list can still lag behind the notes.
 */

import { App } from 'obsidian';

import type RonaldPlugin from '../../main';
import type { TabRecency } from '../../shared/tabrecency';
import type { ManagerState } from './header';
import { registerTaskManagerUriHandler } from './urihandler';
import { TASK_MANAGER_VIEW, TaskManagerView } from './view';

/**
 * Show the task manager, or open one in a new tab when none is open. With
 * `state`, its search, chips and heading filter are set to it.
 */
async function openTaskManager(app: App, state?: ManagerState): Promise<void> {
    let leaf = app.workspace.getLeavesOfType(TASK_MANAGER_VIEW)[0];
    if (!leaf) {
        leaf = app.workspace.getLeaf('tab');
        await leaf.setViewState({ type: TASK_MANAGER_VIEW, active: true, state: state as Record<string, unknown> | undefined });
    } else if (state) {
        // A tab that hasn't been shown since Obsidian started holds a
        // placeholder until it is loaded, and loading it sets its saved
        // state: the link's comes after that.
        await leaf.loadIfDeferred();
        if (leaf.view instanceof TaskManagerView) await leaf.view.setState(state, { history: false });
    }
    await app.workspace.revealLeaf(leaf);
    app.workspace.setActiveLeaf(leaf, { focus: true });
    if (leaf.view instanceof TaskManagerView) leaf.view.focusList();
}

/**
 * Register the task manager view, its command, its ribbon icon and its URI.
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

    registerTaskManagerUriHandler(plugin, (state) => void openTaskManager(plugin.app, state));
}
