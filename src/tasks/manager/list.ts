import type { Card, TaskKey } from './cards';
import { type OpenNote, paintRows, renderCards, renderEmpty } from './render';
import type { Selection } from './selection';

/**
 * The task manager's list element and its rows by task key: drawing the
 * cards with the cursor row kept where it was on screen, marking the cursor
 * and the selection, and following a task whose line the view changed.
 */
export class TaskList {
    readonly el: HTMLElement;
    private rows = new Map<TaskKey, HTMLElement>();
    private keys = new WeakMap<HTMLElement, TaskKey>();

    constructor(parent: HTMLElement) {
        this.el = parent.createDiv({
            cls: 'ronald-task-manager-list',
            attr: { tabindex: '0', role: 'listbox', 'aria-multiselectable': 'true', 'aria-label': 'Tasks' },
        });
    }

    /** The visible tasks, in list order. */
    visible(): TaskKey[] {
        return [...this.rows.keys()];
    }

    keyOf(row: HTMLElement): TaskKey | undefined {
        return this.keys.get(row);
    }

    /**
     * Draw `cards`, or `empty` when there are none, then let `layout` place
     * the cursor; when it stays on the same task, so does its row on screen.
     * Marking the cursor and selection is left to `paint`.
     */
    draw(
        cards: readonly Card[],
        empty: Parameters<typeof renderEmpty>[1],
        open: OpenNote,
        selection: Selection,
        layout: () => void,
    ): void {
        const before = selection.cursor;
        const anchor = before === undefined ? undefined : this.rows.get(before);
        const offset = anchor ? anchor.offsetTop - this.el.scrollTop : undefined;

        if (cards.length > 0) {
            ({ rows: this.rows, keys: this.keys } = renderCards(this.el, cards, open));
        } else {
            this.rows = new Map();
            renderEmpty(this.el, empty);
        }

        layout();
        const cursor = selection.cursor === undefined ? undefined : this.rows.get(selection.cursor);
        if (cursor && offset !== undefined && selection.cursor === before) {
            this.el.scrollTop = cursor.offsetTop - offset;
        }
    }

    paint(selection: Selection): void {
        paintRows(this.el, this.rows, selection.cursor, selection.selected);
    }

    /** The row of `key`, if it is visible. */
    row(key: TaskKey | undefined): HTMLElement | undefined {
        return key === undefined ? undefined : this.rows.get(key);
    }

    /** Scroll just enough to show the row of `key`. */
    reveal(key: TaskKey | undefined): void {
        this.row(key)?.scrollIntoView({ block: 'nearest' });
    }

    /** The row of `from` now stands for `to`, a task that is finished or not. */
    rekey(from: TaskKey, to: TaskKey, done: boolean): void {
        const el = this.rows.get(from);
        if (!el) return;
        this.rows.delete(from);
        this.rows.set(to, el);
        this.keys.set(el, to);
        el.toggleClass('is-done', done);
    }
}
