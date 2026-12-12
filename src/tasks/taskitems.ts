import type { TFile } from 'obsidian';

import { blockIdOf, LINK_RE, TAG_RE, withoutBlockId } from '../shared/markdown';
import { isClosedMarker, type ListLine } from '../shared/taskline';
import type { GtdNote } from './gtdnotes';

/**
 * The tasks of the task notes as the task search shows them, and the edits
 * made to a task's line.
 *
 * Nothing here needs Obsidian, so the tests can build tasks from a note's
 * text; reading them from the vault is `collectTaskNoteTasks` in tasknotes.ts.
 */

/** One task line found in a task note, with everything shown for it. */
export interface TaskItem {
    file: TFile;
    /**
     * Which GTD note the task is in, if it is in one: what the note chips
     * filter on, and the colour of the row's left border.
     */
    gtd: GtdNote['id'] | undefined;
    /** Line number at collection time; only a hint, the file may change before a write. */
    line: number;
    /** The full raw source line, used to verify the line hint still points at this task. */
    raw: string;
    /** The task text with list marker, checkbox and tags stripped out. */
    text: string;
    /** True when the task is closed: any marker but `[ ]`, see `isClosedMarker`. */
    done: boolean;
    /** How deeply the task is nested: 1 for a top-level item, 2 under it, etc. */
    depth: number;
    /** Own tags first, then those inherited from ancestors. */
    tags: string[];
    /** Own link targets first, then those inherited from ancestors. */
    links: string[];
}

/** Set the checkbox marker of a task line, e.g. "- [ ] Foo" -> "- [x] Foo". */
export function setTaskMarker(line: string, marker: string): string {
    return line.replace(/^(\s*[-*+]\s+)\[[^\]]\]/, `$1[${marker}]`);
}

/** A task line up to and including its checkbox and the one space after it. */
const TASK_PREFIX_RE = /^\s*[-*+]\s+\[[^\]]\]\s?/;

/**
 * A task line as written after its checkbox, tags, links and estimate
 * included: what editing a task changes. `- [ ] Bel #p0` gives `Bel #p0`.
 */
export function taskBody(raw: string): string {
    return raw.slice(TASK_PREFIX_RE.exec(raw)?.[0].length ?? 0);
}

/**
 * `raw` with `body` after its checkbox; indentation, list marker and checkbox
 * stay as they are. Line breaks in `body` become spaces, so it stays one line.
 */
export function setTaskBody(raw: string, body: string): string {
    const prefix = TASK_PREFIX_RE.exec(raw)?.[0] ?? '';
    return prefix + body.replace(/\r?\n/g, ' ');
}

/**
 * What edit mode shows of a task line: `taskBody` without the block id at its
 * end, so the id can't be typed over or end up before a tag typed at the end.
 */
export function editableBody(raw: string): string {
    return taskBody(withoutBlockId(raw));
}

/**
 * `raw` with `body`, typed in edit mode, after its checkbox, and its block id
 * put back at the end as it was, with the whitespace before it. When `body`
 * ends with that same id already, it isn't added twice.
 */
export function setEditableBody(raw: string, body: string): string {
    const block = blockIdOf(raw);
    if (!block) return setTaskBody(raw, body);
    const text = body.replace(/\r?\n/g, ' ').trimEnd();
    if (blockIdOf(text)?.id === block.id) return setTaskBody(raw, text);
    return setTaskBody(raw, text + raw.slice(block.from));
}

/**
 * The readable part of a list line: marker, checkbox, tags and the block id
 * at the end removed, since tags are rendered as their own chips beside the
 * text, and a block id is only there for links to point at.
 *
 * Wikilinks are kept in place: stripping them mangles sentences built around
 * them ("- [ ] Bel [[Jan]] over de tuin") and empties a task that is nothing
 * but a link. They are styled where they stand, so they stay recognisable as
 * links, see `textParts`.
 */
export function taskText(raw: string): string {
    return withoutBlockId(raw)
        .replace(/^\s*[-*+]\s+(?:\[[^\]]\]\s?)?/, '')
        .replace(TAG_RE, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/** A run of task text: either plain words or a single wikilink. */
export interface TextPart {
    text: string;
    link: boolean;
}

/**
 * Split task text into plain runs and wikilinks, so the links can be given
 * their own styling while keeping their position in the sentence.
 *
 * A link is shown the way live preview shows it: by its display text where the
 * source gives one, without the "[[…]]" around it. The `link` flag is what
 * keeps it recognisable as a link, through its styling.
 */
export function textParts(text: string): TextPart[] {
    const parts: TextPart[] = [];
    let at = 0;

    for (const match of text.matchAll(LINK_RE)) {
        const start = match.index;
        const plain = text.slice(at, start);
        if (plain.length > 0) parts.push({ text: plain, link: false });

        const label = (match[2] ?? match[1] ?? '').trim();
        parts.push({ text: label, link: true });
        at = start + match[0].length;
    }

    const rest = text.slice(at);
    if (rest.length > 0) parts.push({ text: rest, link: false });

    return parts;
}

/**
 * Where `task` is among `lines`, the note's lines as they are now.
 *
 * The line number captured at collection time goes stale as soon as anything
 * above the task changes, so it is only trusted when the text there still
 * matches; otherwise the one line with the task's text is taken. Undefined
 * when the text is gone or on several lines, rather than guessing.
 */
export function findTaskLine(
    lines: readonly string[],
    task: Pick<TaskItem, 'line' | 'raw'>,
): number | undefined {
    if (lines[task.line] === task.raw) return task.line;
    const matches = lines.flatMap((line, i) => (line === task.raw ? [i] : []));
    return matches.length === 1 ? matches[0] : undefined;
}

/**
 * The tasks among the list items of one note, in note order.
 *
 * Plain bullets pass their tags and links on to the tasks below them and count
 * towards their depth, see `listLines`, but are not tasks themselves: only
 * checkboxes are.
 */
export function noteTaskItems(
    file: TFile,
    gtd: GtdNote['id'] | undefined,
    lines: readonly ListLine[],
): TaskItem[] {
    const tasks: TaskItem[] = [];

    for (const { line, raw, marker, depth, tags, links } of lines) {
        if (marker === undefined) continue;
        tasks.push({
            file,
            gtd,
            line,
            raw,
            text: taskText(raw),
            done: isClosedMarker(marker),
            depth,
            tags,
            links,
        });
    }

    return tasks;
}
