/**
 * Tasks
 * =====
 *
 * Tasks are checkbox lines ("- [ ] Bel Jan") in task notes: the notes directly
 * in the task folder (setting "Task notes folder", 1-taken by default) with
 * `type: taken` in their frontmatter. Notes in a subfolder don't count, so a
 * subfolder can serve as an archive. A task can have subtasks indented below
 * it; a task with its subtasks moves as one.
 *
 * A task is open ([ ]) or closed: done ([x]) or cancelled ([-]). Any other
 * marker closes it too; it only gets there by accident.
 *
 * Four task notes have a GTD role, each set in settings: today, overview,
 * inbox and someday. A task's role is the note it is in.
 *
 * A task can have a level, how soon it should be done: #p0 very soon and not
 * optional, #p1 today or tomorrow, #p2 the coming period. One at most; a
 * subtask without one has its parent's. The tags are fixed (levels.ts), and
 * docs/domain/task.md says what they mean.
 *
 * Terms
 * -----
 * The code in this folder (reorder.ts, gtdnotes.ts and the moves) uses these:
 * - A task hierarchy is a top-level task with all of its nested subtasks. It
 *   always starts at a top-level task; a subtask is never its root.
 * - A subtree is any task with all of its descendants.
 * - A leaf task has no subtasks.
 *
 *     - [ ] test        top-level task, root of the task hierarchy
 *       - [ ] abc       subtask; abc + def is a subtree, not a task hierarchy
 *         - [ ] def     nested subtask, a leaf task
 *
 * How to use it
 * -------------
 * Finding tasks
 * - "Search tasks" (also a ribbon icon) lists every task in the task notes.
 *   The chips under the search field filter on the tags in "Task filter
 *   tags" (Mod+1…Mod+9); a task must carry every tag switched on. The chips
 *   in the row below filter on the level (Alt+Q/W/E for #p0, #p1, #p2), and
 *   those under it on the GTD note a task is in (Alt+1…Alt+4); with more
 *   than one on in either row, a task can have any of them. The tasks are listed in
 *   cards, one per note: the GTD notes first under their role ("today",
 *   "overview", "inbox", "someday"), then the other task notes by name. A
 *   subtask starts with an arrow, set in further the deeper it is nested. Mod+L, or a long press on
 *   the phone, ticks the highlighted task off or back on and writes straight
 *   to the note; a finished task is tinted green. Enter opens the task's
 *   line, Mod+Enter in a new tab.
 * - obsidian://ronald-tasks?query=bel&tags=thuis,p0&notes=today,inbox&done=true
 *   opens the same search from a link; every parameter is optional. A
 *   level among the tags switches on its chip in the level row.
 *
 * Working through tasks
 * - "Open task manager" (also a ribbon icon) opens a view that stays open:
 *   the tasks in the same cards, with the notes' headings, kept in step with
 *   the notes. Keys move, tag, edit and tick off the selected tasks, across
 *   all task notes; see manager/index.ts.
 * - obsidian://ronald-task-manager?query=bel&tags=p0&notes=today&heading=Werk
 *   opens it from a link, filtered; every parameter is optional.
 *
 * Adding tasks
 * - "New task" (also a ribbon icon) adds a task to the end of a GTD note,
 *   inbox unless another is picked: Alt+A/S/D/F, or a tap, picks today,
 *   overview, inbox or someday. The heading field after them (Alt+H) puts
 *   it at the end of a heading's section instead; picking a note empties
 *   it, picking a heading of another note picks that note. Run from the
 *   task manager, or with n there, it starts at the place of the focused
 *   (or one selected) task. Below the text are the levels (Alt+Q/W/E,
 *   at most one), the chips of "Task filter tags" (Mod+1…Mod+9), a field for
 *   other tags, an open project to link to (Alt+P goes there with the
 *   projects listed; Enter there adds the task, picking the highlighted
 *   project first), and an estimate in minutes. Enter adds the task and
 *   closes; Mod+Enter
 *   or the plus button adds it and clears the text for the next one. Run
 *   from the project manager, it fills in the project focused there (or the
 *   one selected).
 * - obsidian://ronald-new-task?text=Bel%20Jan&note=today&heading=Werk&tags=p0,werk&project=tuin&estimate=20
 *   opens the same modal filled in; every parameter is optional.
 *
 * Getting to the notes
 * - "Switch to GTD note" lists the GTD notes set in settings, without a
 *   search field: a, s, d, f go straight to today, overview, inbox, someday.
 * - "Open today" (and overview, inbox, someday), each also a ribbon icon,
 *   opens that GTD note. These and the switcher go to the tab already
 *   showing the note, or open it.
 * - "Open taken" opens every task note in its own tab.
 *
 * Tagging
 * - "Toggle #p0 tag" (and #p1, #p2) toggles a level on the selected list
 *   items, in place of any other level. "Insert tag at end of line" asks which tag,
 *   from "Tags to insert at end of line", and toggles it.
 * - "Remove #tag from all task notes" exists for each tag in "Tags to clear
 *   from task notes", for example to clear a tag at the end of the day.
 *   Changing that list needs a plugin reload.
 *
 * Moving tasks
 * - "Move line(s) to today" (and overview, inbox, someday) sends the selected
 *   list items, with their subtasks, to the end of that GTD note.
 * - "Move line(s) to heading" (in a note with headings) asks for a heading in
 *   the same note and moves the selected list items, with their subtasks, to
 *   the end of its section, which ends at the next heading of any level.
 *   Option/Alt with a home row key (A, S, D … L) picks one of the first nine
 *   headings; typing narrows the list. One undo puts them back.
 * - "Move tasks with a tag to top" (in a task note) asks for a tag and puts
 *   the tasks with it at the top of the note.
 * - "Move finished tasks to klaar" (in a task note) moves every closed task
 *   (done [x], cancelled [-]) with no open checkbox below it, wherever it sits
 *   in the note, to the end of the note "klaar", under a heading linking today's
 *   daily note. "Open klaar" opens that note.
 * - "Move open tasks to overview" (in the today note) clears today at the end
 *   of the day: every task with its subtasks, except the finished ones that
 *   are for klaar, goes to the end of overview under "## Uit vandaag" and a
 *   link to today's daily note.
 * - Undo after any of these moves, except "to top", puts the tasks back and
 *   takes them out of the note they went to again, whether it is pressed in
 *   the note they came from or in one they went to; redo moves them again.
 *
 * In the editor
 * - "Toggle checkbox status advanced" cycles a line through
 *   plain bullet → [ ] → [x] → [-] → plain bullet.
 * - A backslash and minutes at the end of a task's text is an estimate:
 *   "- [ ] Bel Jan \20 #thuis". In task notes it is coloured, and the status
 *   bar adds up the estimates of the open tasks. The status bar also counts
 *   the tasks in any note.
 *
 * Renaming the task folder or a GTD note updates the settings to match.
 *
 * Where the code is
 * -----------------
 * - settings.ts       the task settings and their part of the settings tab
 * - tasknotes.ts      task note badges, reading their tasks, keeping settings right
 *                     on rename, "Open taken"
 * - taskitems.ts      a task as the search shows it, and edits to its line
 * - search.ts         the task search
 * - taskfilter.ts     which tasks a query and the chips (tags, levels, notes)
 *                     let through, and the chip counts, for the task search
 *                     and the task manager
 * - taskorder.ts      the order of the task notes' cards, for both
 * - manager/          the task manager view
 * - gtdlist.ts        the GTD notes and their roles
 * - gtdnotes.ts       "Move line(s) to …" for each GTD note
 * - listblocks.ts     taking list items out with their subitems, for "Move line(s) to …"
 * - headingmodal.ts   "Move line(s) to heading" and the modal that asks which
 * - headingmove.ts    moving list items under a heading, for that
 * - gtdswitcher.ts    "Switch to GTD note" and "Open today" (and the others)
 * - sorttasks.ts      "Move tasks with a tag to top"
 * - reorder.ts        finding top-level tasks with their subtasks, for that and
 *                     for clearing today
 * - tags.ts           the tag commands
 * - taglines.ts       finding, adding and removing a tag on a line, for those
 * - levels.ts         the levels (#p0, #p1, #p2): a task's level, setting one
 * - deadkey.ts        undoing the accent Option+E starts on macOS, for the
 *                     Alt+Q/W/E of "Search tasks" and "New task"
 * - klaar.ts          the "klaar" note
 * - closedtasks.ts    which closed tasks go to klaar
 * - cleartoday.ts     "Move open tasks to overview"
 * - leftovers.ts      the open tasks to take out of today, for that
 * - dayheading.ts     the heading linking today's daily note that klaar and
 *                     overview add moved tasks under
 * - undomove.ts       a move as one undo step in every note it touched
 * - checkbox.ts       the checkbox cycle
 * - estimate/         time estimates
 * - newtask/          "New task" and obsidian://ronald-new-task
 * - projectlinks.ts   project links on a task line: finding, removing, adding
 * - taskcount.ts      the task count in the status bar
 * - urihandler.ts     obsidian://ronald-tasks
 *
 * Telling a task line, finding the task notes and reading their list items
 * with the tags and links they inherit live in shared/, because the project
 * search counts open tasks too. So do the tab history and the tab
 * helpers the GTD switcher uses, which the tab switcher in navigation/ shares.
 * Which notes are projects, and which of them are open, is for projects/ to
 * say: main.ts passes that in (`ProjectSource`) for the project field of
 * "New task" and the projects in the task manager.
 */

