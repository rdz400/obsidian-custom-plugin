import { Notice, TFile } from 'obsidian';

import { todayLink } from '../dayheading';
import { GTD_NOTES, type GtdNote } from '../gtdlist';
import type { ProjectSource } from '../projectlinks';
import type { TaskSettings } from '../settings';
import type { TaskItem } from '../taskitems';
import { type ActionHost, setProject, tagTasks, tickTasks } from './actions';
import type { KeyedTask, TaskKey } from './cards';
import { clearTargets, type ClearTo } from './clearing';
import { deleteTasks } from './deletetasks';
import { findLater } from './later';
import { MoveModal } from './movemodal';
import { moveTasks } from './movetasks';
import { ProjectModal } from './projectmodal';
import { type ProjectLookup, projectOrder, taskProjects } from './projects';
import type { Selection } from './selection';
import { tagCandidates } from './tagedits';
import { TagModal } from './tagmodal';

/**
 * The task manager's commands on its targets (the selection, or the focused
 * task): v, t, p, # and Mod+L, with the modal each asks through; and c and
 * b, which clear today, on targets of their own (clearing.ts).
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
    /** Mark the focus and selection again. */
    paint(): void;
    /** The projects feature; without it no link is a project. */
    projects: ProjectSource | undefined;
    /** Tells which project a link goes to, as the list is drawn now. */
    lookup(): ProjectLookup;
    /** The project picked last with p, by path, while the view is open. */
    lastProject: string | undefined;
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
 * cleared, and the focus, if a task had it, is on the task that followed
 * the first moved one.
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
            if (next !== undefined) view.selection.refocus(next);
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
 * Ask which project the targets belong to, and set it, or take it off with
 * "No project" (§2.17, §3.11). The open projects come in the order of
 * `projectOrder`. The selection stays.
 */
export function openProject(view: CommandView): void {
    const source = view.projects;
    const targets = view.targets();
    if (!source || targets.length === 0) return;
    const { host } = view;
    const lookup = view.lookup();

    const counts = new Map<string, number>();
    for (const note of host.store.snapshots()) {
        for (const task of note.tasks) {
            if (task.done) continue;
            const { own, inherited } = taskProjects(task, lookup);
            for (const { path } of [...own, ...inherited]) counts.set(path, (counts.get(path) ?? 0) + 1);
        }
    }
    const open = source.active().map((file) => ({ file, path: file.path, name: file.basename }));
    const ordered = projectOrder(open, counts, view.lastProject).map(({ file }) => file);

    const projects = targets.map(({ task }) => taskProjects(task, lookup));
    const current = ordered.find((file) => projects.every(({ own }) => own.some((ref) => ref.path === file.path)));
    const offerNone = projects.some(({ own }) => own.length > 0);
    const inherits = projects.filter(({ own, inherited }) => own.length === 0 && inherited.length > 0).length;
    new ProjectModal(host.app, ordered, current, offerNone, targets.length, (project) => {
        if (project) view.lastProject = project.path;
        void setProject(host, targets, project, (file) => source.isProject(file), inherits).then(() => view.paint());
    }).open();
}

/**
 * Delete the targets with their subtasks, without asking. Afterwards the
 * selection is cleared, and the focus, if a task had it, is on the task that
 * followed the first deleted one.
 */
export async function remove(view: CommandView): Promise<void> {
    const targets = view.targets();
    if (targets.length === 0) return;
    const visible = new Set(view.visible());
    const hidden = new Set(targets.filter(({ key }) => !visible.has(key)).map(({ key }) => key));
    const next = view.selection.after(withSubtasks(view, targets));
    if (!(await deleteTasks(view.host, targets, hidden))) return;
    view.selection.clear();
    if (next !== undefined) view.selection.refocus(next);
    view.paint();
}

/**
 * Tick the targets off. They leave the list and the selection, and the focus,
 * if a task had it, goes to the task that followed the first one, or else
 * the one before it.
 */
export async function tick(view: CommandView): Promise<void> {
    const targets = view.targets();
    if (targets.length === 0) return;
    const keys = targets.map(({ key }) => key);
    const visible = view.visible();
    const next = view.selection.after(keys) ?? before(visible, keys);
    const ticked = await tickTasks(view.host, targets);
    for (const key of ticked) view.selection.selected.delete(key);
    if (next !== undefined && ticked.some((key) => visible.includes(key))) view.selection.refocus(next);
    view.paint();
}

/** The visible task before the first of `keys`. */
function before(visible: readonly TaskKey[], keys: readonly TaskKey[]): TaskKey | undefined {
    const going = new Set(keys);
    const first = visible.findIndex((key) => going.has(key));
    return first < 0 ? undefined : visible.slice(0, first).reverse().find((key) => !going.has(key));
}

/**
 * The GTD note `note` is set to, or undefined after a notice saying it isn't
 * set ("Set **Note for today** in settings") or is gone.
 */
function gtdFile(view: CommandView, note: GtdNote['id'], setting: string): TFile | undefined {
    const gtd = GTD_NOTES.find((g) => g.id === note)!;
    const path = view.settings[gtd.key];
    const file = path.length > 0 ? view.host.app.vault.getFileByPath(path) : null;
    if (file) return file;
    new Notice(
        path.length > 0
            ? `${gtd.name} is gone`
            : createFragment((f) => {
                  f.appendText('Set ');
                  f.createEl('strong', { text: setting });
                  f.appendText(' in settings');
              }),
    );
    return undefined;
}

/**
 * Clear today: move its tasks to the end of overview under the day's
 * heading, without the today tag (`c`), or to today's Later section (`b`).
 * They act on the selected tasks in today, or without a selection on every
 * open task in today the list shows, outside Later. Afterwards those tasks
 * are deselected, selected tasks in other notes stay selected, and the
 * focus, if a task had it, is on the task that followed the first moved one.
 */
export async function clear(view: CommandView, to: ClearTo): Promise<void> {
    const { host, settings } = view;
    const today = gtdFile(view, 'today', 'Note for today');
    const overview = to === 'overview' ? gtdFile(view, 'overview', 'Note for overview') : undefined;
    if (!today || (to === 'overview' && !overview)) return;

    const snapshot = host.store.snapshots().find((note) => note.file === today);
    const selected = view.selection.selected.size > 0 ? view.targets() : [];
    const visible = view.visible().flatMap((key) => {
        const task = view.taskOf(key);
        return task ? [{ key, task }] : [];
    });
    const { targets, elsewhere } = clearTargets(
        selected,
        visible,
        today.path,
        snapshot && findLater(snapshot.headings),
    );
    if (targets.length === 0) {
        new Notice(selected.length > 0 ? 'No selected tasks in today' : 'No open tasks in today');
        return;
    }

    const next = view.selection.after(withSubtasks(view, targets));
    const problems = elsewhere > 0 ? [`${elsewhere} not in today, left alone`] : [];
    const moved = overview
        ? await moveTasks(
              host,
              targets,
              overview,
              { kind: 'dayHeading', heading: `## Uit vandaag ${todayLink(host.app)}`, untag: settings.todayTag },
              'overview',
              problems,
          )
        : await moveTasks(host, targets, today, { kind: 'later' }, 'Later', problems);
    if (!moved) return;
    for (const { key } of targets) view.selection.selected.delete(key);
    if (next !== undefined) view.selection.refocus(next);
    view.paint();
}
