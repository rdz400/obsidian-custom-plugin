import { App, Notice, TFile } from 'obsidian';

import { addMissing, linksOnLine, tagsOnLine } from '../../shared/markdown';
import { isClosedMarker, taskMarker } from '../../shared/taskline';
import { setProjectLink } from '../projectlinks';
import {
    findTaskLine,
    setEditableBody,
    setTaskMarker,
    type TaskItem,
    taskText,
} from '../taskitems';
import { type KeyedTask, occurrenceOf, type TaskKey, taskKey } from './cards';
import type { TaskNoteStore } from './store';
import { applyTagChanges, type TagChanges } from './tagedits';
import type { NoteChange, UndoStack } from './undo';
import { readText, stillThere, writeNote } from './writer';

/**
 * The task manager's actions that change task lines: ticking off, tagging,
 * setting the project, editing, and undoing any action of the view. Moving
 * is in movetasks.ts.
 *
 * Each reads the note as it is now, finds every task again by its line's
 * text, and writes once per note, guarded: a note that changed meanwhile is
 * left alone, and the tasks in it are reported as not found.
 */

/** What an action needs from the view. */
export interface ActionHost {
    app: App;
    store: TaskNoteStore;
    undo: UndoStack;
    /** A task's line was changed by the view: `task` is how it reads now, under the key `to`. */
    rekey(from: TaskKey, to: TaskKey, task: TaskItem): void;
    /**
     * The view ticked off `keys`, tasks of `file`, and the write went
     * through: they leave the list until the note is read again.
     */
    hide(file: TFile, keys: readonly TaskKey[]): void;
}

/** "3 tasks", "1 task". */
export function tasksCount(count: number): string {
    return `${count} task${count === 1 ? '' : 's'}`;
}

/** `message`, with how many tasks weren't found added when there are any. */
function withMissing(message: string, missing: number): string {
    return missing === 0 ? message : `${message}; ${missing} not found (changed meanwhile)`;
}

/** `message` with `problems` after it, each where its count isn't 0. */
function withProblems(message: string, problems: readonly [number, string][]): string {
    const parts = problems.filter(([count]) => count > 0).map(([count, text]) => `${count} ${text}`);
    return [message, ...parts].join('; ');
}

/** `tasks` by the note they are in, in the order the notes first come up. */
export function byNote<T extends KeyedTask>(tasks: readonly T[]): Map<TFile, T[]> {
    const notes = new Map<TFile, T[]>();
    for (const task of tasks) {
        const list = notes.get(task.task.file) ?? [];
        list.push(task);
        notes.set(task.task.file, list);
    }
    return notes;
}

/** `task` as it reads with `raw` on line `line`; inherited tags and links stay. */
function retask(task: TaskItem, raw: string, line: number): TaskItem {
    const ownTags = tagsOnLine(task.raw);
    const ownLinks = linksOnLine(task.raw);
    const marker = taskMarker(raw);
    return {
        ...task,
        raw,
        line,
        text: taskText(raw),
        done: marker !== undefined && isClosedMarker(marker),
        tags: addMissing(tagsOnLine(raw), task.tags.filter((tag) => !ownTags.includes(tag))),
        links: addMissing(linksOnLine(raw), task.links.filter((link) => !ownLinks.includes(link))),
    };
}

/** What changing some task lines did. */
interface LinesChanged {
    changes: NoteChange[];
    changed: number;
    missing: number;
    /** The keys, as they were, of the tasks whose lines were changed. */
    keys: TaskKey[];
}

/**
 * Change the lines of `tasks` with `change`, which gets each line with its
 * note, one write per note. Lines that `change` leaves as they are aren't
 * written. Once a note is written, its tasks are rekeyed, or with `hide`
 * taken out of the list.
 */
async function changeLines(
    host: ActionHost,
    tasks: readonly KeyedTask[],
    change: (line: string, file: TFile) => string,
    hide = false,
): Promise<LinesChanged> {
    const result: LinesChanged = { changes: [], changed: 0, missing: 0, keys: [] };
    for (const [file, inNote] of byNote(tasks)) {
        if (!stillThere(host.app, file)) {
            result.missing += inNote.length;
            continue;
        }
        const text = await readText(host.app, file);
        const lines = text.split('\n');
        const edited: { key: TaskKey; task: TaskItem; index: number }[] = [];
        for (const { key, task } of inNote) {
            const index = findTaskLine(lines, task);
            if (index === undefined) {
                result.missing++;
                continue;
            }
            const next = change(lines[index]!, file);
            if (next === lines[index]) continue;
            lines[index] = next;
            edited.push({ key, task, index });
        }
        if (edited.length === 0) continue;

        const written = await writeNote(host.app, file, text, lines.join('\n'));
        if (!written) {
            result.missing += edited.length;
            continue;
        }
        result.changes.push(written);
        result.changed += edited.length;
        result.keys.push(...edited.map(({ key }) => key));
        if (hide) {
            host.hide(file, edited.map(({ key }) => key));
            continue;
        }
        for (const { key, task, index } of edited) {
            const raw = lines[index]!;
            host.rekey(key, taskKey(file.path, raw, occurrenceOf(lines, index)), retask(task, raw, index));
        }
    }
    return result;
}

/**
 * Tick `tasks` off. Each note's tasks leave the list as soon as its write has
 * gone through, not before; Mod+Z brings them back. The keys of the tasks
 * ticked off.
 */
export async function tickTasks(host: ActionHost, tasks: readonly KeyedTask[]): Promise<TaskKey[]> {
    const result = await changeLines(host, tasks, (line) => setTaskMarker(line, 'x'), true);
    host.undo.push({ label: `ticked off ${tasksCount(result.changed)}`, changes: result.changes });
    if (result.missing > 0) new Notice(withMissing(`Ticked off ${tasksCount(result.changed)}`, result.missing));
    return result.keys;
}

