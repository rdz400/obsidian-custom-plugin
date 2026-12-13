/**
 * Projects
 * ========
 *
 * A project is a note with `type: project` in its frontmatter and a `status`:
 * actief, backlog, wachten, misschien, klaar or geannuleerd. The statuses are
 * domain knowledge, fixed in statuses.ts and described in
 * docs/domain/project.md, not a setting. A project is open until its status
 * is klaar or geannuleerd. Closing a project sets `eind` to today (between
 * two closed statuses it keeps its date); an open status removes it. Other
 * notes say which project they belong to in a `project` frontmatter list of
 * links.
 *
 * How to use it
 * -------------
 * - "Open project manager" (also a ribbon icon) opens a view with the open
 *   projects in a card per status, each with its milestones reached/total
 *   and its open tasks, and a cue when it is out of step (`eind` set on an
 *   open project, or a status not in the list). It opens with the chips
 *   actief and backlog on, and keeps its search and chips on restart. Keys:
 *   a, s, d, f toggle the chips of actief, backlog, wachten and misschien;
 *   Shift+a…h set actief, backlog, wachten, misschien, klaar, geannuleerd
 *   on the selected projects or the focused one (a closed one leaves the
 *   view); n makes a new project, in 1-projecten, named YYMMDD-name, with
 *   the template's frontmatter and status backlog; t shows the focused
 *   project's open tasks, as hierarchies in a card per task note (without
 *   the link to the project); m shows its milestones, without its name
 *   above them; the tasks' "New task", run while the view is active, has
 *   the focused project filled in; Mod+Z undoes the last status change; ? shows every key in
 *   an overlay. Focus, selection (Shift+↓/↑ and Shift+click extending it),
 *   opening and the phone's taps, long press and floating bar work as in
 *   the task manager. See
 *   docs/specs/projectmanager.md.
 * - "Search projects" (also a ribbon icon) lists the projects, closed ones
 *   too (behind their chips), in a card per status under a heading with its pill, in the order of
 *   the statuses, each with how many open tasks link to it. A task counts for
 *   a project when it, or a list item it hangs under, links to the project,
 *   also with a display text ([[project|tekst]]) or as a path. The chips
 *   filter on status and on whether a project has open tasks; while no
 *   status chip is on, closed projects are left out. Enter opens the
 *   project, Mod+Enter in a new tab, and Alt+Enter copies a link to it and
 *   inserts it at the cursor.
 * - "Search project milestones" shows the milestones written in the project
 *   notes themselves: the tasks there, which stand for a project's outcomes
 *   rather than small tasks, each with its subtasks, rendered as they read
 *   there, under a heading per project with its name and status. Projects
 *   come in the order of the project search. The status chips (Mod+1…Mod+9)
 *   filter on the project's status as in the project search; "open" (Alt+1),
 *   on when the search opens, hides finished milestones, and finished
 *   subtasks under an open one. Typing narrows on the project's name and the
 *   milestone's text. Enter opens the project at the milestone, Mod+Enter in
 *   a new tab; a click on a link in a milestone follows it.
 * - obsidian://ronald-projects?query=tuin&status=actief,wachten&tasks=met
 *   opens the same search from a link; tasks=zonder shows projects without
 *   open tasks. Every parameter is optional.
 * - "Open projecten" (also a ribbon icon) opens the projects base,
 *   0-werkruimte/bases/projecten.base.
 * - "Add project to frontmatter" adds a link to an open project to the note's
 *   `project` list; it doesn't offer the project template. `openProjects`
 *   lists those open projects; main.ts hands it to the tasks feature
 *   (`projectSourceOf`), whose "New task" links a task to one, and whose task
 *   manager shows, sets and filters on a task's project.
 * - "Set project status in frontmatter" sets `status`, and `eind` by the
 *   rule above.
 * - "Move "project" notes to 1-projecten folder" moves the project notes in
 *   0-inbox to 1-projecten.
 *
 * The open task counts read the task notes (in the task folder from the task
 * settings, with `type: taken`). A status pill's colour comes from
 * `.ronald-project-status-<status>` in `styles.css`.
 *
 * Where the code is
 * -----------------
 * - manager/         the project manager; its index.ts lists its files
 * - search.ts        the project search and its task counts
 * - taskcounts.ts    how many open tasks in a task note link to each project
 * - taskmodal.ts     the search through the milestones in the project notes,
 *                    and the milestones of one project (the manager's m)
 * - hierarchymodal.ts what that modal and the manager's open tasks (t)
 *                    share: task hierarchies rendered in a card per note
 * - projecttasks.ts  finding those milestones in a note, counting them, and
 *                    leaving out finished ones
 * - commands.ts      the other project commands, and `openProjects`
 * - projectnote.ts   what makes a note a project: `type: project`, in any folder
 * - statuses.ts      the statuses, which ones close a project, and the rule for `eind`
 * - urihandler.ts    obsidian://ronald-projects
 */

