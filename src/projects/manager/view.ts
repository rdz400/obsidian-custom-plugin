import { ItemView, Menu, Platform, type TFile, type ViewStateResult, type WorkspaceLeaf } from 'obsidian';

import type RonaldPlugin from '../../main';
import type { TabRecency } from '../../shared/tabrecency';
import { isTaskNote } from '../../shared/tasknotes';
import { wireCatchUp } from '../../shared/ui/catchup';
import { FloatingBar } from '../../shared/ui/floatingbar';
import { KeyHelpModal } from '../../shared/ui/keyhelp';
import { openNoteAt } from '../../shared/ui/opennote';
import { renderSelectionCount, RowList } from '../../shared/ui/rowlist';
import { wireClicks, wireFocusDismiss, wireLongPress } from '../../shared/ui/rowpointer';
import { Selection } from '../../shared/ui/selection';
import { PROJECT_TYPE, projectNoteMatcher } from '../projectnote';
import { milestoneCount } from '../projecttasks';
import { PROJECT_STATUSES, type ProjectStatus } from '../statuses';
import { showMilestones } from '../taskmodal';
import { TaskCountStore } from './counts';
import { managerState, ProjectHeader, type ProjectManagerState } from './header';
import { projectManagerKeys, projectManagerScope } from './keys';
import { NewProjectModal } from './newprojectmodal';
import { showOpenTasks, type TaskNoteCardOf } from './opentasksmodal';
import { PROJECT_ROW, renderCards, renderEmpty } from './render';
import { buildCards, chipCounts, openRows, type ProjectInput, type ProjectRow } from './rows';
import { setStatus, StatusUndo, undoStatus } from './writes';

export const PROJECT_MANAGER_VIEW = 'ronald-project-manager';

/** How long after the last change the list is drawn, so a burst draws once. */
const RENDER_DELAY_MS = 50;

/** What the project manager asks of the tasks feature; main.ts passes it in. */
export interface TasksForProjects {
    /** Open "New task" with `project` filled in: the floating bar's New task. */
    newTask(project: TFile): void;
    /** How "Search tasks" heads and orders a task note's card. */
    cardOf: TaskNoteCardOf;
}

/**
 * The project manager: the open projects in a card per status, kept in step
 * with the project notes and the task notes, with keys to set a status, add
 * a project or a task, and see the open tasks and the milestones. See index.ts for the files.
 */
export class ProjectManagerView extends ItemView {
    navigation = false;
    private readonly counts: TaskCountStore;
    private readonly selection = new Selection();
    private readonly undo = new StatusUndo();
    private header!: ProjectHeader;
    private list!: RowList;
    /** The selection count under the list, on the desktop. */
    private countEl: HTMLElement | undefined;
    private bar: FloatingBar | undefined;
    private undoEl!: HTMLElement;
    private filtersEl!: HTMLElement;
    /** The open projects as last drawn, by path. */
    private rows = new Map<string, ProjectRow>();
    /** Every project note at the last render, closed ones too: a change to one redraws. */
    private projectPaths = new Set<string>();
    /** A project just made, to focus once it is listed. */
    private pendingFocus: string | undefined;
    private renderTimer: number | undefined;
    private reloadPending = false;
    private ready = false;
    private pendingState: ProjectManagerState | undefined;

    constructor(
        leaf: WorkspaceLeaf,
        private readonly plugin: RonaldPlugin,
        private readonly recency: TabRecency,
        private readonly tasks: TasksForProjects | undefined,
    ) {
        super(leaf);
        this.counts = new TaskCountStore(this.app, () => this.plugin.settings.taskFolder);
    }

    getViewType(): string {
        return PROJECT_MANAGER_VIEW;
    }

    getDisplayText(): string {
        return 'Projects';
    }

    getIcon(): string {
        return 'folder-kanban';
    }

