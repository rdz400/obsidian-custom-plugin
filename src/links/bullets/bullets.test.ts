import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf } from '../../shared/testcache';
import {
    bulletMarkdown,
    compareBullets,
    linkedBullets,
    matchesPeriod,
    matchesQuery,
} from './bullets';

const NOTE = [
    '---', //                                   0
    'gerelateerd: "[[gtd]]"', //                1
    '---', //                                   2
    'Een alinea over [[gtd]].', //              3
    '- Gelezen over [[gtd]]', //                4
    '    - wekelijkse review', //               5
    '        - met [[gtd]] erin', //            6
    '    - inbox leeg', //                      7
    '- Iets anders', //                         8
    '    - [ ] Taak voor [[gtd]]', //           9
    '        - stap één', //                    10
    '- Laatste', //                             11
].join('\n');

const lines = NOTE.split('\n');
const items = cacheOf(NOTE).listItems;

test('a bullet comes with all of its sub-bullets', () => {
    assert.deepEqual(linkedBullets(items, [4]), [{ line: 4, endLine: 7, task: false }]);
});

test('links outside bullets are left out', () => {
    assert.deepEqual(linkedBullets(items, [1, 3]), []);
});

test('a sub-bullet inside a bullet that links here shows once, as the outer one', () => {
    assert.deepEqual(linkedBullets(items, [6, 4]), [{ line: 4, endLine: 7, task: false }]);
});

test('a linking sub-bullet comes on its own, without its parent', () => {
    assert.deepEqual(linkedBullets(items, [9, 6]), [
        { line: 6, endLine: 6, task: false },
        { line: 9, endLine: 10, task: true },
    ]);
});

test('a bullet is moved left by its own indentation', () => {
    assert.equal(
        bulletMarkdown(lines, { line: 9, endLine: 10, task: true }),
        '- [ ] Taak voor [[gtd]]\n    - stap één',
    );
});

test('every word of the query has to match', () => {
    assert.ok(matchesQuery('Gelezen over [[gtd]]', 'gtd gel'));
    assert.ok(matchesQuery('Gelezen over [[gtd]]', ''));
    assert.ok(!matchesQuery('Gelezen over [[gtd]]', 'gtd inbox'));
});

test('a period reaches back from today, the longest one counting', () => {
    const today = new Date(2026, 10, 28);
    assert.ok(matchesPeriod(20261121, new Set(['week']), today));
    assert.ok(!matchesPeriod(20261120, new Set(['week']), today));
    assert.ok(matchesPeriod(20261120, new Set(['week', 'maand']), today));
    assert.ok(!matchesPeriod(undefined, new Set(['jaar']), today));
    assert.ok(matchesPeriod(undefined, new Set(), today));
});

test('newest note first, undated notes last, bullets in note order', () => {
    const bullets = [
        { datum: undefined, path: 'b.md', line: 1 },
        { datum: 20261024, path: 'a.md', line: 5 },
        { datum: 20261025, path: 'c.md', line: 9 },
        { datum: 20261024, path: 'a.md', line: 2 },
    ];
    assert.deepEqual(
        bullets.sort(compareBullets).map(({ path, line }) => `${path}:${line}`),
        ['c.md:9', 'a.md:2', 'a.md:5', 'b.md:1'],
    );
});
