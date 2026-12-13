import { ItemView, Platform, TFile, ViewStateResult, WorkspaceLeaf } from 'obsidian';

import type RonaldPlugin from '../../main';
import type { TabRecency } from '../../shared/tabrecency';
import { isTaskNote } from '../../shared/tasknotes';
import { wireCatchUp } from '../../shared/ui/catchup';
import { FloatingBar } from '../../shared/ui/floatingbar';
import { KeyHelpModal } from '../../shared/ui/keyhelp';
import { wantsNewTab } from '../../shared/ui/openfile';
import { renderSelectionCount } from '../../shared/ui/rowlist';
import type { ProjectSource } from '../projectlinks';
import { editableBody, type TaskItem } from '../taskitems';
import { type ActionHost, editTask, undoLast } from './actions';
import {
    buildCards,
    headingsAbove,
    type KeyedTask,
    listedTasks,
    listedUnder,
    type Narrowing,
    type NoteHeading,
    type TaskKey,
} from './cards';
import { clear, type CommandView, openMove, openProject, openTag, remove, tick } from './commands';
import { newTask } from '../newtask/modal';
import { editRow } from './editrow';
import { FilterHeader, type ManagerState, managerState, type ViewState } from './header';
import { managerScope, TASK_MANAGER_KEYS } from './keys';
import { TaskList } from './list';
import { headingClicked, type NarrowingView, pickHeading, pickProject, projectClicked } from './narrowing';
import { openNoteAt } from '../../shared/ui/opennote';
import { wirePointer } from './pointer';
import { projectLookup, watchProjects } from './projectnotes';
import type { ProjectLookup } from './projects';
import { Selection } from '../../shared/ui/selection';
import { TaskNoteStore } from './store';
import { UndoStack } from './undo';

export const TASK_MANAGER_VIEW = 'ronald-task-manager';

/** How long after the last change the list is drawn, so a burst draws once. */
const RENDER_DELAY_MS = 50;

/**
 * The task manager: the tasks of the task notes in cards, kept in step with
 * the notes, with keys to select, move, tag, edit and tick them off. The view
 * holds layout and wiring; see index.ts for what each file does.
 */
export class TaskManagerView extends ItemView {
    navigation = false;
    private readonly store: TaskNoteStore;
    private readonly selection = new Selection();
    private readonly undo = new UndoStack();
    /**
     * Tasks ticked off here, by note path, under the key they had while open:
     * left out of the list until their note is read again (§3.7).
     */
    private readonly ticked = new Map<string, Set<TaskKey>>();
    /** Whether every heading shows while the list is unfiltered. */
    private emptyHeadings = true;
    private pendingEmptyHeadings: boolean | undefined;
    /** Tasks the view changed, under their new key, until the store reads them. */
    private readonly changed = new Map<TaskKey, TaskItem>();
    private readonly host: ActionHost;
    private readonly commands: CommandView;
    private header!: FilterHeader;
    private list!: TaskList;
    /** What the heading and project filters see of the view. */
    private filterView!: NarrowingView;
    /** The selection count under the list, on the desktop. */
    private countEl: HTMLElement | undefined;
    private bar: FloatingBar | undefined;
    private undoEl!: HTMLElement;
    private filtersEl!: HTMLElement;
    /** Every listed task's place in card order, filtered out or not. */
    private order = new Map<TaskKey, number>();
    private renderTimer: number | undefined;
    private reloadPending = false;
    /** The projects the last drawn list linked to, by path: a change to one of them redraws. */
    private projectPaths = new Set<string>();
    private editing = false;
    private ready = false;
    private pendingState: ManagerState | undefined;

    constructor(
        leaf: WorkspaceLeaf,
        private readonly plugin: RonaldPlugin,
        private readonly recency: TabRecency,
        private readonly projects: ProjectSource | undefined,
    ) {
        super(leaf);
        this.store = new TaskNoteStore(this.app, () => this.plugin.settings, (reload, path) => {
            // The note is read again: from now on its parse decides.
            if (path !== undefined) this.ticked.delete(path);
            this.schedule(reload);
        });
        this.host = {
            app: this.app,
            store: this.store,
            undo: this.undo,
            rekey: (from, to, task) => this.rekey(from, to, task),
            hide: (file, keys) => this.hide(file, keys),
        };
        this.commands = {
            host: this.host,
            selection: this.selection,
            get settings() {
                return plugin.settings;
            },
            targets: () => this.targets(),
            taskOf: (key) => this.taskOf(key),
            visible: () => this.list.visible(),
            paint: () => this.paint(),
            projects,
            lookup: () => projectLookup(this.app, projects),
            lastProject: undefined,
        };
    }