    async onOpen(): Promise<void> {
        const { contentEl } = this;
        contentEl.empty();
        // The task manager's classes, so both views look alike.
        contentEl.addClass('ronald-task-manager', 'ronald-project-manager');
        this.header = new ProjectHeader(contentEl, () => this.filterChanged());
        this.list = new RowList(contentEl, 'ronald-task-manager-list');
        if (Platform.isMobile) {
            this.bar = new FloatingBar(contentEl, [
                { icon: 'circle-dot', label: 'Status', run: (event) => this.statusMenu(event) },
                ...(this.tasks
                    ? [{ icon: 'list-plus', label: 'New task', run: () => this.newTask(), single: true }]
                    : []),
                { icon: 'list-checks', label: 'Tasks', run: () => this.openTasks(), single: true },
                { icon: 'flag', label: 'Milestones', run: () => this.milestones(), single: true },
                { icon: 'x', label: 'Clear selection', run: () => this.clearSelection(), end: true },
            ]);
        } else {
            this.countEl = contentEl.createDiv({ cls: 'ronald-task-manager-hint' });
        }
        // Each action goes before the ones added earlier: clear filters, new project, undo.
        this.undoEl = this.addAction('undo-2', 'Undo', () => void this.runUndo());
        this.addAction('plus', 'New project (n)', () => this.newProject());
        this.filtersEl = this.addAction('filter-x', 'Clear filters (0)', () => this.header.clearFilters());

        this.scope = projectManagerScope(this.app, this.header.search.inputEl, {
            moveFocus: (delta) => this.moveFocus(delta),
            page: (direction) => this.page(direction),
            extend: (delta) => this.extend(delta),
            extendPage: (direction) => this.extendPage(direction),
            toggleSelected: () => this.toggleSelected(this.selection.focused),
            selectAll: () => this.paintAfter(() => this.selection.selectAll()),
            escape: () => this.escape(),
            toggleStatus: (status) => this.header.toggle(status),
            setStatus: (status) => void this.setStatus(status),
            newProject: () => this.newProject(),
            openTasks: () => this.openTasks(),
            milestones: () => this.milestones(),
            open: (newTab) => this.openFocused(newTab),
            undo: () => void this.runUndo(),
            focusSearch: () => this.header.search.inputEl.focus(),
            focusList: () => this.list.el.focus(),
            clearFilters: () => this.header.clearFilters(),
            help: () => new KeyHelpModal(this.app, projectManagerKeys()).open(),
        });
        this.wire();

        await this.counts.load();
        // Before `ready`, so setting the chips doesn't draw the list yet.
        this.header.setState(this.pendingState ?? managerState(undefined));
        this.pendingState = undefined;
        this.ready = true;
        this.render();
        this.list.el.focus();
    }

    async onClose(): Promise<void> {
        window.clearTimeout(this.renderTimer);
        this.undo.clear();
        this.ready = false;
    }

    getState(): Record<string, unknown> {
        const state = this.ready ? this.header.state() : (this.pendingState ?? managerState(undefined));
        return { ...super.getState(), ...state };
    }

    async setState(state: unknown, result: ViewStateResult): Promise<void> {
        if (this.ready) this.header.setState(managerState(state));
        else this.pendingState = managerState(state);
        await super.setState(state, result);
    }

    /** Put the list in focus, as the command does for a view already open. */
    focusList(): void {
        this.list?.el.focus();
    }

    /**
     * Clicks and taps on the rows, dismissing the focus, typing not saved
     * yet, and the changes to project notes and task notes that redraw.
     */
    private wire(): void {
        const { app, list, selection } = this;
        wireClicks(this, list.el, PROJECT_ROW, {
            keyOf: (row) => list.keyOf(row),
            click: (key, event) => {
                if (Platform.isMobile) {
                    selection.toggle(key);
                    return this.paint();
                }
                if (event.shiftKey) selection.extendTo(key);
                else selection.setFocus(key);
                if (!event.shiftKey && (event.metaKey || event.ctrlKey)) selection.toggle(key);
                list.el.focus();
                this.paint();
            },
            doubleClick: (key, event) => {
                if (Platform.isMobile) return;
                event.preventDefault();
                this.openProject(key, false);
            },
        });
        wireFocusDismiss(this, this.contentEl.doc, {
            app,
            leaf: this.leaf,
            listEl: list.el,
            focusedRow: () => list.row(selection.focused),
            dismiss: () => {
                if (selection.clearFocus()) this.paint();
            },
        });
        if (Platform.isMobile) {
            wireLongPress(this, list.el, PROJECT_ROW, (row) => {
                const key = list.keyOf(row);
                if (key !== undefined) this.openProject(key, false);
            });
        }
        const folder = () => this.plugin.settings.taskFolder;
        const isProject = (file: TFile) => projectNoteMatcher(app)(file);
        wireCatchUp(this, app, this.leaf, list.el, (file) => isProject(file) || isTaskNote(app, file, folder()));

        this.registerEvent(
            app.metadataCache.on('changed', (file, data, cache) => {
                const counted = this.counts.update(file, data, cache);
                const project = cache.frontmatter?.type === PROJECT_TYPE || this.projectPaths.has(file.path);
                if (counted || project) this.schedule(false);
            }),
        );
        this.registerEvent(
            app.vault.on('delete', (file) => {
                const counted = this.counts.remove(file.path);
                if (counted || this.projectPaths.has(file.path)) this.schedule(false);
            }),
        );
        // A rename changes which notes are task notes and where links go: count again.
        this.registerEvent(app.vault.on('rename', () => this.schedule(true)));
    }

