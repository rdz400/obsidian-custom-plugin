/**
 * Project manager
 * ===============
 *
 * A view that lists the open projects in a card per status, as the task
 * manager lists tasks, kept in step with the notes, with single keys to set
 * a status, make a project, add a task to one and see its milestones. The
 * spec is docs/specs/projectmanager.md; how to use it is in the overview of
 * projects/index.ts.
 *
 * The view keeps nothing of its own: it draws the project notes as the
 * metadata cache has them, and the open-task counts it keeps per task note,
 * recounting a task note when it changes. A status change goes through
 * `processFrontMatter` on the note as it is now; the row moves once
 * Obsidian has read the note again.
 *
 * Where the code is
 * -----------------
 * - view.ts             the view: layout, state, drawing, focus and selection, wiring
 * - header.ts           the search field and the status chips, and what is kept of them
 * - keys.ts             the keys, and what the keys overlay (?) lists
 * - rows.ts             the open projects, their cards, the filter, chip counts, drift
 * - render.ts           the DOM of the cards and rows
 * - counts.ts           the open-task counts, per task note
 * - statusedit.ts       a status change on the frontmatter, and taking it back
 * - writes.ts           writing a status to the notes, and undo
 * - newproject.ts       a new project's path and content
 * - newprojectmodal.ts  asking for its name, and making the note
 *
 * From shared/ui/, as the task manager uses them: the focus and selection,
 * the row list and the selection count, clicks and the long press, the
 * floating bar, the keys' helpers and the keys overlay, opening a note and
 * catching up on typing not saved yet.
 */

import type { App } from 'obsidian';

import type RonaldPlugin from '../../main';
import type { TabRecency } from '../../shared/tabrecency';
import { type NewTaskFor, PROJECT_MANAGER_VIEW, ProjectManagerView } from './view';

/** Show the project manager, or open one in a new tab when none is open. */
async function openProjectManager(app: App): Promise<void> {
    let leaf = app.workspace.getLeavesOfType(PROJECT_MANAGER_VIEW)[0];
    if (!leaf) {
        leaf = app.workspace.getLeaf('tab');
        await leaf.setViewState({ type: PROJECT_MANAGER_VIEW, active: true });
    }
    await app.workspace.revealLeaf(leaf);
    app.workspace.setActiveLeaf(leaf, { focus: true });
    if (leaf.view instanceof ProjectManagerView) leaf.view.focusList();
}

/**
 * Register the project manager view, its command and its ribbon icon.
 * `recency` is the plugin's tab history, which tells the tab used last,
 * where a project opens. `newTaskFor` opens "New task" for a project; without
 * it `t` does nothing.
 */
export function registerProjectManager(plugin: RonaldPlugin, recency: TabRecency, newTaskFor?: NewTaskFor): void {
    plugin.registerView(PROJECT_MANAGER_VIEW, (leaf) => new ProjectManagerView(leaf, plugin, recency, newTaskFor));

    plugin.addCommand({
        id: 'open-project-manager',
        name: 'Open project manager',
        icon: 'folder-kanban',
        callback: () => void openProjectManager(plugin.app),
    });

    plugin.addRibbonIcon('folder-kanban', 'Open project manager', () => void openProjectManager(plugin.app));
}
