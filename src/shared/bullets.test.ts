import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bulletMarkdown, matchesQuery, subtreeEnd } from './bullets';
import { cacheOf } from './testcache';

const NOTE = [
    '- Gelezen over [[gtd]]', //                0
    '    - wekelijkse review', //               1
    '        - met [[gtd]] erin', //            2
    '- Iets anders', //                         3
    '    - [ ] Taak voor [[gtd]]', //           4
    '        - stap één', //                    5
    '- Laatste', //                             6
].join('\n');

const lines = NOTE.split('\n');
const items = cacheOf(NOTE).listItems;

test('a subtree runs to the last item nested under it', () => {
    assert.equal(subtreeEnd(items, 0), 2);
    assert.equal(subtreeEnd(items, 4), 5);
    assert.equal(subtreeEnd(items, 6), 6);
});

test('a bullet is moved left by its own indentation', () => {
    assert.equal(
        bulletMarkdown(lines, { line: 4, endLine: 5 }),
        '- [ ] Taak voor [[gtd]]\n    - stap één',
    );
});

test('every word of the query has to match', () => {
    assert.ok(matchesQuery('Gelezen over [[gtd]]', 'gtd gel'));
    assert.ok(matchesQuery('Gelezen over [[gtd]]', ''));
    assert.ok(!matchesQuery('Gelezen over [[gtd]]', 'gtd inbox'));
});