    getViewType(): string {
        return TASK_MANAGER_VIEW;
    }

    getDisplayText(): string {
        return 'Tasks';
    }

    getIcon(): string {
        return 'clipboard-list';
    }

    async onOpen(): Promise<void> {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('ronald-task-manager');
        this.header = new FilterHeader(contentEl, this.plugin.settings, () => this.filterChanged());
        this.list = new TaskList(contentEl);
        if (Platform.isMobile) {
            this.bar = new FloatingBar(contentEl, [
                { icon: 'arrow-right-to-line', label: 'Move', run: () => openMove(this.commands) },
                { icon: 'hash', label: 'Tag', run: () => openTag(this.commands) },
                { icon: 'folder', label: 'Project', run: () => openProject(this.commands) },
                { icon: 'pencil', label: 'Edit', run: () => this.startEdit(), single: true },
                { icon: 'check', label: 'Done', run: () => void tick(this.commands), end: true },
                { icon: 'trash-2', label: 'Delete', run: () => void remove(this.commands) },
                { icon: 'x', label: 'Clear selection', run: () => this.clearSelection() },
            ]);
        } else {
            this.countEl = contentEl.createDiv({ cls: 'ronald-task-manager-hint' });
        }
        // Each action goes before the ones added earlier: clear filters, to
        // overview, to Later, undo.
        this.undoEl = this.addAction('undo-2', 'Undo', () => void this.runUndo());
        this.addAction('arrow-down-to-line', 'Move today to Later (b)', () => void clear(this.commands, 'later'));
        this.addAction('sunset', 'Move today to overview (c)', () => void clear(this.commands, 'overview'));
        this.filtersEl = this.addAction('filter-x', 'Clear filters (0)', () => this.header.clearFilters());
        this.filterView = {
            app: this.app,
            header: this.header,
            list: this.list,
            projects: this.projects,
            editing: () => this.editing,
            snapshots: () => this.store.snapshots(),
            tickedKeys: () => this.tickedKeys(),
            narrowing: () => this.narrowing(),
            openAt: (file, line, newTab) => this.openAt(file, line, newTab),
        };
        this.wire();

        this.scope = managerScope(this.app, this.header.search.inputEl, {
            moveFocus: (delta) => this.moveFocus(delta),
            page: (direction) => this.page(direction),
            extend: (delta) => this.extend(delta),
            extendPage: (direction) => this.extendPage(direction),
            toggleSelected: () => this.toggleSelected(this.selection.focused),
            selectAll: () => this.paintAfter(() => this.selection.selectAll()),
            escape: () => this.escape(),
            move: () => openMove(this.commands),
            tag: () => openTag(this.commands),
            project: () => openProject(this.commands),
            projectFilter: () => pickProject(this.filterView),
            remove: () => void remove(this.commands),
            clear: (to) => void clear(this.commands, to),
            heading: () => pickHeading(this.filterView),
            edit: () => this.startEdit(),
            tick: () => void tick(this.commands),
            open: (newTab) => this.openFocusedTask(newTab),
            undo: () => void this.runUndo(),
            focusSearch: () => this.header.search.inputEl.focus(),
            focusList: () => this.list.el.focus(),
            chip: (event) => this.header.chipKey(event),
            toggleNote: (note) => this.header.toggleNote(note),
            toggleLevel: (level) => this.header.toggleLevel(level),
            toggleEmptyHeadings: () => this.toggleEmptyHeadings(),
            clearFilters: () => this.header.clearFilters(),
            help: () => new KeyHelpModal(this.app, TASK_MANAGER_KEYS).open(),
            newTask: () => this.openNewTask(),
        });

        this.store.register(this);
        await this.store.load();
        this.ready = true;
        if (this.pendingEmptyHeadings !== undefined) this.emptyHeadings = this.pendingEmptyHeadings;
        if (this.pendingState) this.header.setFilters(this.pendingState);
        this.pendingState = undefined;
        this.pendingEmptyHeadings = undefined;
        this.render();
        this.list.el.focus();
    }

    async onClose(): Promise<void> {
        window.clearTimeout(this.renderTimer);
        this.undo.clear();
        this.ready = false;
    }

    getState(): Record<string, unknown> {
        const filters = this.ready ? this.header.state() : this.pendingState;
        const emptyHeadings = this.ready ? this.emptyHeadings : (this.pendingEmptyHeadings ?? this.emptyHeadings);
        const state: Partial<ViewState> = { ...filters, emptyHeadings };
        return { ...super.getState(), ...state };
    }

