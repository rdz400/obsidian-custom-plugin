import type { Selection } from './selection';

/**
 * The list element of a list view (the task manager, the project manager)
 * and its rows by key: drawing them with the focused row kept where it was
 * on screen, marking the focus and the selection, and paging.
 */

/** What drawing the rows gives the list: each visible row by key, in list order, and back. */
export interface DrawnRows {
    rows: Map<string, HTMLElement>;
    keys: WeakMap<HTMLElement, string>;
}

/** Mark the focused row and the selected rows; one cue each. */
export function paintRows(
    list: HTMLElement,
    rows: ReadonlyMap<string, HTMLElement>,
    focused: string | undefined,
    selected: ReadonlySet<string>,
): void {
    for (const [key, el] of rows) {
        const isSelected = selected.has(key);
        el.toggleClass('is-focused', key === focused);
        el.toggleClass('is-selected', isSelected);
        el.setAttribute('aria-selected', String(isSelected));
    }
    const focusedEl = focused === undefined ? undefined : rows.get(focused);
    if (focusedEl) list.setAttribute('aria-activedescendant', focusedEl.id);
    else list.removeAttribute('aria-activedescendant');
}

/**
 * The selection count under the list on the desktop: "3 selected (1
 * hidden)", or nothing while nothing is selected. A command acts on the
 * hidden ones too, so they are counted.
 */
export function renderSelectionCount(el: HTMLElement, selected: number, hidden: number): void {
    el.empty();
    if (selected === 0) return;
    const text = hidden > 0 ? `${selected} selected (${hidden} hidden)` : `${selected} selected`;
    el.createSpan({ cls: 'ronald-task-manager-count', text });
}

/**
 * The row a page below (`direction` 1) or above (-1) the row `current`,
 * scrolling `list` along by as much, so the focus keeps its place on screen
 * wherever the list can scroll that far. A page is the list's visible height
 * less one row. Past either end, the last or first row; without a current
 * row, the first.
 */
export function pageRow(
    list: HTMLElement,
    rows: ReadonlyMap<string, HTMLElement>,
    current: HTMLElement | undefined,
    direction: 1 | -1,
): string | undefined {
    const all = [...rows];
    if (all.length === 0) return undefined;
    if (!current) return all[0]![0];
    const step = list.clientHeight - current.offsetHeight;
    const target = current.offsetTop + direction * step;
    let best = all[0]!;
    for (const row of all) {
        if (Math.abs(row[1].offsetTop - target) < Math.abs(best[1].offsetTop - target)) best = row;
    }
    list.scrollTop += best[1].offsetTop - current.offsetTop;
    return best[0];
}

/** A list element whose rows are drawn by the caller, with the selection marked on them. */
export class RowList {
    readonly el: HTMLElement;
    private rows = new Map<string, HTMLElement>();
    private keys = new WeakMap<HTMLElement, string>();

    constructor(parent: HTMLElement, cls: string) {
        // No aria-label: Obsidian shows it as a tooltip, and over a list that
        // fills the view it would pop up wherever the mouse rests.
        this.el = parent.createDiv({
            cls,
            attr: { tabindex: '0', role: 'listbox', 'aria-multiselectable': 'true' },
        });
    }

    /** The visible rows' keys, in list order. */
    visible(): string[] {
        return [...this.rows.keys()];
    }

    keyOf(row: HTMLElement): string | undefined {
        return this.keys.get(row);
    }

    /**
     * Empty the list and let `render` draw into it, then let `layout` place
     * the focus; when it stays on the same row, so does that row on screen.
     */
    draw(render: (list: HTMLElement) => DrawnRows, selection: Selection, layout: () => void): void {
        const before = selection.focused;
        const anchor = before === undefined ? undefined : this.rows.get(before);
        const offset = anchor ? anchor.offsetTop - this.el.scrollTop : undefined;

        this.el.empty();
        ({ rows: this.rows, keys: this.keys } = render(this.el));

        layout();
        const focused = this.row(selection.focused);
        if (focused && offset !== undefined && selection.focused === before) {
            this.el.scrollTop = focused.offsetTop - offset;
        }
    }

    paint(selection: Selection): void {
        paintRows(this.el, this.rows, selection.focused, selection.selected);
    }

    /** The row of `key`, if it is visible. */
    row(key: string | undefined): HTMLElement | undefined {
        return key === undefined ? undefined : this.rows.get(key);
    }

    /** Scroll just enough to show the row of `key`. */
    reveal(key: string | undefined): void {
        this.row(key)?.scrollIntoView({ block: 'nearest' });
    }

    /** The row a page below or above the focused one; see `pageRow`. */
    page(focused: string | undefined, direction: 1 | -1): string | undefined {
        return pageRow(this.el, this.rows, this.row(focused), direction);
    }
}
