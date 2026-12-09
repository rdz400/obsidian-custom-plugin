import type { TFile } from 'obsidian';

import { blockIdOf, tagsOnLine } from '../../shared/markdown';
import { listLines } from '../../shared/taskline';
import type { GtdNote } from '../gtdlist';
import type { SectionCache } from '../headingmove';
import { matchesFilter, type TaskFilter } from '../taskfilter';
import { noteTaskItems, type TaskItem } from '../taskitems';
import { compareGroups } from '../taskorder';
import {
    displayText,
    matchesProject,
    NO_PROJECTS,
    type ProjectFilter,
    type ProjectLookup,
    type ProjectRef,
    projectName,
    taskProjects,
} from './projects';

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
        headings: headingsOf(cache),
    };
}

/** The headings in `cache`, in note order. */
export function headingsOf(cache: SectionCache): NoteHeading[] {
    return (cache.headings ?? []).map((h) => ({
        line: h.position.start.line,
        level: h.level,
        text: h.heading,
    }));
}

/** A line of a card: a task, or a heading of the note; `active` when it is the heading filtered on. */
export type Row =
    | { kind: 'heading'; line: number; level: number; text: string; indent: number; active: boolean }
    | {
          kind: 'task';
          key: TaskKey;
          task: TaskItem;
          ownTags: string[];
          inheritedTags: string[];
          /** The block id ending the task's own line, without the `^`. */
          blockId: string | undefined;
          /** The task's text without its project links, which show below it. */
          text: string;
          /**
           * The projects the row shows below the text, an inherited one only
           * when the row above doesn't carry it; `active` when it is the
           * project filtered on.
           */
          projects: { ref: ProjectRef; inherited: boolean; active: boolean }[];
      };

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

/**
 * What the view narrows the list by beyond the query and chips: a heading
 * name (§2.10) and a project (§2.18); and how it tells a project, without
 * which no link is one.
 */
export interface Narrowing {
    heading?: string;
    project?: ProjectFilter;
    projects?: ProjectLookup;
}

/** The notes in card order: the GTD notes first, then the others by name. */
export function inCardOrder(notes: readonly NoteSnapshot[]): NoteSnapshot[] {
    return [...notes].sort(compareGroups);
}

/**
 * The tasks of `note` that take part in the list: the open ones, except
 * those in `ticked`, which the view ticked off and the note hasn't been read
 * again since.
 */
export function listedTasks(note: NoteSnapshot, ticked: ReadonlySet<TaskKey>): KeyedTask[] {
    return note.tasks.flatMap((task, i) => {
        const key = note.keys[i]!;
        return !task.done && !ticked.has(key) ? [{ key, task }] : [];
    });
}

/** A task's row: its own tags, then those it inherits, apart; its text without project links. */
function taskRow({ key, task }: KeyedTask, lookup: ProjectLookup): Extract<Row, { kind: 'task' }> {
    const ownTags = tagsOnLine(task.raw).filter((tag, i, all) => all.indexOf(tag) === i);
    const inheritedTags = task.tags.filter((tag) => !ownTags.includes(tag));
    return {
        kind: 'task',
        key,
        task,
        ownTags,
        inheritedTags,
        blockId: blockIdOf(task.raw)?.id,
        text: displayText(task, lookup),
        projects: [],
    };
}

/**
 * Which projects each task row of a card shows: its own always, an
 * inherited one only when the row it hangs under in the list (the nearest
 * task line above with a smaller depth, no heading line in between) doesn't
 * carry it, own or inherited (§2.17).
 */
function showProjects(rows: readonly Row[], lookup: ProjectLookup, filter: ProjectFilter | undefined): void {
    const active = (ref: ProjectRef) => filter?.kind === 'project' && projectName(filter.name) === projectName(ref.name);
    const above: { depth: number; carries: Set<string> }[] = [];
    for (const row of rows) {
        if (row.kind === 'heading') {
            above.length = 0;
            continue;
        }
        const { depth } = row.task;
        while (above.length > 0 && above[above.length - 1]!.depth >= depth) above.pop();
        const parent = above[above.length - 1]?.carries;
        const { own, inherited } = taskProjects(row.task, lookup);
        row.projects = [
            ...own.map((ref) => ({ ref, inherited: false, active: active(ref) })),
            ...inherited
                .filter((ref) => !parent?.has(ref.path))
                .map((ref) => ({ ref, inherited: true, active: active(ref) })),
        ];
        above.push({ depth, carries: new Set([...own, ...inherited].map((ref) => ref.path)) });
    }
}

/** A heading's name as the heading filter compares it: trimmed, case ignored. */
export function headingName(text: string): string {
    return text.trim().toLowerCase();
}

