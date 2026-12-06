import { GTD_NOTES } from '../gtdlist';
import type { TaskSettings } from '../settings';
import type { TaskItem } from '../taskitems';
import { type ActionHost, tagTasks, tickTasks } from './actions';
import type { KeyedTask, TaskKey } from './cards';
import { deleteTasks } from './deletetasks';
import { MoveModal } from './movemodal';
import { moveTasks } from './movetasks';
import type { Selection } from './selection';
import { tagCandidates } from './tagedits';
import { TagModal } from './tagmodal';

/**
 * The task manager's commands on its targets (the selection, or the cursor
 * task): v, t, # and Mod+L, with the modal each asks through.
 */

/** What a command needs from the view. */
export interface CommandView {
    host: ActionHost;
    selection: Selection;
    settings: TaskSettings;
    /** The tasks a command acts on, in list order. */
    targets(): KeyedTask[];
    taskOf(key: TaskKey): TaskItem | undefined;
    /** The visible tasks, in list order. */
    visible(): TaskKey[];
    /** Mark the cursor and selection again. */
    paint(): void;
}

/**
 * The keys of `targets` and of the visible subtasks that move along with
 * them: the tasks right below one, deeper, in the same note.
 */
function withSubtasks(view: CommandView, targets: readonly KeyedTask[]): TaskKey[] {
    const moving = new Set(targets.map(({ key }) => key));
    let parent: TaskItem | undefined;
    for (const key of view.visible()) {
        const task = view.taskOf(key);
        if (!task) continue;
        if (parent && task.file === parent.file && task.depth > parent.depth) moving.add(key);
        else parent = moving.has(key) ? task : undefined;
    }
    return [...moving];
}

/**
 * Ask where to move the targets and move them. Afterwards the selection is
 * cleared and the cursor is on the task that followed the first moved one.
 */
export function openMove(view: CommandView): void {
    const targets = view.targets();
    if (targets.length === 0) return;
    const { host } = view;
    new MoveModal(host.app, host.store.snapshots(), targets.length, (file, target, name) => {
        void (async () => {
            const next = view.selection.after(withSubtasks(view, targets));
            if (!(await moveTasks(host, targets, file, target, name))) return;
            view.selection.clear();
            if (next !== undefined) view.selection.setCursor(next);
            view.paint();
        })();
    }).open();
}

/** Ask which tags to add to or remove from the targets, and change them. The selection stays. */
export function openTag(view: CommandView): void {
    const targets = view.targets();
    if (targets.length === 0) return;
    const { host, settings } = view;
    const candidates = tagCandidates(
        [
            settings.taskFilterTags.map((chip) => chip.value),
            settings.insertTags,
            GTD_NOTES.map((note) => settings[note.tagKey]),
        ],
        host.store.snapshots().flatMap((note) => note.tasks.map((task) => task.raw)),
    );
    const lines = targets.map(({ task }) => task.raw);
    new TagModal(host.app, candidates, lines, targets.length, (changes) => {
        void tagTasks(host, targets, changes).then(() => view.paint());
    }).open();
}

/**
 * Delete the targets with their subtasks, without asking. Afterwards the
 * selection is cleared and the cursor is on the task that followed the
 * first deleted one.
 */
export async function remove(view: CommandView): Promise<void> {
    const targets = view.targets();
    if (targets.length === 0) return;
    const visible = new Set(view.visible());
    const hidden = new Set(targets.filter(({ key }) => !visible.has(key)).map(({ key }) => key));
    const next = view.selection.after(withSubtasks(view, targets));
    if (!(await deleteTasks(view.host, targets, hidden))) return;
    view.selection.clear();
    if (next !== undefined) view.selection.setCursor(next);
    view.paint();
}

/** Tick the targets off, or reopen them. */
export async function tick(view: CommandView): Promise<void> {
    const targets = view.targets();
    if (targets.length === 0) return;
    await tickTasks(view.host, targets);
    view.paint();
}
