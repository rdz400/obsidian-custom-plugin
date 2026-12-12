import { App, Component, Notice, SuggestModal, TFile } from 'obsidian';

import { bulletMarkdown, matchesQuery } from '../shared/bullets';
import { FilterBar } from '../shared/ui/filterbar';
import { openFileFromSearch, registerNewTabEnter } from '../shared/ui/openfile';
import { renderBullet } from '../shared/ui/renderedbullet';
import { projectNoteMatcher } from './projectnote';
import { OPEN_TASKS, TASK_CHIPS, openTaskMarkdown, taskHierarchies } from './projecttasks';
import { renderStatusPill, statusFilters } from './search';
import { isOpenStatus, statusRank } from './statuses';

/** How many tasks the list shows; typing or a chip narrows it to the rest. */
const MAX_RESULTS = 100;

/** A task hierarchy in a project note, with the project. */
export interface ProjectTask {
    file: TFile;
    /** The project's `status`; '' when it has none. */
    status: string;
    /** Where the top-level task is. */
    line: number;
    /** The top-level task is ticked off. */
    done: boolean;
    /** The task with all that hangs under it, moved left. */
    markdown: string;
    /** The same without the finished tasks in it. */
    openMarkdown: string;
}

/**
 * The tasks in every project note, closed projects too, or in `only`: the
 * projects in the order of their statuses, then by name, as in the project
 * search; each project's tasks in the order they are written.
 */
export async function collectProjectTasks(app: App, only?: TFile): Promise<ProjectTask[]> {
    const projects = (only ? [only] : app.vault.getMarkdownFiles().filter(projectNoteMatcher(app)))
        .map((file) => {
            const status: unknown = app.metadataCache.getFileCache(file)?.frontmatter?.status;
            return { file, status: typeof status === 'string' ? status : '' };
        })
        .sort(
            (a, b) =>
                statusRank(a.status) - statusRank(b.status) ||
                a.file.basename.localeCompare(b.file.basename),
        );

    const tasks: ProjectTask[] = [];
    for (const { file, status } of projects) {
        const listItems = app.metadataCache.getFileCache(file)?.listItems ?? [];
        const hierarchies = taskHierarchies(listItems);
        if (hierarchies.length === 0) continue;

        const lines = (await app.vault.cachedRead(file)).split('\n');
        for (const hierarchy of hierarchies) {
            tasks.push({
                file,
                status,
                line: hierarchy.line,
                done: hierarchy.done,
                markdown: bulletMarkdown(lines, hierarchy),
                openMarkdown: openTaskMarkdown(lines, listItems, hierarchy),
            });
        }
    }
    return tasks;
}

/**
 * Search the milestones in the project notes: the task hierarchies written
 * there, which stand for a project's outcomes rather than small tasks. They
 * are shown as they read in the note.
 *
 * Each project's milestones come under a heading with its name and status.
 * The status chips are on Mod+1…9 as in the project search, "open" on Alt+1;
 * "open" is on when the modal opens, so finished milestones stay out of sight
 * until it is switched off. Enter or a click opens the project at the task, Mod+Enter in a new
 * tab; a click on a link in a task follows that link instead.
 */
export class ProjectTasksModal extends SuggestModal<ProjectTask> {
    private readonly tasks: readonly ProjectTask[];
    private readonly statusBar: FilterBar;
    private readonly taskBar: FilterBar;
    /** Owns what the markdown renderer sets up; unloaded with the modal. */
    private readonly component = new Component();
    /** Each task's rendered markdown, with and without its finished tasks. */
    private readonly rendered = new Map<string, HTMLElement>();
    /** The tasks in the current list that get their project's heading above them. */
    private projectOpeners: ReadonlySet<ProjectTask> = new Set();
    /** The tasks in the current list that close their project's card. */
    private projectClosers: ReadonlySet<ProjectTask> = new Set();

    /** The milestones of one project, as the project manager shows them: no status chips, no heading. */
    private readonly single: boolean;

    constructor(app: App, tasks: readonly ProjectTask[], single = false) {
        super(app);
        this.tasks = tasks;
        this.single = single;
        this.limit = MAX_RESULTS;
        this.emptyStateText = 'No matching milestones';
        this.setPlaceholder('Search project milestones…');
        this.modalEl.addClass('ronald-project-task-search');
        registerNewTabEnter(this);

        this.statusBar = new FilterBar({
            chips: single ? [] : statusFilters(),
            onChange: () => this.rerunSearch(),
        });
        this.taskBar = new FilterBar({
            chips: TASK_CHIPS,
            onChange: () => this.rerunSearch(),
            // Its own modifier, so both rows can number their chips from 1.
            modifier: 'alt',
        });
        this.mountFilters();

        // On before the modal is on screen, so the first list already leaves
        // out the finished milestones.
        this.taskBar.toggle(OPEN_TASKS);
        this.setCounts('');
    }

    /**
     * Place both chip rows below the search field and listen for their
     * shortcuts: on the modal so they work wherever focus sits, in the capture
     * phase so Obsidian's own Mod+digit bindings never see a press meant for a
     * chip.
     */
    private mountFilters(): void {
        const bars = this.single ? [this.taskBar] : [this.statusBar, this.taskBar];
        this.inputEl.parentElement?.after(...bars.map((bar) => bar.el));

        this.modalEl.addEventListener(
            'keydown',
            (event) => {
                if (!bars.some((bar) => bar.handleKeyDown(event))) return;
                event.preventDefault();
                event.stopPropagation();
            },
            { capture: true },
        );
    }