    private filterChanged(): void {
        if (!this.ready) return;
        this.app.workspace.requestSaveLayout();
        this.render();
    }

    /** Draw again shortly, once a burst of changes is over; after counting again when asked. */
    private schedule(reload: boolean): void {
        this.reloadPending ||= reload;
        window.clearTimeout(this.renderTimer);
        this.renderTimer = window.setTimeout(() => void this.redraw(), RENDER_DELAY_MS);
    }

    private async redraw(): Promise<void> {
        if (this.reloadPending) {
            this.reloadPending = false;
            await this.counts.load();
        }
        this.render();
    }

    /** Every project note, closed ones too, as the rows are worked out from. */
    private projectInputs(): ProjectInput[] {
        const totals = this.counts.totals();
        const isProject = projectNoteMatcher(this.app);
        return this.app.vault
            .getMarkdownFiles()
            .filter(isProject)
            .map((file) => {
                const cache = this.app.metadataCache.getFileCache(file);
                const fm: Record<string, unknown> | undefined = cache?.frontmatter;
                return {
                    path: file.path,
                    name: file.basename,
                    status: fm?.status,
                    eind: fm?.eind,
                    milestones: milestoneCount(cache?.listItems ?? []),
                    openTasks: totals.get(file.path) ?? 0,
                };
            });
    }

    /** Draw the list from the project notes as the metadata cache has them. */
    private render(): void {
        if (!this.ready) return;
        const inputs = this.projectInputs();
        this.projectPaths = new Set(inputs.map((input) => input.path));
        const rows = openRows(inputs);
        this.rows = new Map(rows.map((row) => [row.path, row]));
        const filter = this.header.filter();
        this.header.setCounts(chipCounts(rows, filter.query));
        const cards = buildCards(rows, filter);
        const empty = rows.length === 0 ? 'No open projects' : 'No projects match';
        this.list.draw(
            (el) => (cards.length > 0 ? renderCards(el, cards) : renderEmpty(el, empty)),
            this.selection,
            () => this.selection.layout(this.list.visible(), (key) => this.rows.has(key)),
        );
        if (this.pendingFocus !== undefined && this.list.row(this.pendingFocus)) {
            this.selection.setFocus(this.pendingFocus);
            this.list.reveal(this.pendingFocus);
            this.pendingFocus = undefined;
        }
        this.paint();
    }

    /** Mark the focus and the selection, and bring the count, bar and header actions up to date. */
    private paint(): void {
        this.list.paint(this.selection);
        const count = this.selection.selected.size;
        if (this.countEl) renderSelectionCount(this.countEl, count, this.selection.hiddenCount());
        this.bar?.update(count);
        disable(this.undoEl, this.undo.size === 0);
        disable(this.filtersEl, !this.header.isFiltered());
    }

    private paintAfter(change: () => void): void {
        change();
        this.paint();
    }

    private moveFocus(delta: number): void {
        this.paintAfter(() => this.selection.move(delta));
        this.list.reveal(this.selection.focused);
    }

    private page(direction: 1 | -1): void {
        const key = this.list.page(this.selection.focused, direction);
        if (key === undefined) return;
        this.paintAfter(() => this.selection.setFocus(key));
        this.list.reveal(key);
    }

