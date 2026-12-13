import { type App, Notice, setIcon, type TFile } from 'obsidian';

import { matchesQuery } from '../../shared/bullets';
import { collectTaskNotes } from '../../shared/tasknotes';
import { HierarchyModal, type OpenAt, type ShownHierarchy } from '../hierarchymodal';
import { openTaskHierarchies } from './opentasks';

/**
 * How "Search tasks" heads and orders a task note's card: the GTD notes
 * first, by their role, with its icon; then the others by name. The tasks
 * feature knows which notes those are, so main.ts hands it over.
 */
export interface TaskNoteCard {
    /** Lower comes first; notes of the same rank go by title. */
    rank: number;
    title: string;
    /** The GTD note's id (`today`), which colours the title, and its icon. */
    gtd?: { id: string; icon: string };
}

/** Gives a task note's card; without the tasks feature, its name. */
export type TaskNoteCardOf = (file: TFile) => TaskNoteCard;

const BY_NAME: TaskNoteCardOf = (file) => ({ rank: 0, title: file.basename });

/** An open task hierarchy of the project, in a task note. */
interface ProjectTask extends ShownHierarchy {
    markdown: string;
    card: TaskNoteCard;
}

/**
 * The open tasks in the task notes that belong to `project`, as hierarchies
 * (`openTaskHierarchies`): the notes in the order of their cards, each
 * note's tasks in the order they are written.
 */
async function collectOpenTasks(
    app: App,
    project: TFile,
    taskFolder: string,
    cardOf: TaskNoteCardOf,
): Promise<ProjectTask[]> {
    const notes = collectTaskNotes(app, taskFolder)
        .map((file) => ({ file, card: cardOf(file) }))
        .sort(
            (a, b) =>
                a.card.rank - b.card.rank ||
                a.card.title.localeCompare(b.card.title) ||
                a.file.path.localeCompare(b.file.path),
        );

    const tasks: ProjectTask[] = [];
    for (const { file, card } of notes) {
        const listItems = app.metadataCache.getFileCache(file)?.listItems ?? [];
        if (listItems.length === 0) continue;
        const lines = (await app.vault.cachedRead(file)).split('\n');
        const isProject = (target: string) =>
            app.metadataCache.getFirstLinkpathDest(target, file.path)?.path === project.path;
        for (const { line, markdown } of openTaskHierarchies(lines, listItems, isProject)) {
            tasks.push({ file, line, markdown, card });
        }
    }
    return tasks;
}

/**
 * The open tasks of one project, as the project manager's Shift+T shows
 * them: in a card per task note, headed as in "Search tasks", without chips
 * and without the project's name, which the manager shows. Typing narrows on
 * the tasks' text. It shows the notes as they were when it opened.
 */
class OpenTasksModal extends HierarchyModal<ProjectTask> {
    constructor(
        app: App,
        private readonly tasks: readonly ProjectTask[],
        open: OpenAt,
    ) {
        super(app, open);
        this.emptyStateText = 'No matching tasks';
        this.setPlaceholder('Search open tasks…');
    }

    protected matching(query: string): ProjectTask[] {
        return this.tasks.filter((task) => matchesQuery(task.markdown, query));
    }

    protected markdownOf(task: ProjectTask): string {
        return task.markdown;
    }

    /** The task note's title, with the classes "Search tasks" uses for it. */
    protected heading(task: ProjectTask): HTMLElement {
        const { title, gtd } = task.card;
        const heading = createDiv({ cls: 'ronald-task-group' });
        if (gtd) {
            heading.dataset.gtd = gtd.id;
            setIcon(heading.createSpan({ cls: 'ronald-task-group-icon' }), gtd.icon);
        }
        heading.createSpan({ cls: 'ronald-task-group-name', text: title });
        return heading;
    }
}

/** Show the open tasks of `project`, or a notice when it has none; `open` opens a task's note. */
export async function showOpenTasks(
    app: App,
    project: TFile,
    taskFolder: string,
    open: OpenAt,
    cardOf: TaskNoteCardOf = BY_NAME,
): Promise<void> {
    const tasks = await collectOpenTasks(app, project, taskFolder, cardOf);
    if (tasks.length === 0) {
        new Notice(`No open tasks in ${project.basename}`);
        return;
    }
    new OpenTasksModal(app, tasks, open).open();
}