    /** Re-run the query after a chip changed; see the project search. */
    private rerunSearch(): void {
        (this as unknown as { onInput(): void }).onInput();
    }

    onOpen(): void {
        this.component.load();
        void super.onOpen();
    }

    onClose(): void {
        super.onClose();
        this.component.unload();
    }

    private get hidesDone(): boolean {
        return this.taskBar.activeValues.has(OPEN_TASKS);
    }

    /** The markdown shown for a task: without its finished tasks while "open" is on. */
    private markdownOf(task: ProjectTask): string {
        return this.hidesDone ? task.openMarkdown : task.markdown;
    }

    private matchesText(task: ProjectTask, query: string): boolean {
        return matchesQuery(`${task.file.basename}\n${this.markdownOf(task)}`, query);
    }

    /**
     * True when the project's status is one of `wanted`; while none is, every
     * open status, as in the project search.
     */
    private matchesStatus(task: ProjectTask, wanted: ReadonlySet<string>): boolean {
        if (wanted.size === 0) return isOpenStatus(task.status);
        return wanted.has(task.status);
    }

    private matchesTasks(task: ProjectTask, wanted: ReadonlySet<string>): boolean {
        return !(wanted.has(OPEN_TASKS) && task.done);
    }

    getSuggestions(query: string): ProjectTask[] {
        const results = this.tasks
            .filter(
                (task) =>
                    this.matchesStatus(task, this.statusBar.activeValues) &&
                    this.matchesTasks(task, this.taskBar.activeValues) &&
                    this.matchesText(task, query),
            )
            .slice(0, MAX_RESULTS);

        this.setCounts(query);
        this.projectOpeners = new Set(
            results.filter((task, index) => results[index - 1]?.file !== task.file),
        );
        this.projectClosers = new Set(
            results.filter((task, index) => results[index + 1]?.file !== task.file),
        );
        return results;
    }

    /**
     * How many tasks each chip would show, given the query and the chips of
     * the other row. Within a row a chip counts its own tasks alone.
     */
    private setCounts(query: string): void {
        const matching = this.tasks.filter((task) => this.matchesText(task, query));

        const statusCounts = new Map<string, number>();
        for (const task of matching) {
            if (!this.matchesTasks(task, this.taskBar.activeValues)) continue;
            statusCounts.set(task.status, (statusCounts.get(task.status) ?? 0) + 1);
        }
        this.statusBar.setCounts(statusCounts);

        const ofStatus = matching.filter((task) =>
            this.matchesStatus(task, this.statusBar.activeValues),
        );
        this.taskBar.setCounts(
            new Map(
                TASK_CHIPS.map(({ value }) => [
                    value,
                    ofStatus.filter((task) => this.matchesTasks(task, new Set([value]))).length,
                ]),
            ),
        );
    }

    renderSuggestion(task: ProjectTask, el: HTMLElement): void {
        // A project's tasks form one card, as the notes do in the bullets search.
        el.addClass('ronald-project-task');
        if (this.projectOpeners.has(task)) {
            // One project's milestones need no heading: the manager shows whose they are.
            if (!this.single) this.renderProjectHeading(task, el);
            el.addClass('is-first-of-note');
        }
        if (this.projectClosers.has(task)) el.addClass('is-last-of-note');
        el.appendChild(this.renderedMarkdown(task));
    }

    /**
     * Head a project's tasks with its name and status. It goes in front of the
     * row rather than in it, so it isn't part of what gets selected.
     */
    private renderProjectHeading(task: ProjectTask, row: HTMLElement): void {
        const heading = createDiv({ cls: 'ronald-project-task-heading' });
        heading.createSpan({ cls: 'ronald-project-task-name', text: task.file.basename });
        renderStatusPill(heading, task.status);
        row.insertAdjacentElement('beforebegin', heading);
    }

    /**
     * The task's markdown, rendered the first time it is shown, once with and
     * once without its finished tasks. Rendering is the slow part, so the
     * result is kept and moved into the row whenever the list is drawn again.
     */
    private renderedMarkdown(task: ProjectTask): HTMLElement {
        const markdown = this.markdownOf(task);
        const key = `${task.file.path}:${task.line}:${markdown === task.markdown ? 'all' : 'open'}`;
        const existing = this.rendered.get(key);
        if (existing) return existing;

        // A click on a link in the task follows it; on a tag, it chooses the task.
        const { el } = renderBullet(
            this,
            markdown,
            task.file.path,
            this.component,
            'ronald-project-task-content',
            (event) => this.selectSuggestion(task, event),
        );
        this.rendered.set(key, el);
        return el;
    }

    onChooseSuggestion(task: ProjectTask, event: MouseEvent | KeyboardEvent): void {
        const { line } = task;
        openFileFromSearch(this.app, task.file, event, {
            eState: { line, cursor: { from: { line, ch: 0 } } },
        });
    }
}

/** Show the milestones in the project notes. */
export async function searchProjectTasks(app: App): Promise<void> {
    const tasks = await collectProjectTasks(app);
    if (tasks.length === 0) {
        new Notice('No milestones in project notes');
        return;
    }
    new ProjectTasksModal(app, tasks).open();
}

/** Show the milestones of one project, without the status chips and the project's heading. */
export async function showMilestones(app: App, project: TFile): Promise<void> {
    const tasks = await collectProjectTasks(app, project);
    if (tasks.length === 0) {
        new Notice(`No milestones in ${project.basename}`);
        return;
    }
    new ProjectTasksModal(app, tasks, true).open();
}