/**
 * Apply the tag modal's `changes` to the lines of `tasks`, as one action:
 * the tags to remove come off, the tags to add go on where they are missing.
 */
export async function tagTasks(host: ActionHost, tasks: readonly KeyedTask[], changes: TagChanges): Promise<void> {
    const result = await changeLines(host, tasks, (line) => applyTagChanges(line, changes));
    const summary = [...changes].map(([tag, change]) => `${change === 'add' ? '+' : '−'}#${tag}`).join(' ');
    const label = `tagged ${tasksCount(result.changed)}: ${summary}`;
    host.undo.push({ label, changes: result.changes });
    new Notice(withMissing(`T${label.slice(1)}`, result.missing));
}

/**
 * Make `project` the one project of `tasks`, or with none take their project
 * links off, as one action (§3.11). Each line is read as it is now, and its
 * links are resolved again: only those to a project note go. A task that
 * would be left without text keeps its project; `inherits` counts the
 * targets whose project is only inherited, which this can't take off.
 */
export async function setProject(
    host: ActionHost,
    tasks: readonly KeyedTask[],
    project: TFile | undefined,
    isProject: (file: TFile) => boolean,
    inherits = 0,
): Promise<void> {
    const { metadataCache } = host.app;
    let bare = 0;
    const result = await changeLines(host, tasks, (line, file) => {
        const projectOf = (target: string) => {
            const dest = metadataCache.getFirstLinkpathDest(target, file.path);
            return dest && isProject(dest) ? dest.path : undefined;
        };
        // A wikilink whatever the vault's link setting: only those are read on task lines.
        const chosen = project && {
            link: `[[${metadataCache.fileToLinktext(project, file.path, true)}]]`,
            path: project.path,
        };
        const next = setProjectLink(line, chosen, projectOf);
        if (!project && next !== line && taskText(next).length === 0) {
            bare++;
            return line;
        }
        return next;
    });
    const count = tasksCount(result.changed);
    const label = project ? `set project of ${count} to ${project.basename}` : `removed the project from ${count}`;
    host.undo.push({ label, changes: result.changes });
    const problems: [number, string][] = [
        [result.missing, 'not found (changed meanwhile)'],
        [bare, 'left alone: nothing but its project'],
        [project ? 0 : inherits, `${inherits === 1 ? 'inherits' : 'inherit'} it, left alone`],
    ];
    let done = `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
    if (result.changed === 0) {
        if (problems.some(([n]) => n > 0)) done = 'Nothing changed';
        else done = project ? `Already in ${project.basename}` : 'No project to remove';
    }
    new Notice(withProblems(done, problems));
}

/**
 * Give `target` the text `body` after its checkbox. When the task changed in
 * its note meanwhile nothing is written, and the text goes to the clipboard,
 * so the typing isn't lost.
 */
export async function editTask(host: ActionHost, target: KeyedTask, body: string): Promise<void> {
    if (body.trim().length === 0) {
        new Notice('A task needs text; delete it instead');
        return;
    }
    const { file } = target.task;
    const lost = () => {
        void navigator.clipboard.writeText(body);
        new Notice(`Task changed in ${file.basename}; your text is on the clipboard`);
    };
    if (!stillThere(host.app, file)) return lost();

    const text = await readText(host.app, file);
    const lines = text.split('\n');
    const index = findTaskLine(lines, target.task);
    if (index === undefined) return lost();
    // The block id goes back at the end, as it was (§2.16).
    const raw = setEditableBody(lines[index]!, body);
    if (raw === lines[index]) return;
    lines[index] = raw;

    const written = await writeNote(host.app, file, text, lines.join('\n'));
    if (!written) return lost();
    host.rekey(target.key, taskKey(file.path, raw, occurrenceOf(lines, index)), retask(target.task, raw, index));
    host.undo.push({ label: `edited a task in ${file.basename}`, changes: [written] });
}

/**
 * Undo the view's newest action, all or nothing: only while every note it
 * wrote still reads as it left it is each put back. Otherwise nothing is
 * written and the action stays, so a move is never half undone.
 */
export async function undoLast(host: ActionHost): Promise<void> {
    const action = host.undo.peek();
    if (!action) return;
    for (const { file, after } of action.changes) {
        if (!stillThere(host.app, file) || (await readText(host.app, file)) !== after) {
            new Notice(`Can't undo: ${file.basename} changed since`);
            return;
        }
    }
    // The sources of a move first: they get the tasks back before the
    // target loses them. A note can still change between the check above and
    // its write; then the undo stops there, before the target loses anything,
    // and the notes already put back are redone, so it stays all or nothing.
    const undone: NoteChange[] = [];
    for (const change of [...action.changes].reverse()) {
        if (await writeNote(host.app, change.file, change.after, change.before)) {
            undone.push(change);
            continue;
        }
        const stuck: string[] = [];
        for (const { file, before, after } of undone.reverse()) {
            if (!(await writeNote(host.app, file, before, after))) stuck.push(file.basename);
        }
        if (stuck.length === 0) {
            new Notice(`Can't undo: ${change.file.basename} changed since`);
        } else {
            // Those notes changed too, so they stay undone. After a move
            // nothing is lost: their tasks are back, and still in the target.
            host.undo.pop();
            new Notice(`Undid ${action.label} only in ${stuck.join(', ')}: ${change.file.basename} changed since`);
        }
        return;
    }
    host.undo.pop();
    new Notice(`Undid: ${action.label}`);
}
