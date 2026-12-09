import type { TFile } from 'obsidian';

import { LINK_RE } from '../shared/markdown';

/**
 * Links to projects on a task's line: finding them, taking them out, and
 * putting one in where it belongs, after the text and before a trailing
 * estimate, tags and block id, as "New task" writes it:
 * `- [ ] Bel Jan [[2612-verbouwing]] \20 #prio ^abc`.
 *
 * Nothing here knows what makes a note a project: the projects feature says
 * so through `ProjectSource`, which main.ts passes in, and the callers turn
 * a link's target into a project with it.
 */

/** What the tasks feature asks of the projects feature; main.ts passes it in. */
export interface ProjectSource {
    /** The open projects: the ones that can be picked. */
    active(): TFile[];
    /** Whether `file` is a project, open or closed. */
    isProject(file: TFile): boolean;
}

/** A wikilink on a line: where it stands, and its target without heading, block or display text. */
export interface LinkSpan {
    from: number;
    to: number;
    target: string;
}

/** A list line's marker, its checkbox and the one space after it: never changed here. */
const PREFIX_RE = /^\s*[-*+]\s+(?:\[[^\]]\]\s?)?/;

/**
 * The end of a task's text: a trailing estimate (`\20`), the tags after it and
 * a block id, each after whitespace, then only whitespace. The rule of
 * `ESTIMATE_RE` in estimate.ts, so a link put before it keeps the estimate one.
 */
const TAIL_RE = /(?:\s+\\\d+)?(?:\s+#[^\s#]+)*(?:\s+\^[\w-]+)?\s*$/;

/** Where the text after the list marker and checkbox starts. */
function bodyStart(line: string): number {
    return PREFIX_RE.exec(line)?.[0].length ?? 0;
}

/** The wikilinks on `line`, in order. An embed (`![[…]]`) isn't a link here. */
export function linkSpans(line: string): LinkSpan[] {
    return Array.from(line.matchAll(LINK_RE))
        .filter((match) => line.charAt(match.index - 1) !== '!')
        .map((match) => ({
            from: match.index,
            to: match.index + match[0].length,
            target: (match[1] ?? '').trim(),
        }));
}

/**
 * `line` without the links whose target `drop` holds, wherever they stand.
 * Each goes with the space before it, or when there is none, the space after
 * it, so no double space is left. The list marker, the checkbox and the
 * space after it are never taken.
 */
export function removeLinks(line: string, drop: (target: string) => boolean): string {
    const start = bodyStart(line);
    let result = line;
    // From the end, so the earlier offsets stay right.
    const spans = linkSpans(line).filter((span) => span.from >= start && drop(span.target));
    for (const { from, to } of spans.reverse()) {
        const spaceBefore = from > start && /\s/.test(result.charAt(from - 1));
        const cut = spaceBefore ? from - 1 : from;
        const end = !spaceBefore && /\s/.test(result.charAt(to)) ? to + 1 : to;
        result = result.slice(0, cut) + result.slice(end);
    }
    return result;
}

/**
 * `line` with `link` after its text: before a trailing estimate, the tags
 * after it and a block id, so the estimate is still read as one and the
 * block id stays last.
 */
export function insertLink(line: string, link: string): string {
    const start = bodyStart(line);
    const body = line.slice(start);
    // A space in front, so tags right after the checkbox count as the tail too.
    const tail = TAIL_RE.exec(` ${body}`);
    const at = start + Math.max(0, (tail?.index ?? body.length + 1) - 1);
    const before = line.slice(0, at);
    const after = line.slice(at);
    const spaceBefore = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
    const spaceAfter = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
    return before + spaceBefore + link + spaceAfter + after;
}

/**
 * `line` with `project` as its one project: links to other projects taken
 * out, and `project.link` put in when no link to it is left. Without
 * `project`, every project link goes. `projectOf` gives the path of the
 * project a link target goes to, or undefined when it isn't one; links that
 * aren't to a project are never touched.
 */
export function setProjectLink(
    line: string,
    project: { link: string; path: string } | undefined,
    projectOf: (target: string) => string | undefined,
): string {
    const keep = project?.path;
    const result = removeLinks(line, (target) => {
        const path = projectOf(target);
        return path !== undefined && path !== keep;
    });
    if (!project) return result;
    const start = bodyStart(result);
    const has = linkSpans(result).some((span) => span.from >= start && projectOf(span.target) === keep);
    return has ? result : insertLink(result, project.link);
}