    /** Shift+↓/↑: extend the selection by one, from where it started to the focus. */
    private extend(delta: number): void {
        this.paintAfter(() => this.selection.extend(delta));
        this.list.reveal(this.selection.focused);
    }

    /** Shift+→/←: extend the selection a page, the list scrolling as for a page. */
    private extendPage(direction: 1 | -1): void {
        const key = this.list.page(this.selection.focused, direction);
        if (key === undefined) return;
        this.paintAfter(() => this.selection.extendTo(key));
        this.list.reveal(key);
    }

    private toggleSelected(key: string | undefined): void {
        if (key !== undefined) this.paintAfter(() => this.selection.toggle(key));
    }

    private clearSelection(): void {
        this.paintAfter(() => this.selection.clear());
    }

    /** Escape: dismiss the focus, or, with no project focused, clear the selection. */
    private escape(): void {
        this.paintAfter(() => {
            if (!this.selection.clearFocus()) this.selection.clear();
        });
    }

    /** What a status key acts on: the selection in list order, or the focused project. */
    private targets(): TFile[] {
        const order = new Map(this.list.visible().map((key, i) => [key, i]));
        return this.selection
            .targets((key) => order.get(key) ?? Number.MAX_SAFE_INTEGER)
            .flatMap((path) => this.app.vault.getFileByPath(path) ?? []);
    }

    /** The project "New task" fills in when run here: the one `t` and `m` act on. */
    currentProject(): TFile | undefined {
        return this.single();
    }

    /**
     * The one project `t` and `m` act on: the focused one, or on the phone,
     * where nothing is focused, the one selected project.
     */
    private single(): TFile | undefined {
        const selected = [...this.selection.selected];
        const key = this.selection.focused ?? (selected.length === 1 ? selected[0] : undefined);
        return key === undefined ? undefined : (this.app.vault.getFileByPath(key) ?? undefined);
    }

    /** Give the targets `status`; the list follows once Obsidian has read the notes again. */
    private async setStatus(status: ProjectStatus): Promise<void> {
        const files = this.targets();
        if (files.length === 0) return;
        this.undo.push(await setStatus(this.app, files, status));
        this.paint();
    }

    /** On the phone: the statuses in a menu, at the Status button. */
    private statusMenu(event: MouseEvent): void {
        const menu = new Menu();
        for (const status of PROJECT_STATUSES) {
            menu.addItem((item) =>
                item
                    .setTitle(status.value)
                    .setIcon(status.icon)
                    .onClick(() => void this.setStatus(status)),
            );
        }
        menu.showAtMouseEvent(event);
    }

    private async runUndo(): Promise<void> {
        const edits = this.undo.pop();
        if (edits) await undoStatus(this.app, edits);
        this.paint();
    }

    private newProject(): void {
        new NewProjectModal(this.app, (file) => {
            this.pendingFocus = file.path;
            this.schedule(false);
        }).open();
    }

    private newTask(): void {
        const project = this.single();
        if (project && this.tasks) this.tasks.newTask(project);
    }

    private openTasks(): void {
        const project = this.single();
        if (project) void showOpenTasks(this.app, project, this.plugin.settings.taskFolder, this.openAt, this.tasks?.cardOf);
    }

    private milestones(): void {
        const project = this.single();
        if (project) void showMilestones(this.app, project, this.openAt);
    }

    private openFocused(newTab: boolean): void {
        if (this.selection.focused !== undefined) this.openProject(this.selection.focused, newTab);
    }

    /** Open a project's note: in a new tab, or in the tab used last other than this one. */
    private openProject(path: string, newTab: boolean): void {
        const file = this.app.vault.getFileByPath(path);
        if (file) this.openAt(file, undefined, newTab);
    }

    /** Open a note, at `line`, as a project opens: never in this view's tab. */
    private readonly openAt = (file: TFile, line: number | undefined, newTab: boolean): void => {
        openNoteAt(this.app, file, line, {
            newTab,
            except: this.leaf,
            lastActive: (leaf) => this.recency.lastActive(leaf),
        });
    };
}

/** Mark a header action enabled or disabled, for the eye and for screen readers. */
function disable(action: HTMLElement, disabled: boolean): void {
    action.toggleClass('is-disabled', disabled);
    action.setAttribute('aria-disabled', String(disabled));
}
