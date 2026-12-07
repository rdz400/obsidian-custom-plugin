import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { App, CachedMetadata, TFile } from 'obsidian';

import { testFile } from '../../shared/testcache';
import { blockIdsIn, blockLinkOf, linkedBlocks } from './blocklinks';

test('blockIdsIn gives the ids ending the lines', () => {
    assert.deepEqual(blockIdsIn(['- [ ] Bel ^abc', '\t- Sub ^d-1', '- [ ] Mail', '- [ ] X ^mid tekst']), ['abc', 'd-1']);
});

test('blockLinkOf reads a block link, not a heading link', () => {
    assert.deepEqual(blockLinkOf('inbox#^abc'), { path: 'inbox', id: 'abc' });
    assert.deepEqual(blockLinkOf('#^abc'), { path: '', id: 'abc' });
    assert.equal(blockLinkOf('inbox#Werk'), undefined);
    assert.equal(blockLinkOf('inbox'), undefined);
    assert.equal(blockLinkOf('inbox#^'), undefined);
});

/** An app whose metadata cache knows `caches` by path, linking by basename. */
function appWith(files: TFile[], caches: Record<string, CachedMetadata>): App {
    const byName = (name: string) => files.find((f) => f.basename === name || f.path === name) ?? null;
    const resolvedLinks: Record<string, Record<string, number>> = {};
    for (const [source, cache] of Object.entries(caches)) {
        for (const link of cache.links ?? []) {
            const target = byName(link.link.split('#')[0]!);
            if (!target) continue;
            resolvedLinks[source] ??= {};
            resolvedLinks[source][target.path] = 1;
        }
    }
    return {
        metadataCache: {
            resolvedLinks,
            getCache: (path: string) => caches[path] ?? null,
            getFirstLinkpathDest: (path: string) => byName(path),
        },
    } as unknown as App;
}

const link = (to: string) => ({ link: to, original: `[[${to}]]`, position: undefined as never });

test('linkedBlocks counts the blocks some note links to, each once', () => {
    const inbox = testFile('1-taken/inbox.md');
    const project = testFile('2-projecten/tuin.md');
    const app = appWith([inbox, project], {
        [project.path]: { links: [link('inbox#^abc'), link('inbox#^ABC'), link('inbox#^def'), link('inbox#Werk')] },
        [inbox.path]: { links: [link('#^ghi')] },
    });
    assert.equal(linkedBlocks(app, inbox, ['abc', 'ghi', 'xyz']), 2);
    assert.equal(linkedBlocks(app, inbox, ['xyz']), 0);
    assert.equal(linkedBlocks(app, inbox, []), 0);
});

test('linkedBlocks ignores a link to the same id in another note', () => {
    const inbox = testFile('1-taken/inbox.md');
    const today = testFile('1-taken/vandaag.md');
    const project = testFile('2-projecten/tuin.md');
    const app = appWith([inbox, today, project], { [project.path]: { links: [link('vandaag#^abc')] } });
    assert.equal(linkedBlocks(app, inbox, ['abc']), 0);
    assert.equal(linkedBlocks(app, today, ['abc']), 1);
});
