import type { CachedMetadata } from 'obsidian';

import { isHeading } from '../shared/markdown';
import { listItemLines, outdent, withoutLines } from './listblocks';

/** The parts of the metadata cache read here; it must describe exactly the text. */
export type SectionCache = Pick<CachedMetadata, 'listItems' | 'headings'>;

/**
 * `text` with the list items touched by lines [from, to], with their subitems,
 * moved to the end of the section under the heading on line `heading`; other
 * selected lines stay. `undefined` when the selection touches no list item.
 *
 * The section ends at the next heading of any level, so a move to "## Werk"
 * never lands under its "### Later". The items go right below the section's
 * last line with text, so blank lines before the next heading stay where they
 * are, and below the heading after a blank line when the section has none,
 * rather than right below it. Like a move to
 * another note, a subtask moved without its parent is outdented to the top.
 */
export function moveUnderHeading(
    text: string,
    cache: SectionCache,
    from: number,
    to: number,
    heading: number,
): string | undefined {
    const { lines: moved, roots } = listItemLines(cache.listItems ?? [], from, to);
    if (moved.size === 0) return undefined;

    const lines = text.split('\n');
    const indexes = [...moved].sort((a, b) => a - b);
    const taken = outdent(
        indexes.map((i) => lines[i]!),
        new Set(indexes.flatMap((line, i) => (roots.has(line) ? [i] : []))),
    );

    const after = sectionInsertAfter(lines, cache, heading, moved);
    return placeAfter(lines, after, taken, moved).join('\n');
}

/**
 * The line after which items go at the end of the section under the heading
 * on line `heading`: its last line with text, so blank lines before the next
 * heading stay where they are, or the heading itself when there is none. The
 * section ends at the next heading of any level. Lines in `skip`, which are
 * being moved away, don't count as text.
 */
export function sectionInsertAfter(
    lines: readonly string[],
    cache: SectionCache,
    heading: number,
    skip: ReadonlySet<number> = new Set(),
): number {
    const next = (cache.headings ?? [])
        .map((h) => h.position.start.line)
        .filter((line) => line > heading);
    const end = next.length > 0 ? Math.min(...next) : lines.length;
    for (let i = end - 1; i > heading; i--) {
        if (!skip.has(i) && lines[i]!.trim() !== '') return i;
    }
    return heading;
}

/**
 * `lines` with `taken` put in after line `after`, and the lines in `moved`
 * taken out, closing up gaps as `withoutLines` does. When `after` is a
 * heading, a blank line goes between it and `taken`, unless `taken` is right
 * below it already: a move that leaves the lines where they are changes nothing.
 *
 * The items go in first and the originals come out after, so the removal can
 * close up gaps the way a move to another note does. `after` is a line that
 * stays, so the two never touch.
 */
export function placeAfter(
    lines: readonly string[],
    after: number,
    taken: readonly string[],
    moved: ReadonlySet<number>,
): string[] {
    const plain = insertAfter(lines, after, taken, moved);
    if (!isHeading(lines[after] ?? '') || plain.join('\n') === lines.join('\n')) return plain;
    return insertAfter(lines, after, ['', ...taken], moved);
}

function insertAfter(
    lines: readonly string[],
    after: number,
    taken: readonly string[],
    moved: ReadonlySet<number>,
): string[] {
    const placed = [...lines.slice(0, after + 1), ...taken, ...lines.slice(after + 1)];
    const shifted = new Set([...moved].map((i) => (i > after ? i + taken.length : i)));
    return withoutLines(placed, shifted);
}