    /**
     * The filters of `state`, all four, and empty headings when it has them:
     * a link (§2.12) sets only the filters.
     */
    async setState(state: unknown, result: ViewStateResult): Promise<void> {
        const shown = (state as { emptyHeadings?: unknown } | null)?.emptyHeadings;
        const emptyHeadings = typeof shown === 'boolean' ? shown : undefined;
        if (this.ready) {
            if (emptyHeadings !== undefined) this.emptyHeadings = emptyHeadings;
            // Draws the list, also when no filter changed.
            this.header.setFilters(managerState(state));
        } else {
            this.pendingState = managerState(state);
            this.pendingEmptyHeadings = emptyHeadings;
        }
        await super.setState(state, result);
    }

    /**
     * Mouse and touch on the list (pointer.ts), and what keeps the list in
     * step beyond the task notes' own changes: typing not saved yet
     * (catchup.ts) and project notes (projectnotes.ts).
     */
    private wire(): void {
        const folder = () => this.plugin.settings.taskFolder;
        wirePointer(this, this.contentEl.doc, {
            app: this.app,
            leaf: this.leaf,
            list: this.list,
            selection: this.selection,
            editing: () => this.editing,
            paint: () => this.paint(),
            startEdit: () => this.startEdit(),
            taskOf: (key) => this.taskOf(key),
            openAt: (file, line, newTab) => this.openAt(file, line, newTab),
        });
        wireCatchUp(this, this.app, this.leaf, this.list.el, (file) => isTaskNote(this.app, file, folder()));
        watchProjects(this, this.app, this.projects, folder, () => this.projectPaths, () => this.schedule(false));
    }

    /** Put the list in focus, as the command does for a view already open. */
    focusList(): void {
        this.list?.el.focus();
    }

    private filterChanged(): void {
        if (!this.ready) return;
        this.app.workspace.requestSaveLayout();
        this.render();
    }

    /** Show or hide the headings without visible tasks (Shift+H). */
    private toggleEmptyHeadings(): void {
        this.emptyHeadings = !this.emptyHeadings;
        this.filterChanged();
    }

    /** Every task ticked off here whose note hasn't been read again since. */
    private tickedKeys(): Set<TaskKey> {
        return new Set([...this.ticked.values()].flatMap((keys) => [...keys]));
    }

    /**
     * The view ticked off `keys` in `file`, and the write went through: the
     * tasks leave the list and the selection now, without waiting for the
     * note to be read again.
     */
    private hide(file: TFile, keys: readonly TaskKey[]): void {
        const hidden = this.ticked.get(file.path) ?? new Set<TaskKey>();
        for (const key of keys) {
            hidden.add(key);
            this.selection.selected.delete(key);
        }
        this.ticked.set(file.path, hidden);
        this.render();
    }

    /** Draw again shortly, once a burst of changes is over; after a full reload when asked. */
    private schedule(reload: boolean): void {
        this.reloadPending ||= reload;
        window.clearTimeout(this.renderTimer);
        this.renderTimer = window.setTimeout(() => void this.redraw(), RENDER_DELAY_MS);
    }

    private async redraw(): Promise<void> {
        if (this.reloadPending) {
            this.reloadPending = false;
            await this.store.load();
            this.changed.clear();
            this.ticked.clear();
        }
        this.render();
    }

    /** The heading and project filters, and `lookup` to tell projects by. */
    private narrowing(lookup: ProjectLookup = projectLookup(this.app, this.projects)): Narrowing {
        return { heading: this.header.headingFilter, project: this.header.projectFilter, projects: lookup };
    }

    /** Draw the list from the snapshots. Held back while a task is being edited. */
    private render(): void {
        if (!this.ready || this.editing) return;
        const notes = this.store.snapshots();
        const lookup = projectLookup(this.app, this.projects);
        const narrowing = this.narrowing(lookup);
        const ticked = this.tickedKeys();
        const listed = notes.flatMap((note) => listedTasks(note, ticked));
        this.order = new Map(notes.flatMap((note) => note.keys).map((key, i) => [key, i]));
        for (const key of this.changed.keys()) if (this.store.task(key)) this.changed.delete(key);

        const under = notes.flatMap((note) => listedUnder(note, narrowing, ticked));
        this.header.setCounts(under.map(({ task }) => task));

        const { taskFolder } = this.plugin.settings;
        const empty =
            taskFolder.length === 0 || !this.app.vault.getFolderByPath(taskFolder)
                ? ['Set ', { strong: 'Task notes folder' }, ' in settings']
                : [listed.length === 0 ? 'No open tasks' : 'No tasks match'];
        const cards = buildCards(notes, this.header.filter(), narrowing, ticked, this.emptyHeadings);
        this.projectPaths = new Set(
            cards.flatMap((card) => card.rows.flatMap((row) => (row.kind === 'task' ? row.projects : []))).map(({ ref }) => ref.path),
        );
        this.list.draw(
            cards,
            empty,
            (file, line, event) => this.openAt(file, line, wantsNewTab(event)),
            (heading, event) => headingClicked(this.filterView, heading, event),
            (project, event) => projectClicked(this.filterView, project, event),
            this.selection,
            () => this.selection.layout(this.list.visible(), (key) => this.taskOf(key) !== undefined),
        );
        this.paint();
    }

