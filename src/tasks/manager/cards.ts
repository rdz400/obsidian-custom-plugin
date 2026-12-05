import type { TFile } from 'obsidian';

import { tagsOnLine } from '../../shared/markdown';
import { listLines } from '../../shared/taskline';
import type { GtdNote } from '../gtdlist';
import type { SectionCache } from '../headingmove';
import { matchesFilter, type TaskFilter } from '../taskfilter';
import { noteTaskItems, type TaskItem } from '../taskitems';
import { compareGroups } from '../taskorder';

/**
 * What the task manager draws: the task notes as it last read them, and the
 * cards and rows made from them. Nothing here writes; see writer.ts.
 */

/**
 * A task, known across redraws by its note, its line's text and which of the
 * lines with that exact text in the note it is (0 for nearly every task).
 */
export type TaskKey = string;

export function taskKey(path: string, raw: string, occurrence: number): TaskKey {
    return `${path}\n${raw}\n${occurrence}`;
}

/** How many of the lines before `index` read exactly as line `index` does. */
export function occurrenceOf(lines: readonly string[], index: number): number {
    let count = 0;
    for (let i = 0; i < index; i++) if (lines[i] === lines[index]) count++;
    return count;
}

/** A heading of a task note. */
export interface NoteHeading {
    line: number;
    level: number;
    text: string;
}

/** One task note as the view last read it. Display only: writes never trust its lines. */
export interface NoteSnapshot {
    file: TFile;
    gtd: GtdNote['id'] | undefined;
    /** The note's tasks, in note order. */
    tasks: TaskItem[];
    /** The key of each task in `tasks`, in the same order. */
    keys: TaskKey[];
    headings: NoteHeading[];
}

/** The snapshot of `file`, from its text and the cache made from exactly that text. */
export function snapshotOf(
    file: TFile,
    gtd: GtdNote['id'] | undefined,
    text: string,
    cache: SectionCache,
): NoteSnapshot {
    const lines = text.split('\n');
    const tasks = noteTaskItems(file, gtd, listLines(cache.listItems ?? [], lines));

    // One pass counting each line's earlier twins, rather than one per task.
    const seen = new Map<string, number>();
    const occurrence: number[] = lines.map((line) => {
        const count = seen.get(line) ?? 0;
        seen.set(line, count + 1);
        return count;
    });

    return {
        file,
        gtd,
        tasks,
        keys: tasks.map((task) => taskKey(file.path, task.raw, occurrence[task.line] ?? 0)),
        headings: (cache.headings ?? []).map((h) => ({
            line: h.position.start.line,
            level: h.level,
            text: h.heading,
        })),
    };
}

/** A line of a card: a task, or a heading of the note. */
export type Row =
    | { kind: 'heading'; line: number; level: number; text: string; indent: number }
    | { kind: 'task'; key: TaskKey; task: TaskItem; ownTags: string[]; inheritedTags: string[] };

/** One task note's card. */
export interface Card {
    file: TFile;
    gtd: GtdNote['id'] | undefined;
    rows: Row[];
}

/** A task with its key. */
export interface KeyedTask {
    key: TaskKey;
    task: TaskItem;
}

/** The notes in card order: the GTD notes first, then the others by name. */
export function inCardOrder(notes: readonly NoteSnapshot[]): NoteSnapshot[] {
    return [...notes].sort(compareGroups);
}

/**
 * The tasks of `note` that take part in the list: the open ones, and the
 * finished ones in `keepVisible`, which were ticked off in the view.
 */
export function listedTasks(note: NoteSnapshot, keepVisible: ReadonlySet<TaskKey>): KeyedTask[] {
    return note.tasks.flatMap((task, i) => {
        const key = note.keys[i]!;
        return !task.done || keepVisible.has(key) ? [{ key, task }] : [];
    });
}

/** A task's row: its own tags, then those it inherits, apart. */
function taskRow({ key, task }: KeyedTask): Row {
    const ownTags = tagsOnLine(task.raw).filter((tag, i, all) => all.indexOf(tag) === i);
    const inheritedTags = task.tags.filter((tag) => !ownTags.includes(tag));
    return { kind: 'task', key, task, ownTags, inheritedTags };
}

/**
 * The headings of `note` to show above `visible`, its visible tasks: those
 * whose section holds one. A section runs to the next heading of the same or
 * a higher level, so a heading shows when its tasks all sit under a deeper
 * one. Each is indented a step per level below the note's highest.
 */
function visibleHeadings(note: NoteSnapshot, visible: readonly KeyedTask[]): Row[] {
    const top = Math.min(...note.headings.map((h) => h.level));
    return note.headings.flatMap((heading, i): Row[] => {
        const next = note.headings.slice(i + 1).find((h) => h.level <= heading.level);
        const end = next?.line ?? Infinity;
        const holds = visible.some(({ task }) => task.line > heading.line && task.line < end);
        return holds ? [{ kind: 'heading', ...heading, indent: heading.level - top }] : [];
    });
}

/** The cards to draw: the tasks that pass `filter`, with their headings, in card and note order. */
export function buildCards(
    notes: readonly NoteSnapshot[],
    filter: TaskFilter,
    keepVisible: ReadonlySet<TaskKey>,
): Card[] {
    const cards: Card[] = [];
    for (const note of inCardOrder(notes)) {
        const visible = listedTasks(note, keepVisible).filter(({ task }) =>
            matchesFilter(task, filter),
        );
        if (visible.length === 0) continue;

        const rows = [...visibleHeadings(note, visible), ...visible.map(taskRow)];
        const lineOf = (row: Row) => (row.kind === 'heading' ? row.line : row.task.line);
        rows.sort((a, b) => lineOf(a) - lineOf(b));
        cards.push({ file: note.file, gtd: note.gtd, rows });
    }
    return cards;
}
