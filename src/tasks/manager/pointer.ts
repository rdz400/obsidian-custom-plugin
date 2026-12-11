import { type App, type Component, Platform, type TFile, type WorkspaceLeaf } from 'obsidian';

import type { TaskItem } from '../taskitems';
import type { TaskKey } from './cards';
import type { TaskList } from './list';
import type { Selection } from './selection';
import { wireClicks, wireLongPress } from './touch';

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
    wireDismiss(owner, doc, view);
    if (Platform.isMobile) wireLongPress(owner, view.list.el, (row) => longPress(view, row));
}

/**
 * A click focuses a task, Mod+click selects it too, a double click edits
 * it. On the phone a tap selects or deselects the task without focusing
 * it, so no focus ring shows there; a long press opens it.
 */
function wireRows(owner: Component, view: PointerView): void {
    const { list, selection } = view;
    wireClicks(owner, list.el, {
        keyOf: (row) => list.keyOf(row),
        click: (key, event) => {
            if (view.editing()) return;
            if (Platform.isMobile) {
                selection.toggle(key);
                return view.paint();
            }
            selection.setFocus(key);
            if (event.metaKey || event.ctrlKey) selection.toggle(key);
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

/**
 * The focus is dismissed, the selection kept, by a press anywhere but on
 * the focused row (a press on another task focuses that one instead), and
 * by the keyboard focus going from the list to another element: the
 * search field, a chip, a header action, or another pane. That includes
 * leaving the view, as `o` does (a design decision, spec §2.4): another
 * leaf becoming active dismisses it too, since a tab hidden behind another
 * loses the keyboard focus without a `focusout` saying where it went. Not
 * dismissed by a modal or menu the view opens, which act on the focused
 * task, by the edit field in its row, by the list's scrollbar, or by
 * switching to another app, which moves the focus nowhere in it.
 */
function wireDismiss(owner: Component, doc: Document, view: PointerView): void {
    const { list, selection } = view;
    const kept = (target: EventTarget | null) => {
        if (!(target instanceof Node)) return false;
        if (list.row(selection.focused)?.contains(target)) return true;
        const el = target.nodeType === Node.ELEMENT_NODE ? (target as Element) : target.parentElement;
        return el?.closest('.modal-container, .menu, .notice-container') != null;
    };
    const dismiss = () => {
        if (selection.clearFocus()) view.paint();
    };
    owner.registerDomEvent(doc, 'pointerdown', (event) => {
        const onScrollbar = event.target === list.el && event.offsetX >= list.el.clientWidth;
        if (!kept(event.target) && !onScrollbar) dismiss();
    });
    owner.registerDomEvent(list.el, 'focusout', (event) => {
        const to = event.relatedTarget;
        if (to instanceof Node && !list.el.contains(to) && !kept(to)) dismiss();
    });
    owner.registerEvent(
        view.app.workspace.on('active-leaf-change', (active) => {
            if (active !== view.leaf) dismiss();
        }),
    );
}

/** A long press on the phone opens the task's note at its line, or the note at a heading. */
function longPress(view: PointerView, row: HTMLElement): void {
    const heading = view.list.headingOf(row);
    if (heading) return view.openAt(heading.file, heading.line, false);
    const key = view.list.keyOf(row);
    const task = key === undefined ? undefined : view.taskOf(key);
    if (task) view.openAt(task.file, task.line, false);
}