/**
 * The headings `line` of `note` sits under: its nearest heading above it,
 * then every heading above that at a higher level, nearest first.
 */
export function headingsAbove(note: NoteSnapshot, line: number): NoteHeading[] {
    const above: NoteHeading[] = [];
    let level = Infinity;
    for (let i = note.headings.length - 1; i >= 0; i--) {
        const heading = note.headings[i]!;
        if (heading.line >= line || heading.level >= level) continue;
        above.push(heading);
        level = heading.level;
    }
    return above;
}

/**
 * The listed tasks of `note` (see `listedTasks`) under a heading called
 * `narrowing.heading` and of `narrowing.project`, each when it is set.
 */
export function listedUnder(
    note: NoteSnapshot,
    narrowing: Narrowing,
    ticked: ReadonlySet<TaskKey>,
): KeyedTask[] {
    const { heading, project } = narrowing;
    const lookup = narrowing.projects ?? NO_PROJECTS;
    const name = heading === undefined ? undefined : headingName(heading);
    return listedTasks(note, ticked).filter(
        ({ task }) =>
            (name === undefined || headingsAbove(note, task.line).some((h) => headingName(h.text) === name)) &&
            (project === undefined || matchesProject(taskProjects(task, lookup), project)),
    );
}

/**
 * The headings of `note` to show above `visible`, its visible tasks: those
 * whose section holds one, or all of them with `all`. A section runs to the
 * next heading of the same or a higher level, so a heading shows when its
 * tasks all sit under a deeper one. Each is indented a step per level below
 * the note's highest.
 */
function visibleHeadings(
    note: NoteSnapshot,
    visible: readonly KeyedTask[],
    active: string | undefined,
    all: boolean,
): Row[] {
    const top = Math.min(...note.headings.map((h) => h.level));
    return note.headings.flatMap((heading, i): Row[] => {
        const next = note.headings.slice(i + 1).find((h) => h.level <= heading.level);
        const end = next?.line ?? Infinity;
        const holds = all || visible.some(({ task }) => task.line > heading.line && task.line < end);
        const isActive = active !== undefined && headingName(heading.text) === active;
        return holds ? [{ kind: 'heading', ...heading, indent: heading.level - top, active: isActive }] : [];
    });
}

/**
 * Whether nothing narrows the list down for empty headings: no query, no tag
 * chip, no heading filter and no project filter. GTD chips don't count; they
 * only choose notes.
 */
export function isUnfiltered(filter: TaskFilter, narrowing: Narrowing): boolean {
    return (
        filter.query.length === 0 &&
        filter.tags.size === 0 &&
        narrowing.heading === undefined &&
        narrowing.project === undefined
    );
}

/** Whether `note` is one of the GTD notes chosen with the chips, or none is chosen. */
function inChosenNotes(note: NoteSnapshot, filter: TaskFilter): boolean {
    return filter.notes.size === 0 || (note.gtd !== undefined && filter.notes.has(note.gtd));
}

/**
 * The cards to draw: the tasks that pass `filter` and `narrowing` (the
 * heading and project filters, when set), with their headings, in card and
 * note order. With `emptyHeadings`, while the list is unfiltered
 * (`isUnfiltered`), every heading shows, and a note with headings but no
 * visible task gets a card.
 */
export function buildCards(
    notes: readonly NoteSnapshot[],
    filter: TaskFilter,
    narrowing: Narrowing,
    ticked: ReadonlySet<TaskKey>,
    emptyHeadings = false,
): Card[] {
    const cards: Card[] = [];
    const lookup = narrowing.projects ?? NO_PROJECTS;
    const active = narrowing.heading === undefined ? undefined : headingName(narrowing.heading);
    const allHeadings = emptyHeadings && isUnfiltered(filter, narrowing);
    for (const note of inCardOrder(notes)) {
        const visible = listedUnder(note, narrowing, ticked).filter(({ task }) => matchesFilter(task, filter));
        const showsHeadings = allHeadings && note.headings.length > 0 && inChosenNotes(note, filter);
        if (visible.length === 0 && !showsHeadings) continue;

        const tasks = visible.map((task) => taskRow(task, lookup));
        const rows: Row[] = [...visibleHeadings(note, visible, active, showsHeadings), ...tasks];
        const lineOf = (row: Row) => (row.kind === 'heading' ? row.line : row.task.line);
        rows.sort((a, b) => lineOf(a) - lineOf(b));
        showProjects(rows, lookup, narrowing.project);
        cards.push({ file: note.file, gtd: note.gtd, rows });
    }
    return cards;
}
