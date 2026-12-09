import { Component, setIcon } from 'obsidian';

import { LONG_PRESS_MS, LONG_PRESS_SLOP } from '../search';

/**
 * The task manager on a touch screen: the long press on a task or heading, and the bar
 * that floats at the bottom while something is selected, with what can be
 * done to the selection. What a tap and a long press do is the view's to say:
 * it gets the clicks on the task lines through `wireClicks`.
 */

/** The row a pointer event is on, if it is on a task line; or on a heading line too, with `headings`. */
function taskRow(event: Event, headings = false): HTMLElement | null {
    const target = event.target;
    const selector = headings
        ? '.ronald-task-manager-task, .ronald-task-manager-heading'
        : '.ronald-task-manager-task';
    return target instanceof HTMLElement ? target.closest<HTMLElement>(selector) : null;
}

/**
 * Call `onLongPress` with the row a finger is held on, a task or a heading line. A finger that moves
 * more than a few pixels is scrolling, and lifting early is a tap, so both
 * cancel. The tap that follows a long press is swallowed before the list's
 * own click handler sees it; not every browser sends that click, so the flag
 * is also cleared on the next touch. The mouse is left out.
 */
export function wireLongPress(
    owner: Component,
    list: HTMLElement,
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
        const row = taskRow(event, true);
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

/** What a click on a task line does, given the row's task. */
export interface RowClicks {
    keyOf(row: HTMLElement): string | undefined;
    click(key: string, event: MouseEvent): void;
    doubleClick(key: string, event: MouseEvent): void;
}

/** Hand clicks and double clicks on the task lines of `list` to `clicks`. */
export function wireClicks(owner: Component, list: HTMLElement, clicks: RowClicks): void {
    const keyOf = (event: MouseEvent) => {
        const row = taskRow(event);
        return row ? clicks.keyOf(row) : undefined;
    };
    owner.registerDomEvent(list, 'click', (event) => {
        const key = keyOf(event);
        if (key !== undefined) clicks.click(key, event);
    });
    owner.registerDomEvent(list, 'dblclick', (event) => {
        const key = keyOf(event);
        if (key !== undefined) clicks.doubleClick(key, event);
    });
}

/** What the floating bar's buttons do. */
export interface BarActions {
    move: () => void;
    tag: () => void;
    project: () => void;
    edit: () => void;
    done: () => void;
    remove: () => void;
    clear: () => void;
}

/** The bar that floats at the bottom of the view while tasks are selected. */
export class FloatingBar {
    readonly el: HTMLElement;
    private readonly countEl: HTMLElement;
    private readonly editEl: HTMLElement;

    constructor(parent: HTMLElement, actions: BarActions) {
        this.el = parent.createDiv({ cls: 'ronald-task-manager-bar' });
        this.countEl = this.el.createSpan({ cls: 'ronald-task-manager-bar-count' });
        this.button('arrow-right-to-line', 'Move', true, actions.move);
        this.button('hash', 'Tag', true, actions.tag);
        // An icon only: the bar has no room for another label on a phone.
        this.button('folder', 'Project', false, actions.project);
        this.editEl = this.button('pencil', 'Edit', true, actions.edit);
        this.button('check', 'Done', false, actions.done);
        this.button('trash-2', 'Delete', false, actions.remove);
        this.button('x', 'Clear selection', false, actions.clear);
        this.el.hide();
    }

    private button(icon: string, label: string, showLabel: boolean, run: () => void): HTMLElement {
        const button = this.el.createEl('button', {
            cls: 'ronald-task-manager-bar-button',
            attr: { 'aria-label': label },
        });
        setIcon(button.createSpan({ cls: 'ronald-task-manager-bar-icon' }), icon);
        if (showLabel) button.createSpan({ text: label });
        button.addEventListener('click', (event) => {
            event.preventDefault();
            run();
        });
        return button;
    }

    /** Show the bar with `count` selected, or hide it when nothing is. */
    update(count: number): void {
        this.el.toggle(count > 0);
        this.countEl.setText(String(count));
        this.editEl.toggle(count === 1);
    }
}
