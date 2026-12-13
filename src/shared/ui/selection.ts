/** What a row of a list with a selection is known by across redraws: a task key, a note path. */
type TaskKey = string;

/**
 * The focus and the selection of a list of rows (the task manager's tasks,
 * the project manager's projects), by key, so both outlive a redraw: after
 * one, `layout` keeps what still exists and puts the focus back.
 *
 * The focus is one visible task, or none: the view opens without it, and
 * dismissing it (Escape, a click elsewhere, the focus going to another
 * control) leaves the selection as it is. The selection is any set of tasks,
 * visible or filtered out. The two are independent: focusing a task never
 * selects it. A command acts on the selection, or on the focused task when
 * nothing is selected.
 *
 * A range (Shift+↓/↑, Shift+click) runs from an anchor, the task focused
 * when it started, to the focus: extending selects every visible task in
 * between, and going back toward the anchor deselects the visible ones it
 * passed again, but never one that was selected before the range started.
 * Any other change of the focus or the selection ends the range; the next
 * Shift+↓ starts a new one at the focus.
 */
export class Selection {
    /** The focused task; undefined while none is, or no task is visible. */
    focused: TaskKey | undefined = undefined;
    readonly selected = new Set<TaskKey>();
    /** The visible tasks, in list order, as of the last layout. */
    private visible: TaskKey[] = [];
    private visibleSet = new Set<TaskKey>();
    /** Where the focus was in `visible`, to fall back on when its task goes. */
    private focusIndex = 0;
    /** Where the range started; undefined while there is none. */
    private anchor: TaskKey | undefined = undefined;
    /** Where the range put the focus: once the focus is elsewhere, the range has ended. */
    private rangeEnd: TaskKey | undefined = undefined;
    /** The selection when the range started, which shrinking it leaves alone. */
    private base = new Set<TaskKey>();
    /** The tasks between the anchor and the focus, as last extended. */
    private range = new Set<TaskKey>();

    /**
     * After a redraw: `visible` are the task lines in order, `exists` tells
     * whether a task is still in its note. Selected tasks that are gone drop
     * out. The focus stays on its task, or else goes to the task now at its
     * old place, or the last one; without a focus there is still none. A
     * list that changed (a filter, a task moving in, out or elsewhere) ends
     * the range, which would otherwise span other tasks than it did.
     */
    layout(visible: readonly TaskKey[], exists: (key: TaskKey) => boolean): void {
        for (const key of [...this.selected]) {
            if (!exists(key)) this.selected.delete(key);
        }
        if (visible.length !== this.visible.length || visible.some((key, i) => key !== this.visible[i])) {
            this.endRange();
        }
        this.visible = [...visible];
        this.visibleSet = new Set(visible);
        if (this.focused === undefined) return;
        if (this.visibleSet.has(this.focused)) {
            this.focusIndex = this.visible.indexOf(this.focused);
            return;
        }
        this.focusIndex = Math.max(0, Math.min(this.focusIndex, this.visible.length - 1));
        this.focused = this.visible[this.focusIndex];
    }

    /**
     * Move the focus `delta` tasks down (or up), stopping at either end.
     * Without a focus, either way goes to the first task.
     */
    move(delta: number): void {
        if (this.visible.length === 0) return;
        const index = this.focused === undefined ? -1 : this.visible.indexOf(this.focused);
        const next = index < 0 ? 0 : Math.max(0, Math.min(this.visible.length - 1, index + delta));
        this.setFocus(this.visible[next]!);
    }

    /**
     * Extend the range `delta` tasks down (or up), stopping at either end;
     * see the class. Without a focus, either way focuses and selects the
     * first task.
     */
    extend(delta: number): void {
        if (this.visible.length === 0) return;
        const index = this.focused === undefined ? -1 : this.visible.indexOf(this.focused);
        const next = index < 0 ? 0 : Math.max(0, Math.min(this.visible.length - 1, index + delta));
        this.extendTo(this.visible[next]!);
    }

