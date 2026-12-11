import type { Card, TaskKey } from './cards';
import {
    type HeadingClick,
    type HeadingLine,
    type OpenNote,
    paintRows,
    type ProjectClick,
    renderCards,
    renderEmpty,
} from './render';
import type { Selection } from './selection';

/**
 * The task manager's list element and its rows by task key: drawing the
 * cards with the focused row kept where it was on screen, marking the focus
 * and the selection, and following a task whose line the view changed.
 */
export class TaskList {
    readonly el: HTMLElement;
    private rows = new Map<TaskKey, HTMLElement>();
    private keys = new WeakMap<HTMLElement, TaskKey>();
    private headings = new WeakMap<HTMLElement, HeadingLine>();

    constructor(parent: HTMLElement) {
        // No aria-label: Obsidian shows it as a tooltip, and over a list that
        // fills the view it would pop up wherever the mouse rests.
        this.el = parent.createDiv({
            cls: 'ronald-task-manager-list',
            attr: { tabindex: '0', role: 'listbox', 'aria-multiselectable': 'true' },
        });
    }

    /** The visible tasks, in list order. */
    visible(): TaskKey[] {
        return [...this.rows.keys()];
    }

    keyOf(row: HTMLElement): TaskKey | undefined {
        return this.keys.get(row);
    }

    /** The note and heading of a heading line. */
    headingOf(row: HTMLElement): HeadingLine | undefined {
        return this.headings.get(row);
    }

    /**
     * Draw `cards`, or `empty` when there are none, then let `layout` place
     * the focus; when it stays on the same task, so does its row on screen.
     * Marking the focus and selection is left to `paint`.
     */
    draw(
        cards: readonly Card[],
        empty: Parameters<typeof renderEmpty>[1],
        open: OpenNote,
        onHeading: HeadingClick,
        onProject: ProjectClick,
        selection: Selection,
        layout: () => void,
    ): void {
        const before = selection.focused;
        const anchor = before === undefined ? undefined : this.rows.get(before);
        const offset = anchor ? anchor.offsetTop - this.el.scrollTop : undefined;

        if (cards.length > 0) {
            ({ rows: this.rows, keys: this.keys, headings: this.headings } = renderCards(this.el, cards, open, onHeading, onProject));
        } else {
            this.rows = new Map();
            renderEmpty(this.el, empty);
        }

        layout();
        const focused = selection.focused === undefined ? undefined : this.rows.get(selection.focused);
        if (focused && offset !== undefined && selection.focused === before) {
            this.el.scrollTop = focused.offsetTop - offset;
        }
    }

    paint(selection: Selection): void {
        paintRows(this.el, this.rows, selection.focused, selection.selected);
    }

    /** The row of `key`, if it is visible. */
    row(key: TaskKey | undefined): HTMLElement | undefined {
        return key === undefined ? undefined : this.rows.get(key);
    }

    /** Scroll just enough to show the row of `key`. */
    reveal(key: TaskKey | undefined): void {
        this.row(key)?.scrollIntoView({ block: 'nearest' });
    }

    /**
     * The task line a page below (`direction` 1) or above (-1) the focused
     * one, scrolling the list along by as much, so the focus keeps its place
     * on screen wherever the list can scroll that far. A page is the list's
     * visible height less one row. Past either end, the last or first task;
     * without a focus, the first task.
     */
    page(focused: TaskKey | undefined, direction: 1 | -1): TaskKey | undefined {
        const rows = [...this.rows];
        if (rows.length === 0) return undefined;
        const current = this.row(focused);
        if (!current) return rows[0]![0];
        const step = this.el.clientHeight - current.offsetHeight;
        const target = current.offsetTop + direction * step;
        let best = rows[0]!;
        for (const row of rows) {
            if (Math.abs(row[1].offsetTop - target) < Math.abs(best[1].offsetTop - target)) best = row;
        }
        this.el.scrollTop += best[1].offsetTop - current.offsetTop;
        return best[0];
    }

    /** The row of `from` now stands for `to`. */
    rekey(from: TaskKey, to: TaskKey): void {
        const el = this.rows.get(from);
        if (!el) return;
        this.rows.delete(from);
        this.rows.set(to, el);
        this.keys.set(el, to);
    }
}
