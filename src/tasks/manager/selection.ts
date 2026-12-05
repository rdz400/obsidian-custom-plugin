import type { TaskKey } from './cards';

/**
 * The cursor and the selection of the task manager, by task key, so both
 * outlive a redraw: after one, `layout` keeps what still exists and puts the
 * cursor back.
 *
 * The cursor is one visible task. The selection is any set of tasks, visible
 * or filtered out. A command acts on the selection, or on the cursor task
 * when nothing is selected.
 */
export class Selection {
    /** The task under the cursor; undefined while no task is visible. */
    cursor: TaskKey | undefined = undefined;
    readonly selected = new Set<TaskKey>();
    /** The visible tasks, in list order, as of the last layout. */
    private visible: TaskKey[] = [];
    private visibleSet = new Set<TaskKey>();
    /** Where the cursor was in `visible`, to fall back on when its task goes. */
    private cursorIndex = 0;

    /**
     * After a redraw: `visible` are the task lines in order, `exists` tells
     * whether a task is still in its note. Selected tasks that are gone drop
     * out; the cursor stays on its task, or else goes to the task now at its
     * old place, or the last one.
     */
    layout(visible: readonly TaskKey[], exists: (key: TaskKey) => boolean): void {
        for (const key of [...this.selected]) {
            if (!exists(key)) this.selected.delete(key);
        }
        this.visible = [...visible];
        this.visibleSet = new Set(visible);
        if (this.cursor !== undefined && this.visibleSet.has(this.cursor)) {
            this.cursorIndex = this.visible.indexOf(this.cursor);
            return;
        }
        this.cursorIndex = Math.max(0, Math.min(this.cursorIndex, this.visible.length - 1));
        this.cursor = this.visible[this.cursorIndex];
    }

    /** Move the cursor `delta` tasks down (or up), stopping at either end. */
    move(delta: number): void {
        if (this.visible.length === 0) return;
        const index = this.cursor === undefined ? -1 : this.visible.indexOf(this.cursor);
        const next = index < 0 ? 0 : Math.max(0, Math.min(this.visible.length - 1, index + delta));
        this.setCursor(this.visible[next]!);
    }

    /** Put the cursor on `key`, a visible task. */
    setCursor(key: TaskKey): void {
        if (!this.visibleSet.has(key)) return;
        this.cursor = key;
        this.cursorIndex = this.visible.indexOf(key);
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
     * selected and under the cursor before the note is read again.
     */
    rekey(from: TaskKey, to: TaskKey): void {
        if (from === to) return;
        if (this.selected.delete(from)) this.selected.add(to);
        if (this.cursor === from) this.cursor = to;
        const index = this.visible.indexOf(from);
        if (index >= 0) {
            this.visible[index] = to;
            this.visibleSet.delete(from);
            this.visibleSet.add(to);
        }
    }

    /**
     * What a command acts on: the selection, in the order `rank` gives (the
     * list order, hidden tasks included), or the cursor task when nothing is
     * selected. Empty when there is neither.
     */
    targets(rank: (key: TaskKey) => number): TaskKey[] {
        if (this.selected.size > 0) return [...this.selected].sort((a, b) => rank(a) - rank(b));
        return this.cursor === undefined ? [] : [this.cursor];
    }

    /** The visible task after the last of `keys`, for the cursor once they have moved away. */
    after(keys: readonly TaskKey[]): TaskKey | undefined {
        const moving = new Set(keys);
        const first = this.visible.findIndex((key) => moving.has(key));
        if (first < 0) return undefined;
        return this.visible.slice(first).find((key) => !moving.has(key));
    }
}
