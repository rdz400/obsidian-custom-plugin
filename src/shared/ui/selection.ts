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

    /**
     * After a redraw: `visible` are the task lines in order, `exists` tells
     * whether a task is still in its note. Selected tasks that are gone drop
     * out. The focus stays on its task, or else goes to the task now at its
     * old place, or the last one; without a focus there is still none.
     */
    layout(visible: readonly TaskKey[], exists: (key: TaskKey) => boolean): void {
        for (const key of [...this.selected]) {
            if (!exists(key)) this.selected.delete(key);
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
        if (this.selected.has(key)) this.selected.delete(key);
        else this.selected.add(key);
    }

    /** Select every visible task. */
    selectAll(): void {
        for (const key of this.visible) this.selected.add(key);
    }

    /** Clear the selection; false when nothing was selected. */
    clear(): boolean {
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