import type { TFile } from 'obsidian';

import type RonaldPlugin from '../main';
import type { TabRecency } from '../shared/tabrecency';
import {
    addProjectToFrontmatter,
    moveProjectNotesToFolder,
    openProjects,
    openProjectsBase,
    setStatusInFrontmatter,
} from './commands';
import { registerProjectManager } from './manager';
import { ProjectManagerView, type TasksForProjects } from './manager/view';
import { projectNoteMatcher } from './projectnote';
import { searchProjects } from './search';
import { searchProjectTasks } from './taskmodal';
import { registerProjectsUriHandler } from './urihandler';

/**
 * What other features ask about projects: the open ones, read each time,
 * which they offer to link to; whether a note is a project at all, open or
 * closed; and the project the project manager is on, while it is the
 * active view, which "New task" fills in. Passed on by main.ts, since no feature
 * imports another.
 */
export function projectSourceOf(plugin: RonaldPlugin): {
    open: () => TFile[];
    isProject: (file: TFile) => boolean;
    current: () => TFile | undefined;
} {
    return {
        open: () => openProjects(plugin.app),
        isProject: (file) => projectNoteMatcher(plugin.app)(file),
        current: () => plugin.app.workspace.getActiveViewOfType(ProjectManagerView)?.currentProject(),
    };
}

/**
 * Register the project features. `recency` is the plugin's tab history, where
 * the project manager opens a project; `tasks` is what the project manager
 * asks of the tasks feature ("New task" with a project filled in, and how a
 * task note's card is headed), which main.ts passes on.
 */
export function registerProjectFeatures(
    plugin: RonaldPlugin,
    recency: TabRecency,
    tasks?: TasksForProjects,
): void {
    registerProjectManager(plugin, recency, tasks);

    plugin.addCommand({
        id: 'open-projecten',
        name: 'Open projecten',
        icon: 'folder-open',
        callback: () => openProjectsBase(plugin.app),
    });

    plugin.addRibbonIcon('folder-open', 'Open projecten', () => openProjectsBase(plugin.app));

    plugin.addCommand({
        id: 'move-project-notes-to-folder',
        name: 'Move "project" notes to 1-projecten folder',
        icon: 'folder-input',
        callback: () => moveProjectNotesToFolder(plugin.app),
    });

    plugin.addCommand({
        id: 'add-project-to-frontmatter',
        name: 'Add project to frontmatter',
        icon: 'folder-plus',
        callback: () => addProjectToFrontmatter(plugin.app),
    });

    plugin.addCommand({
        id: 'set-status-in-frontmatter',
        name: 'Set project status in frontmatter',
        icon: 'circle-dot',
        callback: () => setStatusInFrontmatter(plugin.app),
    });

    const search = () => searchProjects(plugin.app, plugin.settings.taskFolder);

    plugin.addCommand({
        id: 'search-projects',
        name: 'Search projects',
        icon: 'search',
        callback: () => void search(),
    });

    plugin.addRibbonIcon('search', 'Search projects', () => void search());

    plugin.addCommand({
        id: 'search-project-milestones',
        name: 'Search project milestones',
        icon: 'list-checks',
        callback: () => void searchProjectTasks(plugin.app),
    });

    registerProjectsUriHandler(plugin, () => plugin.settings.taskFolder);
}