    /** Mark the focus and the selection, and bring the count, bar and undo action up to date. */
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

    /** A page down or up: the list scrolls and the focus keeps its place on screen. */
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

    private toggleSelected(key: TaskKey | undefined): void {
        if (key !== undefined) this.paintAfter(() => this.selection.toggle(key));
    }

    private clearSelection(): void {
        this.paintAfter(() => this.selection.clear());
    }

    /** Escape: dismiss the focus, or, with no task focused, clear the selection. */
    private escape(): void {
        this.paintAfter(() => {
            if (!this.selection.clearFocus()) this.selection.clear();
        });
    }

    /** The task with `key`: as the store read it, or as the view last changed it. */
    private taskOf(key: TaskKey): TaskItem | undefined {
        return this.store.task(key) ?? this.changed.get(key);
    }

    /** A line the view changed: the task goes by its new key from now on. */
    private rekey(from: TaskKey, to: TaskKey, task: TaskItem): void {
        this.selection.rekey(from, to);
        this.changed.set(to, task);
        this.list.rekey(from, to);
    }

    /** What a command acts on: the selection in list order, or the focused task. */
    private targets(): KeyedTask[] {
        const keys = this.selection.targets((key) => this.order.get(key) ?? Number.MAX_SAFE_INTEGER);
        return keys.flatMap((key) => {
            const task = this.taskOf(key);
            return task ? [{ key, task }] : [];
        });
    }

    private async runUndo(): Promise<void> {
        await undoLast(this.host);
        this.paint();
    }

    /** Edit the focused task's text in its row; the list isn't redrawn meanwhile. */
    private startEdit(): void {
        const key = this.selection.selected.size === 1 && Platform.isMobile
            ? [...this.selection.selected][0]!
            : this.selection.focused;
        const task = key === undefined ? undefined : this.taskOf(key);
        const row = this.list.row(key);
        if (key === undefined || !task || !row || this.editing) return;
        this.editing = true;
        // Without the block id, which saving puts back (§2.16).
        const body = editableBody(task.raw);
        editRow(row, body, (text) => {
            this.editing = false;
            this.list.el.focus();
            const save = text !== undefined && text !== body;
            if (!save) return this.render();
            void editTask(this.host, { key, task }, text).then(() => this.render());
        });
    }

    /** Open `file` at `line`: in a new tab, or in the tab used last other than this one. */
    private openAt(file: TFile, line: number | undefined, newTab: boolean): void {
        openNoteAt(this.app, file, line, {
            newTab,
            except: this.leaf,
            lastActive: (leaf) => this.recency.lastActive(leaf),
        });
    }

    /**
     * Where "New task" starts from this view: the note of the one task a
     * command would act on, and the nearest heading above it. Undefined when
     * that is several tasks or none.
     */
    newTaskPlace(): { file: TFile; heading: NoteHeading | undefined } | undefined {
        const targets = this.targets();
        if (targets.length !== 1) return undefined;
        const { task } = targets[0]!;
        const note = this.store.snapshots().find((snapshot) => snapshot.file === task.file);
        return { file: task.file, heading: note && headingsAbove(note, task.line)[0] };
    }

    /** `n`: "New task", at the place of the focused or selected task. */
    private openNewTask(): void {
        const place = this.newTaskPlace();
        const projects = this.projects;
        newTask(this.app, this.plugin.settings, projects && (() => projects.open()), {
            file: place?.file,
            heading: place?.heading,
        });
    }

    private openFocusedTask(newTab: boolean): void {
        const key = this.selection.focused;
        const task = key === undefined ? undefined : this.taskOf(key);
        if (task) this.openAt(task.file, task.line, newTab);
    }

}

/** Mark a header action enabled or disabled, for the eye and for screen readers. */
function disable(action: HTMLElement, disabled: boolean): void {
    action.toggleClass('is-disabled', disabled);
    action.setAttribute('aria-disabled', String(disabled));
}
