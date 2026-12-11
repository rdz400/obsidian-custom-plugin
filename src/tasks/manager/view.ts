import { ItemView, MarkdownView, Platform, TAbstractFile, TFile, ViewStateResult, WorkspaceLeaf } from 'obsidian';

import type RonaldPlugin from '../../main';
import type { TabRecency } from '../../shared/tabrecency';
import { isTaskNote } from '../../shared/tasknotes';
import { wantsNewTab } from '../../shared/ui/openfile';
import type { ProjectSource } from '../projectlinks';
import { editableBody, type TaskItem } from '../taskitems';
import { type ActionHost, editTask, undoLast } from './actions';
import {
    buildCards,
    headingName,
    type KeyedTask,
    listedTasks,
    listedUnder,
    type Narrowing,
    type TaskKey,
} from './cards';
import { headingChoices, projectChoices } from './choices';
import { clear, type CommandView, openMove, openProject, openTag, remove, tick } from './commands';
import { editRow } from './editrow';
import { FilterHeader, type ManagerState, managerState, type ViewState } from './header';
import { HeadingModal } from './headingmodal';
import { managerScope } from './keys';
import { TaskList } from './list';
import { openNoteAt } from './opennote';
import { ProjectFilterModal } from './projectmodal';
import { NO_PROJECTS, type ProjectLookup, projectName, type ProjectRef } from './projects';
import { type HeadingLine, renderHint } from './render';
import { Selection } from './selection';
import { TaskNoteStore } from './store';
import { FloatingBar, wireClicks, wireLongPress } from './touch';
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
    private catchingUp = false;
    /** Tasks the view changed, under their new key, until the store reads them. */
    private readonly changed = new Map<TaskKey, TaskItem>();
    private readonly host: ActionHost;
    private readonly commands: CommandView;
    private header!: FilterHeader;
    private list!: TaskList;
    private hintEl: HTMLElement | undefined;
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
            lookup: () => this.lookup(),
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
            this.bar = new FloatingBar(contentEl, {
                move: () => openMove(this.commands),
                tag: () => openTag(this.commands),
                project: () => openProject(this.commands),
                edit: () => this.startEdit(),
                done: () => void tick(this.commands),
                remove: () => void remove(this.commands),
                clear: () => this.clearSelection(),
            });
            wireLongPress(this, this.list.el, (row) => this.longPress(row));
        } else {
            this.hintEl = contentEl.createDiv({ cls: 'ronald-task-manager-hint' });
        }
        // Each action goes before the ones added earlier: clear filters, to
        // overview, to Later, undo.
        this.undoEl = this.addAction('undo-2', 'Undo', () => void this.runUndo());
        this.addAction('arrow-down-to-line', 'Move today to Later (b)', () => void clear(this.commands, 'later'));
        this.addAction('sunset', 'Move today to overview (c)', () => void clear(this.commands, 'overview'));
        this.filtersEl = this.addAction('filter-x', 'Clear filters (0)', () => this.header.clearFilters());
        this.wireClicks();
        this.wireDismiss();
        this.wireCatchUp();
        this.wireProjects();

        this.scope = managerScope(this.app, this.header.search.inputEl, {
            moveFocus: (delta) => this.moveFocus(delta),
            page: (direction) => this.page(direction),
            toggleSelected: () => this.toggleSelected(this.selection.focused),
            selectAll: () => this.paintAfter(() => this.selection.selectAll()),
            escape: () => this.escape(),
            move: () => openMove(this.commands),
            tag: () => openTag(this.commands),
            project: () => openProject(this.commands),
            projectFilter: () => this.pickProject(),
            remove: () => void remove(this.commands),
            clear: (to) => void clear(this.commands, to),
            heading: () => this.pickHeading(),
            edit: () => this.startEdit(),
            tick: () => void tick(this.commands),
            open: (newTab) => this.openFocusedTask(newTab),
            undo: () => void this.runUndo(),
            focusSearch: () => this.header.search.inputEl.focus(),
            focusList: () => this.list.el.focus(),
            chip: (event) => this.header.chipKey(event),
            toggleNote: (note) => this.header.toggleNote(note),
            toggleEmptyHeadings: () => this.toggleEmptyHeadings(),
            clearFilters: () => this.header.clearFilters(),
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

    /** Put the list in focus, as the command does for a view already open. */
    focusList(): void {
        this.list?.el.focus();
    }

    private filterChanged(): void {
        if (!this.ready) return;
        this.app.workspace.requestSaveLayout();
        this.render();
    }

    /** Show or hide the headings without visible tasks (`e`). */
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

    /**
     * Which project a link goes to: through the metadata cache, to a note the
     * projects feature calls a project. Each call starts a memo of its own,
     * so a note that becomes a project or stops being one counts at the next
     * draw. Without the projects feature, no link is a project.
     */
    private lookup(): ProjectLookup {
        const source = this.projects;
        if (!source) return NO_PROJECTS;
        const memo = new Map<string, ProjectRef | undefined>();
        return (link, from) => {
            const id = `${from}\n${link}`;
            if (memo.has(id)) return memo.get(id);
            const file = this.app.metadataCache.getFirstLinkpathDest(link, from);
            const ref = file && source.isProject(file) ? { path: file.path, name: file.basename } : undefined;
            memo.set(id, ref);
            return ref;
        };
    }

    /** The heading and project filters, and `lookup` to tell projects by. */
    private narrowing(lookup: ProjectLookup = this.lookup()): Narrowing {
        return { heading: this.header.headingFilter, project: this.header.projectFilter, projects: lookup };
    }

    /** Draw the list from the snapshots. Held back while a task is being edited. */
    private render(): void {
        if (!this.ready || this.editing) return;
        const notes = this.store.snapshots();
        const lookup = this.lookup();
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
            (line, event) => this.headingClicked(line, event),
            (project, event) => this.projectClicked(project, event),
            this.selection,
            () => this.selection.layout(this.list.visible(), (key) => this.taskOf(key) !== undefined),
        );
        this.paint();
    }

    /** Mark the focus and the selection, and bring the hint, bar and undo action up to date. */
    private paint(): void {
        this.list.paint(this.selection);
        const count = this.selection.selected.size;
        if (this.hintEl) renderHint(this.hintEl, count, this.selection.hiddenCount());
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

    /** Dismiss the focus, leaving the selection as it is. */
    private dismissFocus(): void {
        if (this.selection.clearFocus()) this.paint();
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

    /** Ask which heading to filter on; "All headings" clears the filter. */
    private pickHeading(): void {
        const choices = headingChoices(this.store.snapshots(), this.header.filter(), this.tickedKeys(), this.narrowing());
        const active = this.header.headingFilter !== undefined;
        new HeadingModal(this.app, choices, active, (heading) => this.header.setHeading(heading)).open();
    }

    /** Ask which project to filter on, or on the tasks without one; "All projects" clears the filter. */
    private pickProject(): void {
        const source = this.projects;
        if (!source) return;
        const open = new Set(source.active().map((file) => file.path));
        const choices = projectChoices(
            this.store.snapshots(),
            this.header.filter(),
            this.tickedKeys(),
            this.narrowing(),
            (ref) => open.has(ref.path),
        );
        const active = this.header.projectFilter !== undefined;
        new ProjectFilterModal(this.app, choices, active, (filter) => this.header.setProject(filter)).open();
    }

    /**
     * A click on a project below a task filters on it, or clears the filter
     * when it is the project filtered on; Mod+click opens the project.
     */
    private projectClicked(project: ProjectRef, event: MouseEvent): void {
        if (this.editing) return;
        if (!Platform.isMobile && (event.metaKey || event.ctrlKey)) {
            const file = this.app.vault.getFileByPath(project.path);
            if (file) this.openAt(file, undefined, false);
            return;
        }
        const active = this.header.projectFilter;
        const same = active?.kind === 'project' && projectName(active.name) === projectName(project.name);
        this.header.setProject(same ? undefined : { kind: 'project', name: project.name });
        if (!Platform.isMobile) this.list.el.focus();
    }

    /**
     * Draw again when a note that is a project, or was one at the last
     * draw, changes or goes: whether a link is a project is read from it
     * (§4.5 W11). A rename reloads the whole list already.
     */
    private wireProjects(): void {
        const source = this.projects;
        if (!source) return;
        const folder = () => this.plugin.settings.taskFolder;
        this.registerEvent(
            this.app.metadataCache.on('changed', (file) => {
                if (isTaskNote(file, folder())) return;
                if (this.projectPaths.has(file.path) || source.isProject(file)) this.schedule(false);
            }),
        );
        this.registerEvent(
            this.app.vault.on('delete', (file: TAbstractFile) => {
                if (this.projectPaths.has(file.path)) this.schedule(false);
            }),
        );
    }

    /**
     * A click on a heading line filters on it, or clears the filter when it
     * is the heading filtered on; Mod+click opens the note there.
     */
    private headingClicked(heading: HeadingLine, event: MouseEvent): void {
        if (this.editing) return;
        if (!Platform.isMobile && (event.metaKey || event.ctrlKey)) {
            return this.openAt(heading.file, heading.line, false);
        }
        const active = this.header.headingFilter;
        const same = active !== undefined && headingName(active) === headingName(heading.text);
        this.header.setHeading(same ? undefined : heading.text);
        this.list.el.focus();
    }

    /** Open `file` at `line`: in a new tab, or in the tab used last other than this one. */
    private openAt(file: TFile, line: number | undefined, newTab: boolean): void {
        openNoteAt(this.app, file, line, {
            newTab,
            except: this.leaf,
            lastActive: (leaf) => this.recency.lastActive(leaf),
        });
    }

    private openFocusedTask(newTab: boolean): void {
        const key = this.selection.focused;
        const task = key === undefined ? undefined : this.taskOf(key);
        if (task) this.openAt(task.file, task.line, newTab);
    }

    /**
     * A click focuses a task, Mod+click selects it too, a double click edits
     * it. On the phone a tap selects or deselects the task without focusing
     * it, so no focus ring shows there; a long press opens it.
     */
    private wireClicks(): void {
        wireClicks(this, this.list.el, {
            keyOf: (row) => this.list.keyOf(row),
            click: (key, event) => {
                if (this.editing) return;
                if (Platform.isMobile) return this.toggleSelected(key);
                this.selection.setFocus(key);
                if (event.metaKey || event.ctrlKey) this.selection.toggle(key);
                this.list.el.focus();
                this.paint();
            },
            doubleClick: (_key, event) => {
                if (Platform.isMobile) return;
                event.preventDefault();
                this.startEdit();
            },
        });
    }

    /**
     * The focus is dismissed, the selection kept, by a press anywhere but on
     * the focused row (a press on another task focuses that one instead), and
     * by the keyboard focus going from the list to another element: the
     * search field, a chip, a header action, or another pane. That includes
     * leaving the view, as `o` does (a design decision, spec §2.4). Not
     * dismissed by a modal or menu the view opens, which act on the focused
     * task, by the edit field in its row, by the list's scrollbar, or by
     * switching to another app, which moves the focus nowhere in it.
     */
    private wireDismiss(): void {
        const kept = (target: EventTarget | null) => {
            if (!(target instanceof Node)) return false;
            if (this.list.row(this.selection.focused)?.contains(target)) return true;
            const el = target.nodeType === Node.ELEMENT_NODE ? (target as Element) : target.parentElement;
            return el?.closest('.modal-container, .menu, .notice-container') != null;
        };
        this.registerDomEvent(this.contentEl.doc, 'pointerdown', (event) => {
            const list = this.list.el;
            const onScrollbar = event.target === list && event.offsetX >= list.clientWidth;
            if (!kept(event.target) && !onScrollbar) this.dismissFocus();
        });
        this.registerDomEvent(this.list.el, 'focusout', (event) => {
            const to = event.relatedTarget;
            if (to instanceof Node && !this.list.el.contains(to) && !kept(to)) this.dismissFocus();
        });
    }

    /**
     * Catch up on typing not saved yet: when the view comes to the front, or
     * its list gets the focus, every editor of a task note whose text isn't
     * on disk yet is saved, so the list shows what the notes hold (§4.5).
     */
    private wireCatchUp(): void {
        this.registerEvent(
            this.app.workspace.on('active-leaf-change', (leaf) => {
                if (leaf === this.leaf) void this.catchUp();
            }),
        );
        this.registerDomEvent(this.list.el, 'focus', () => void this.catchUp());
    }

    private async catchUp(): Promise<void> {
        if (this.catchingUp) return;
        this.catchingUp = true;
        try {
            const folder = this.plugin.settings.taskFolder;
            for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
                const view = leaf.view;
                if (!(view instanceof MarkdownView) || !view.file || !isTaskNote(view.file, folder)) continue;
                if (view.editor.getValue() !== (await this.app.vault.cachedRead(view.file))) await view.save();
            }
        } finally {
            this.catchingUp = false;
        }
    }

    /** A long press on the phone opens the task's note at its line, or the note at a heading. */
    private longPress(row: HTMLElement): void {
        const heading = this.list.headingOf(row);
        if (heading) return this.openAt(heading.file, heading.line, false);
        const key = this.list.keyOf(row);
        const task = key === undefined ? undefined : this.taskOf(key);
        if (task) this.openAt(task.file, task.line, false);
    }
}

/** Mark a header action enabled or disabled, for the eye and for screen readers. */
function disable(action: HTMLElement, disabled: boolean): void {
    action.toggleClass('is-disabled', disabled);
    action.setAttribute('aria-disabled', String(disabled));
}
