import type { App, Reference, TFile } from 'obsidian';

import { blockIdOf } from '../../shared/markdown';

/**
 * Links to blocks that a move or delete takes out of a note. A block id
 * (`^abc123`) names a line in its note, so a link `[[inbox#^abc123]]` stops
 * working once the line is in another note, or gone. The task manager
 * doesn't rewrite such links; it says how many blocks have them (§2.16).
 */

/** The block ids at the end of `lines`, in the order they come. */
export function blockIdsIn(lines: readonly string[]): string[] {
    return lines.flatMap((line) => {
        const block = blockIdOf(line);
        return block ? [block.id] : [];
    });
}

/** The note path and block id a link points to, or undefined when it isn't a block link. */
export function blockLinkOf(link: string): { path: string; id: string } | undefined {
    const at = link.indexOf('#^');
    if (at < 0) return undefined;
    const id = link.slice(at + 2);
    return id.length > 0 ? { path: link.slice(0, at), id } : undefined;
}

/**
 * How many of `ids`, block ids in `file`, some note links to or embeds: the
 * notes Obsidian has resolved a link from to `file`, and `file` itself
 * (`[[#^abc]]`). Read from the metadata cache, so a link typed in the last
 * seconds and not saved yet isn't seen.
 */
export function linkedBlocks(app: App, file: TFile, ids: readonly string[]): number {
    if (ids.length === 0) return 0;
    const { metadataCache } = app;
    const wanted = new Set(ids.map((id) => id.toLowerCase()));
    const sources = new Set([file.path]);
    for (const [source, targets] of Object.entries(metadataCache.resolvedLinks)) {
        if (targets[file.path]) sources.add(source);
    }

    const linked = new Set<string>();
    for (const source of sources) {
        const cache = metadataCache.getCache(source);
        if (!cache) continue;
        const refs: Reference[] = [...(cache.links ?? []), ...(cache.embeds ?? []), ...(cache.frontmatterLinks ?? [])];
        for (const ref of refs) {
            const block = blockLinkOf(ref.link);
            if (!block || !wanted.has(block.id.toLowerCase())) continue;
            const target =
                block.path.length === 0 ? source : metadataCache.getFirstLinkpathDest(block.path, source)?.path;
            if (target === file.path) linked.add(block.id.toLowerCase());
        }
    }
    return linked.size;
}

/** "links to 2 blocks", "links to 1 block". */
export function blockLinks(count: number): string {
    return `links to ${count} block${count === 1 ? '' : 's'}`;
}