import type { Editor, TFile } from 'obsidian';

import type RonaldPlugin from '../main';
import { isTaskNote } from '../shared/tasknotes';
import type { TabRecency } from '../shared/tabrecency';
import { toggleCheckBoxAdvanced } from './checkbox';
import { moveOpenTasksToOverview } from './cleartoday';
import { registerEstimates } from './estimate';
import { GTD_NOTES, gtdNoteOf, registerGtdNoteCommands } from './gtdnotes';
import { goToGtdNote, showGtdSwitcher } from './gtdswitcher';
import { moveLinesToHeading } from './headingmodal';
import { moveFinishedTasksToKlaar, openKlaar } from './klaar';
import type { ProjectSource } from './projectlinks';
import { registerTaskManager } from './manager';
import { newTaskForProject, registerNewTask } from './newtask';
import { searchTasks } from './search';
import { moveTasksToTop } from './sorttasks';
import { LEVELS } from './levels';
import { insertTag, removeTagFromTaskNotes, toggleLevelTag } from './tags';
import { registerTaskCount } from './taskcount';
import { groupRank } from './taskorder';
import { openTaskNotes, registerTaskNoteRenames } from './tasknotes';
import { undoableMoves } from './undomove';
import { registerTasksUriHandler } from './urihandler';

/**
 * What the projects feature asks of the tasks feature, for the project
 * manager: opening "New task" with a project filled in, and how "Search
 * tasks" heads and orders a task note's card (the GTD notes first, with
 * their role and icon; then the others by name). main.ts passes it on.
 */
