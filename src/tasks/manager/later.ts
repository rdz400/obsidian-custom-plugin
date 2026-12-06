import type { NoteHeading } from './cards';

/**
 * Today's Later section: a parking place for tasks you keep in today. `b`
 * moves tasks there; `c` without a selection leaves it alone.
 *
 * Later is the first heading whose text, trimmed and with case ignored, is
 * "Later", at any level ("Later vandaag" isn't it). Its section runs to the
 * next heading of the same or a higher level, so its subheadings belong to it.
 * The name is fixed: there is no setting for it.
 */

/** The heading text that marks Later, compared trimmed and in lower case. */
export const LATER = 'later';

/** Today's Later: its heading's line and level, and the line its section ends before. */
export interface Later {
    line: number;
    level: number;
    /** The next heading of the same or a higher level; Infinity when there is none. */
    end: number;
}

/** The first "Later" heading of a note, from its headings in note order; undefined when it has none. */
export function findLater(headings: readonly NoteHeading[]): Later | undefined {
    const i = headings.findIndex((heading) => heading.text.trim().toLowerCase() === LATER);
    if (i < 0) return undefined;
    const { line, level } = headings[i]!;
    const next = headings.slice(i + 1).find((heading) => heading.level <= level);
    return { line, level, end: next?.line ?? Infinity };
}

/** Whether `line` sits in Later's section. False when there is no Later. */
export function inLater(later: Later | undefined, line: number): boolean {
    return later !== undefined && line > later.line && line < later.end;
}
