import { isClosedMarker, type ListLine } from '../shared/taskline';

/**
 * How many open tasks in one task note link to each note, keyed by the
 * linked note's path; `resolve` turns a link into that path, as Obsidian
 * resolves it, or undefined for a link to nothing.
 *
 * A task counts for the links on its own line and on the list items it
 * hangs under (see `listLines`), so a subtask under "- [ ] Bel [[Tuin]]"
 * counts towards Tuin. A task linking to several projects counts once for
 * each of them, and once for a project it links to twice.
 */
export function openTaskLinks(
    lines: readonly ListLine[],
    resolve: (link: string) => string | undefined,
): Map<string, number> {
    const counts = new Map<string, number>();
    for (const { marker, links } of lines) {
        if (marker === undefined || isClosedMarker(marker)) continue;
        const targets = new Set<string>();
        for (const link of links) {
            const path = resolve(link);
            if (path !== undefined) targets.add(path);
        }
        for (const path of targets) counts.set(path, (counts.get(path) ?? 0) + 1);
    }
    return counts;
}

/** Add `more` to `into`, path by path. */
export function addCounts(into: Map<string, number>, more: ReadonlyMap<string, number>): void {
    for (const [path, count] of more) into.set(path, (into.get(path) ?? 0) + count);
}
