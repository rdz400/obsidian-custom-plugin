import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listLines } from '../shared/taskline';
import { cacheOf } from '../shared/testcache';
import { addCounts, openTaskLinks } from './taskcounts';

const PATHS: Record<string, string> = { Tuin: 'p/Tuin.md', Huis: 'p/Huis.md' };
const resolve = (link: string) => PATHS[link];

function countsOf(text: string): Map<string, number> {
    const cache = cacheOf(text);
    return openTaskLinks(listLines(cache.listItems ?? [], text.split('\n')), resolve);
}

test('open tasks count for the projects they link to; closed ones and bullets do not', () => {
    const counts = countsOf(
        ['- [ ] Bel [[Tuin]]', '- [x] Klaar [[Tuin]]', '- [-] Weg [[Tuin]]', '- Notitie [[Tuin]]', '- [ ] Ook [[Huis]]'].join('\n'),
    );
    assert.deepEqual([...counts], [['p/Tuin.md', 1], ['p/Huis.md', 1]]);
});

test('a subtask counts for the link of the item it hangs under', () => {
    const counts = countsOf(['- [ ] Bel [[Tuin]]', '    - [ ] Nummer opzoeken', '- Over [[Huis]]', '    - [ ] Schilder'].join('\n'));
    assert.equal(counts.get('p/Tuin.md'), 2);
    assert.equal(counts.get('p/Huis.md'), 1);
});

test('a task counts once per project, for each project it links to', () => {
    const counts = countsOf('- [ ] Bel [[Tuin]] en [[Tuin]] en [[Huis]]');
    assert.equal(counts.get('p/Tuin.md'), 1);
    assert.equal(counts.get('p/Huis.md'), 1);
});

test('links to nothing are left out', () => {
    assert.equal(countsOf('- [ ] Bel [[Nergens]]').size, 0);
});

test('addCounts sums path by path', () => {
    const into = new Map([['a', 1]]);
    addCounts(into, new Map([['a', 2], ['b', 1]]));
    assert.deepEqual([...into], [['a', 3], ['b', 1]]);
});