export function tasksForProjectsOf(
    plugin: RonaldPlugin,
    projects?: ProjectSource,
): {
    newTask: (project: TFile) => void;
    cardOf: (file: TFile) => { rank: number; title: string; gtd?: { id: string; icon: string } };
} {
    return {
        newTask: newTaskForProject(plugin, projects && (() => projects.open())),
        cardOf: (file) => {
            const note = gtdNoteOf(file, plugin.settings);
            return {
                rank: groupRank({ gtd: note?.id }),
                title: note?.name ?? file.basename,
                ...(note ? { gtd: { id: note.id, icon: note.icon } } : {}),
            };
        },
    };
}

/**
 * Register the task features. `recency` is the plugin's tab history, which the
 * GTD switcher and the "Open …" commands for the GTD notes use to find a tab
 * already showing the note.
 * `projects` tells the projects and the open ones, for the project field of
 * "New task" and the projects in the task manager; without it neither has
 * projects.
 */
export function registerTaskFeatures(
    plugin: RonaldPlugin,
    recency: TabRecency,
    projects?: ProjectSource,
): void {
    plugin.addCommand({
        id: 'open-klaar',
        name: 'Open klaar',
        icon: 'check-check',
        callback: () => openKlaar(plugin.app),
    });

    plugin.addRibbonIcon('check-check', 'Open klaar', () => openKlaar(plugin.app));

    // Each GTD note is the note set in settings, opened the way the GTD
    // switcher opens it, so both always land on the same note.
    for (const note of GTD_NOTES) {
        const open = () => void goToGtdNote(plugin.app, plugin.settings, recency, note.id);
        plugin.addCommand({
            id: `open-${note.id}`,
            name: `Open ${note.name}`,
            icon: note.icon,
            callback: open,
        });
        plugin.addRibbonIcon(note.icon, `Open ${note.name}`, open);
    }

    plugin.addCommand({
        id: 'open-taken',
        name: 'Open taken',
        icon: 'list-checks',
        callback: () => openTaskNotes(plugin.app, plugin.settings.taskFolder),
    });

    // A level replaces the other levels on the line; see levels.ts.
    for (const { tag } of LEVELS) {
        plugin.addCommand({
            id: `toggle-${tag}-tag`,
            name: `Toggle #${tag} tag`,
            icon: 'hash',
            editorCallback: (editor: Editor) => toggleLevelTag(editor, tag),
        });
    }

    // One command per tag rather than one command that asks which tag: this
    // way each can carry its own hotkey. Reading the list at load means an
    // added tag needs a reload, which the setting's description says.
    for (const tag of plugin.settings.clearTags) {
        if (tag.length === 0) continue;
        plugin.addCommand({
            id: `remove-${tag}-tag-from-taken-notes`,
            name: `Remove #${tag} tag from all task notes`,
            icon: 'eraser',
            callback: () =>
                void removeTagFromTaskNotes(plugin.app, plugin.settings.taskFolder, tag),
        });
    }

    plugin.addCommand({
        id: 'move-tagged-tasks-to-top',
        name: 'Move tasks with a tag to top',
        icon: 'arrow-up-to-line',
        // Only offered in task notes.
        editorCheckCallback: (checking, editor, ctx) => {
            if (!ctx.file || !isTaskNote(plugin.app, ctx.file, plugin.settings.taskFolder)) return false;
            if (!checking) void moveTasksToTop(plugin.app, ctx.file, editor);
            return true;
        },
    });

    plugin.addCommand({
        id: 'move-open-tasks-to-overview',
        name: 'Move open tasks to overview',
        icon: 'sunset',
        // Only offered in the today note, and only while overview is another
        // note that exists; both read from settings each time.
        editorCheckCallback: (checking, editor, ctx) => {
            const { todayNote, overviewNote } = plugin.settings;
            const overview = plugin.app.vault.getFileByPath(overviewNote);
            if (!ctx.file || ctx.file.path !== todayNote || !overview || overview === ctx.file) {
                return false;
            }
            if (!checking) {
                void moveOpenTasksToOverview(plugin.app, ctx.file, editor, overview);
            }
            return true;
        },
    });

    registerGtdNoteCommands(plugin);

    plugin.addCommand({
        id: 'move-lines-to-heading',
        name: 'Move line(s) to heading',
        icon: 'heading',
        // Only offered in a note with headings.
        editorCheckCallback: (checking, editor, ctx) => {
            if (!ctx.file || !plugin.app.metadataCache.getFileCache(ctx.file)?.headings?.length) {
                return false;
            }
            if (!checking) void moveLinesToHeading(plugin.app, ctx.file, editor);
            return true;
        },
    });

    registerTaskNoteRenames(plugin);
    plugin.registerEditorExtension(undoableMoves());

    plugin.addCommand({
        id: 'toggle-checkbox-advanced',
        name: 'Toggle checkbox status advanced',
        icon: 'square-check-big',
        editorCallback: (editor: Editor) => toggleCheckBoxAdvanced(editor),
    });

    plugin.addCommand({
        id: 'move-finished-tasks-to-klaar',
        name: 'Move finished tasks to "klaar"',
        icon: 'check-check',
        // Only offered in task notes: elsewhere a checkbox isn't a task, and
        // in a project note it is a milestone.
        editorCheckCallback: (checking, _editor, ctx) => {
            if (!ctx.file || !isTaskNote(plugin.app, ctx.file, plugin.settings.taskFolder)) return false;
            if (!checking) void moveFinishedTasksToKlaar(plugin.app);
            return true;
        },
    });

    plugin.addCommand({
        id: 'insert-tag',
        name: 'Insert tag at end of line',
        icon: 'tag',
        editorCallback: (editor: Editor) =>
            insertTag(plugin.app, editor, plugin.settings.insertTags),
    });

    // The settings are read when the search opens rather than captured, so a
    // tag added in settings reaches the next search without a reload.
    plugin.addCommand({
        id: 'search-tasks',
        name: 'Search tasks',
        icon: 'list-checks',
        callback: () => void searchTasks(plugin.app, plugin.settings),
    });

    plugin.addRibbonIcon('list-checks', 'Search tasks', () =>
        void searchTasks(plugin.app, plugin.settings),
    );

    plugin.addCommand({
        id: 'switch-to-gtd-note',
        // eslint-disable-next-line obsidianmd/ui/sentence-case -- GTD is an acronym
        name: 'Switch to GTD note',
        icon: 'list-todo',
        callback: () => showGtdSwitcher(plugin.app, plugin.settings, recency),
    });

    registerTasksUriHandler(plugin, () => plugin.settings);
    registerNewTask(plugin, projects);
    registerTaskManager(plugin, recency, projects);

    registerTaskCount(plugin);
    registerEstimates(plugin);
}
