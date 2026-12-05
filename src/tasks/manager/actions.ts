import { App, Notice, TFile } from 'obsidian';

import { addMissing, linksOnLine, tagsOnLine } from '../../shared/markdown';
import { isDoneMarker, taskMarker } from '../../shared/taskline';
import {
    findTaskLine,
    setTaskBody,
    setTaskMarker,
    type TaskItem,
    taskText,
} from '../taskitems';
import { type KeyedTask, occurrenceOf, type TaskKey, taskKey } from './cards';
import type { TaskNoteStore } from './store';
import { tagToggle } from './tagedits';
import type { NoteChange, UndoStack } from './undo';
import { readText, stillThere, writeNote } from './writer';

/**
 * The task manager's actions that change task lines: ticking off, tagging,
 * editing, and undoing any action of the view. Moving is in movetasks.ts.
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
    /**
     * A task's line was changed by the view: `task` is how it reads now, under
     * the key `to`. `keep` keeps it in the list even when it is finished.
     */
    rekey(from: TaskKey, to: TaskKey, task: TaskItem, keep: boolean): void;
}

/** "3 tasks", "1 task". */
export function tasksCount(count: number): string {
    return `${count} task${count === 1 ? '' : 's'}`;
}

/** `message`, with how many tasks weren't found added when there are any. */
function withMissing(message: string, missing: number): string {
    return missing === 0 ? message : `${message}; ${missing} not found (changed meanwhile)`;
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
        done: marker !== undefined && isDoneMarker(marker),
        tags: addMissing(tagsOnLine(raw), task.tags.filter((tag) => !ownTags.includes(tag))),
        links: addMissing(linksOnLine(raw), task.links.filter((link) => !ownLinks.includes(link))),
    };
}

/** What changing some task lines did. */
interface LinesChanged {
    changes: NoteChange[];
    changed: number;
    missing: number;
}

/**
 * Change the lines of `tasks` with `change`, one write per note. Lines that
 * `change` leaves as they are aren't written.
 */
async function changeLines(
    host: ActionHost,
    tasks: readonly KeyedTask[],
    change: (line: string) => string,
    keep = false,
): Promise<LinesChanged> {
    const result: LinesChanged = { changes: [], changed: 0, missing: 0 };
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
            const next = change(lines[index]!);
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
        for (const { key, task, index } of edited) {
            const raw = lines[index]!;
            host.rekey(key, taskKey(file.path, raw, occurrenceOf(lines, index)), retask(task, raw, index), keep);
        }
    }
    return result;
}

/**
 * Tick `tasks` off, or reopen them all when every one is finished already.
 * They stay in the list, tinted, until the filter changes.
 */
export async function tickTasks(host: ActionHost, tasks: readonly KeyedTask[]): Promise<void> {
    const reopen = tasks.every(({ task }) => task.done);
    const marker = reopen ? ' ' : 'x';
    const result = await changeLines(host, tasks, (line) => setTaskMarker(line, marker), true);
    const verb = reopen ? 'reopened' : 'ticked off';
    host.undo.push({ label: `${verb} ${tasksCount(result.changed)}`, changes: result.changes });
    if (result.missing > 0) {
        new Notice(withMissing(`${verb[0]!.toUpperCase()}${verb.slice(1)} ${tasksCount(result.changed)}`, result.missing));
    }
}

/**
 * Toggle `#tag` on the lines of `tasks`: taken off all of them when every one
 * has it on its own line, else added to those that lack it.
 */
export async function tagTasks(host: ActionHost, tasks: readonly KeyedTask[], tag: string): Promise<void> {
    const { adding, change } = tagToggle(tasks.map(({ task }) => task.raw), tag);
    const result = await changeLines(host, tasks, change);
    const label = adding
        ? `added #${tag} to ${tasksCount(result.changed)}`
        : `removed #${tag} from ${tasksCount(result.changed)}`;
    host.undo.push({ label, changes: result.changes });
    new Notice(withMissing(`${label[0]!.toUpperCase()}${label.slice(1)}`, result.missing));
}

/**
 * Give `target` the text `body` after its checkbox. When the task changed in
 * its note meanwhile nothing is written, and the text goes to the clipboard,
 * so the typing isn't lost.
 */
export async function editTask(host: ActionHost, target: KeyedTask, body: string): Promise<void> {
    if (body.trim().length === 0) {
        new Notice('A task needs text; use the note to delete it');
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
    const raw = setTaskBody(lines[index]!, body);
    if (raw === lines[index]) return;
    lines[index] = raw;

    const written = await writeNote(host.app, file, text, lines.join('\n'));
    if (!written) return lost();
    host.rekey(target.key, taskKey(file.path, raw, occurrenceOf(lines, index)), retask(target.task, raw, index), false);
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
    // target loses them.
    const failed: string[] = [];
    for (const { file, before, after } of [...action.changes].reverse()) {
        if (!(await writeNote(host.app, file, after, before))) failed.push(file.basename);
    }
    host.undo.pop();
    new Notice(
        failed.length === 0
            ? `Undid: ${action.label}`
            : `Undid ${action.label} except in ${failed.join(', ')}, which changed`,
    );
}
