import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf } from '../../shared/testcache';
import { headingsOf } from './cards';
import { findLater, inLater } from './later';

const laterOf = (...lines: string[]) => findLater(headingsOf(cacheOf(lines.join('\n'))));

test('findLater finds nothing in a note without Later', () => {
    assert.equal(laterOf('## Werk', '- [ ] Een', '## Thuis', '- [ ] Twee'), undefined);
    assert.equal(laterOf('- [ ] Een'), undefined);
    assert.equal(inLater(undefined, 3), false);
});

test('findLater finds an empty Later at the end, its section running to the end', () => {
    const later = laterOf('## Werk', '- [ ] Een', '', '## Later');
    assert.deepEqual(later, { line: 3, level: 2, end: Infinity });
    assert.equal(inLater(later, 1), false);
    assert.equal(inLater(later, 3), false, 'the heading itself is not in it');
    assert.equal(inLater(later, 4), true);
});

test('findLater ends Later at the next heading of the same level', () => {
    const later = laterOf('## Later', '- [ ] Een', '## Werk', '- [ ] Twee');
    assert.deepEqual(later, { line: 0, level: 2, end: 2 });
    assert.equal(inLater(later, 1), true);
    assert.equal(inLater(later, 3), false);
});

test('findLater takes the first of two Laters', () => {
    const later = laterOf('## Later', '- [ ] Een', '## Werk', '## Later', '- [ ] Twee');
    assert.deepEqual(later, { line: 0, level: 2, end: 2 });
    assert.equal(inLater(later, 4), false, 'the second Later is an ordinary heading');
});

test('findLater finds ### Later under another heading, ending at a higher level', () => {
    const later = laterOf('## Werk', '- [ ] Een', '### Later', '- [ ] Twee', '## Thuis', '- [ ] Drie');
    assert.deepEqual(later, { line: 2, level: 3, end: 4 });
    assert.equal(inLater(later, 1), false);
    assert.equal(inLater(later, 3), true);
    assert.equal(inLater(later, 5), false);
});

test('findLater keeps the subheadings of Later in its section', () => {
    const later = laterOf('## Later', '- [ ] Een', '### Morgen', '- [ ] Twee', '## Werk', '- [ ] Drie');
    assert.deepEqual(later, { line: 0, level: 2, end: 4 });
    assert.equal(inLater(later, 3), true);
    assert.equal(inLater(later, 5), false);
});

test('findLater ignores a heading that only starts with Later', () => {
    assert.equal(laterOf('## Later vandaag', '- [ ] Een'), undefined);
    assert.equal(laterOf('## Laters', '- [ ] Een'), undefined);
});

test('findLater ignores case and surrounding spaces', () => {
    assert.equal(laterOf('## LATER', '- [ ] Een')?.line, 0);
    assert.equal(laterOf('## later  ', '- [ ] Een')?.line, 0);
    assert.equal(laterOf('#### LaTeR', '- [ ] Een')?.level, 4);
});