    /**
     * Extend the range to `key`, a visible task, and focus it: every visible
     * task from the anchor to it is selected. Without a range going, one
     * starts at the focus, or at `key` when nothing is focused.
     */
    extendTo(key: TaskKey): void {
        if (!this.visibleSet.has(key)) return;
        const going =
            this.anchor !== undefined &&
            this.focused !== undefined &&
            this.focused === this.rangeEnd;
        if (!going) {
            this.anchor = this.focused ?? key;
            this.base = new Set(this.selected);
            this.range = new Set();
        }
        const from = this.visible.indexOf(this.anchor!);
        const to = this.visible.indexOf(key);
        const next = new Set(this.visible.slice(Math.min(from, to), Math.max(from, to) + 1));
        for (const passed of this.range) {
            if (!next.has(passed) && !this.base.has(passed)) this.selected.delete(passed);
        }
        for (const covered of next) this.selected.add(covered);
        this.range = next;
        this.focused = key;
        this.focusIndex = to;
        this.rangeEnd = key;
    }

    /** End the range, so the next extension starts a new one at the focus. */
    private endRange(): void {
        this.anchor = undefined;
        this.rangeEnd = undefined;
    }

    /** Focus `key`, a visible task. */
    setFocus(key: TaskKey): void {
        if (!this.visibleSet.has(key)) return;
        this.focused = key;
        this.focusIndex = this.visible.indexOf(key);
    }

    /**
     * After the focused task moved away: focus `key` instead, the task that
     * followed it. Without a focus there is still none.
     */
    refocus(key: TaskKey): void {
        if (this.focused !== undefined) this.setFocus(key);
    }

    /** Dismiss the focus, leaving the selection as it is; false when nothing had it. */
    clearFocus(): boolean {
        const had = this.focused !== undefined;
        this.focused = undefined;
        return had;
    }

    /** Select `key`, or deselect it when it is selected. */
    toggle(key: TaskKey): void {
        this.endRange();
        if (this.selected.has(key)) this.selected.delete(key);
        else this.selected.add(key);
    }

    /** Select every visible task. */
    selectAll(): void {
        this.endRange();
        for (const key of this.visible) this.selected.add(key);
    }

    /** Clear the selection; false when nothing was selected. */
    clear(): boolean {
        this.endRange();
        const had = this.selected.size > 0;
        this.selected.clear();
        return had;
    }

    /** The selected tasks that the filter hides. */
    hiddenCount(): number {
        return [...this.selected].filter((key) => !this.visibleSet.has(key)).length;
    }

    /**
     * Give a task the key it has after the view changed its line, so it stays
     * selected and focused before the note is read again.
     */
    rekey(from: TaskKey, to: TaskKey): void {
        if (from === to) return;
        if (this.selected.delete(from)) this.selected.add(to);
        if (this.focused === from) this.focused = to;
        if (this.anchor === from) this.anchor = to;
        if (this.rangeEnd === from) this.rangeEnd = to;
        if (this.base.delete(from)) this.base.add(to);
        if (this.range.delete(from)) this.range.add(to);
        const index = this.visible.indexOf(from);
        if (index >= 0) {
            this.visible[index] = to;
            this.visibleSet.delete(from);
            this.visibleSet.add(to);
        }
    }

    /**
     * What a command acts on: the selection, in the order `rank` gives (the
     * list order, hidden tasks included), or the focused task when nothing is
     * selected. Empty when there is neither.
     */
    targets(rank: (key: TaskKey) => number): TaskKey[] {
        if (this.selected.size > 0) return [...this.selected].sort((a, b) => rank(a) - rank(b));
        return this.focused === undefined ? [] : [this.focused];
    }

    /** The visible task after the last of `keys`, for the focus once they have moved away. */
    after(keys: readonly TaskKey[]): TaskKey | undefined {
        const moving = new Set(keys);
        const first = this.visible.findIndex((key) => moving.has(key));
        if (first < 0) return undefined;
        return this.visible.slice(first).find((key) => !moving.has(key));
    }
}
