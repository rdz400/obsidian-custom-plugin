/**
 * Projects
 * ========
 *
 * A project is a note with `type: project` in its frontmatter and a `status`
 * from the settings: actief, backlog, misschien, wachten, klaar or geannuleerd
 * by default. A project is open until its status is one that closes it, klaar
 * or geannuleerd by default. Other notes say which project they belong to in
 * a `project` frontmatter list of links.
 *
 * How to use it
 * -------------
 * - "Search projects" (also a ribbon icon) lists the projects, closed ones
 *   too, in a card per status under a heading with its pill, in the order of
 *   the statuses in the settings, each with how many open tasks link to it. A task counts for a project when it,
 *   or a list item it hangs under, links to the project, also with a display
 *   text ([[project|tekst]]) or as a path. The chips filter on status and on
 *   whether a project has open tasks; a status set to hidden only shows while
 *   its chip is on. Enter opens the project, Mod+Enter in a new tab, and
 *   Alt+Enter copies a link to it and inserts it at the cursor.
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
 * - "Set project status in frontmatter" sets `status` to one from the
 *   settings; a status that closes the project also sets `eind` to today, and
 *   another status clears it.
 * - "Move "project" notes to 1-projecten folder" moves the project notes in
 *   0-inbox to 1-projecten.
 *
 * The open task counts read the task notes (in the task folder from the task
 * settings, with `type: taken`).
 *
 * Settings → Plugin van Ronald → "Project statuses" lists the statuses, in
 * the order the picker, the search chips (Mod+1…Mod+9) and the search results
 * follow. Each has an icon for its pill in the search and two switches:
 * closes the project (sets `eind`, left out of the link pickers) and hidden
 * in search (left out until its chip is on). A pill's colour comes from
 * `.ronald-project-status-<status>` in `styles.css`.
 *
 * Where the code is
 * -----------------
 * - search.ts        the project search and its task counts
 * - taskmodal.ts     the search through the milestones in the project notes
 * - projecttasks.ts  finding those tasks in a note, and leaving out finished ones
 * - commands.ts      the other project commands, and `openProjects`
 * - projectnote.ts   what makes a note a project: `type: project`, in any folder
 * - statuses.ts      the statuses and which ones close a project or are hidden
 * - settings.ts      the "Project statuses" setting
 * - urihandler.ts    obsidian://ronald-projects
 */

import type { TFile } from 'obsidian';

import type RonaldPlugin from '../main';
import {
    addProjectToFrontmatter,
    moveProjectNotesToFolder,
    openProjects,
    openProjectsBase,
    setStatusInFrontmatter,
} from './commands';
import { projectNoteMatcher } from './projectnote';
import { searchProjects } from './search';
import { searchProjectTasks } from './taskmodal';
import { registerProjectsUriHandler } from './urihandler';

/**
 * What other features ask about projects: the open ones, read with the
 * settings each time, which they offer to link to; and whether a note is a
 * project at all, open or closed. Passed on by main.ts, since no feature
 * imports another.
 */
export function projectSourceOf(plugin: RonaldPlugin): {
    open: () => TFile[];
    isProject: (file: TFile) => boolean;
} {
    return {
        open: () => openProjects(plugin.app, plugin.settings.projectStatuses),
        isProject: (file) => projectNoteMatcher(plugin.app)(file),
    };
}

/** Register the project features. */
export function registerProjectFeatures(plugin: RonaldPlugin): void {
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
        callback: () => addProjectToFrontmatter(plugin.app, plugin.settings.projectStatuses),
    });

    plugin.addCommand({
        id: 'set-status-in-frontmatter',
        name: 'Set project status in frontmatter',
        icon: 'circle-dot',
        callback: () => setStatusInFrontmatter(plugin.app, plugin.settings.projectStatuses),
    });

    const search = () =>
        searchProjects(plugin.app, plugin.settings.taskFolder, plugin.settings.projectStatuses);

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
        callback: () => void searchProjectTasks(plugin.app, plugin.settings.projectStatuses),
    });

    registerProjectsUriHandler(
        plugin,
        () => plugin.settings.taskFolder,
        () => plugin.settings.projectStatuses,
    );
}
