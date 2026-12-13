import type { App, Component, WorkspaceLeaf } from 'obsidian';

/**
 * Mouse and touch on a list view's rows (the task manager, the project
 * manager): clicks, the long press on a touch screen, and dismissing the
 * focus. Which rows count is the caller's to say, by a CSS selector.
 */

/** How long a touch has to be held to count as a long press, in ms. */
export const LONG_PRESS_MS = 500;

/** How far a finger may drift during a long press before it counts as a scroll, in px. */
export const LONG_PRESS_SLOP = 10;

/** The row a pointer event is on, if it matches `selector`. */
function rowOf(event: Event, selector: string): HTMLElement | null {
    const target = event.target;
    return target instanceof HTMLElement ? target.closest<HTMLElement>(selector) : null;
}

/**
 * Call `onLongPress` with the row matching `selector` a finger is held on. A
 * finger that moves more than a few pixels is scrolling, and lifting early is
 * a tap, so both cancel. The tap that follows a long press is swallowed
 * before the list's own click handler sees it; not every browser sends that
 * click, so the flag is also cleared on the next touch. The mouse is left out.
 */
export function wireLongPress(
    owner: Component,
    list: HTMLElement,
    selector: string,
    onLongPress: (row: HTMLElement) => void,
): void {
    let timer: number | undefined;
    let startX = 0;
    let startY = 0;
    let swallowClick = false;
    const cancel = () => {
        window.clearTimeout(timer);
        timer = undefined;
    };

    owner.registerDomEvent(list, 'pointerdown', (event) => {
        swallowClick = false;
        const row = rowOf(event, selector);
        if (event.pointerType === 'mouse' || !row) return;
        startX = event.clientX;
        startY = event.clientY;
        cancel();
        timer = window.setTimeout(() => {
            timer = undefined;
            swallowClick = true;
            onLongPress(row);
        }, LONG_PRESS_MS);
    });
    owner.registerDomEvent(list, 'pointermove', (event) => {
        if (timer === undefined) return;
        if (Math.hypot(event.clientX - startX, event.clientY - startY) > LONG_PRESS_SLOP) cancel();
    });
    owner.registerDomEvent(list, 'pointerup', cancel);
    owner.registerDomEvent(list, 'pointercancel', cancel);
    // Android answers a long press with a context menu of its own.
    owner.registerDomEvent(list, 'contextmenu', (event) => {
        if (swallowClick || timer !== undefined) event.preventDefault();
    });
    owner.registerDomEvent(
        list,
        'click',
        (event) => {
            if (!swallowClick) return;
            swallowClick = false;
            event.preventDefault();
            event.stopPropagation();
        },
        { capture: true },
    );
}

/** What a click on a row does, given the row's key. */
export interface RowClicks {
    keyOf(row: HTMLElement): string | undefined;
    click(key: string, event: MouseEvent): void;
    doubleClick?(key: string, event: MouseEvent): void;
}

/**
 * Hand clicks and double clicks on the rows of `list` matching `selector` to
 * `clicks`. A Shift+press on a row starts no text selection, as Shift+click
 * extends the selection of rows.
 */
export function wireClicks(owner: Component, list: HTMLElement, selector: string, clicks: RowClicks): void {
    const keyOf = (event: MouseEvent) => {
        const row = rowOf(event, selector);
        return row ? clicks.keyOf(row) : undefined;
    };
    owner.registerDomEvent(list, 'mousedown', (event) => {
        if (event.shiftKey && rowOf(event, selector)) event.preventDefault();
    });
    owner.registerDomEvent(list, 'click', (event) => {
        const key = keyOf(event);
        if (key !== undefined) clicks.click(key, event);
    });
    owner.registerDomEvent(list, 'dblclick', (event) => {
        const key = keyOf(event);
        if (key !== undefined) clicks.doubleClick?.(key, event);
    });
}

/** What dismissing the focus needs of a list view. */
export interface DismissView {
    readonly app: App;
    /** The view's own leaf: another one becoming active dismisses the focus. */
    readonly leaf: WorkspaceLeaf;
    /** The list element, which holds the keyboard focus. */
    readonly listEl: HTMLElement;
    /** The focused row, if one is focused and visible. */
    focusedRow(): HTMLElement | undefined;
    /** Dismiss the focus, keeping the selection. */
    dismiss(): void;
}

/**
 * The focus is dismissed, the selection kept, by a press anywhere but on
 * the focused row (a press on another row focuses that one instead), and
 * by the keyboard focus going from the list to another element: the
 * search field, a chip, a header action, or another pane. That includes
 * leaving the view (task manager spec §2.4): another leaf becoming active
 * dismisses it too, since a tab hidden behind another loses the keyboard
 * focus without a `focusout` saying where it went. Not dismissed by a modal
 * or menu the view opens, which act on the focused row, by the list's
 * scrollbar, or by switching to another app, which moves the focus nowhere
 * in it. Nor by a Shift+press in the list: Shift+click extends the selection
 * from the focused row.
 */
export function wireFocusDismiss(owner: Component, doc: Document, view: DismissView): void {
    const { listEl } = view;
    const kept = (target: EventTarget | null) => {
        if (!(target instanceof Node)) return false;
        if (view.focusedRow()?.contains(target)) return true;
        const el = target.nodeType === Node.ELEMENT_NODE ? (target as Element) : target.parentElement;
        return el?.closest('.modal-container, .menu, .notice-container') != null;
    };
    owner.registerDomEvent(doc, 'pointerdown', (event) => {
        const onScrollbar = event.target === listEl && event.offsetX >= listEl.clientWidth;
        const extending = event.shiftKey && event.target instanceof Node && listEl.contains(event.target);
        if (!kept(event.target) && !onScrollbar && !extending) view.dismiss();
    });
    owner.registerDomEvent(listEl, 'focusout', (event) => {
        const to = event.relatedTarget;
        if (to instanceof Node && !listEl.contains(to) && !kept(to)) view.dismiss();
    });
    owner.registerEvent(
        view.app.workspace.on('active-leaf-change', (active) => {
            if (active !== view.leaf) view.dismiss();
        }),
    );
}
