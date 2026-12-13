import { type App, type Component, Platform, type TFile, type WorkspaceLeaf } from 'obsidian';

import type { TaskItem } from '../taskitems';
import type { TaskKey } from './cards';
import type { TaskList } from './list';
import type { Selection } from '../../shared/ui/selection';
import { wireClicks, wireFocusDismiss, wireLongPress } from '../../shared/ui/rowpointer';

/** A task line of the list. */
const TASK_ROW = '.ronald-task-manager-task';

/** A task line or a heading line, which a long press opens. */
const ROW_OR_HEADING = '.ronald-task-manager-task, .ronald-task-manager-heading';

/** What the mouse and touch handling needs of the view. */
export interface PointerView {
    readonly app: App;
    /** The view's own leaf: another one becoming active dismisses the focus. */
    readonly leaf: WorkspaceLeaf;
    readonly list: TaskList;
    readonly selection: Selection;
    /** Whether a task is being edited; clicks on rows wait meanwhile. */
    editing(): boolean;
    paint(): void;
    startEdit(): void;
    taskOf(key: TaskKey): TaskItem | undefined;
    openAt(file: TFile, line: number | undefined, newTab: boolean): void;
}

/**
 * The task manager's mouse and touch handling, on `doc`, the view's
 * document: clicks and taps on task lines, the long press on the phone, and
 * dismissing the focus. Clicks on headings, projects and card titles are
 * wired where the rows are drawn (render.ts).
 */
export function wirePointer(owner: Component, doc: Document, view: PointerView): void {
    wireRows(owner, view);
    // See `wireFocusDismiss`; a press on the focused row, its project line
    // included, keeps the focus.
    wireFocusDismiss(owner, doc, {
        app: view.app,
        leaf: view.leaf,
        listEl: view.list.el,
        focusedRow: () => view.list.row(view.selection.focused),
        dismiss: () => {
            if (view.selection.clearFocus()) view.paint();
        },
    });
    if (Platform.isMobile) wireLongPress(owner, view.list.el, ROW_OR_HEADING, (row) => longPress(view, row));
}

/**
 * A click focuses a task, Mod+click selects it too, Shift+click selects
 * every visible task from the focused one to it, a double click edits
 * it. On the phone a tap selects or deselects the task without focusing
 * it, so no focus ring shows there; a long press opens it.
 */
function wireRows(owner: Component, view: PointerView): void {
    const { list, selection } = view;
    wireClicks(owner, list.el, TASK_ROW, {
        keyOf: (row) => list.keyOf(row),
        click: (key, event) => {
            if (view.editing()) return;
            if (Platform.isMobile) {
                selection.toggle(key);
                return view.paint();
            }
            if (event.shiftKey) selection.extendTo(key);
            else selection.setFocus(key);
            if (!event.shiftKey && (event.metaKey || event.ctrlKey)) selection.toggle(key);
            list.el.focus();
            view.paint();
        },
        doubleClick: (_key, event) => {
            if (Platform.isMobile) return;
            event.preventDefault();
            view.startEdit();
        },
    });
}

/** A long press on the phone opens the task's note at its line, or the note at a heading. */
function longPress(view: PointerView, row: HTMLElement): void {
    const heading = view.list.headingOf(row);
    if (heading) return view.openAt(heading.file, heading.line, false);
    const key = view.list.keyOf(row);
    const task = key === undefined ? undefined : view.taskOf(key);
    if (task) view.openAt(task.file, task.line, false);
}
