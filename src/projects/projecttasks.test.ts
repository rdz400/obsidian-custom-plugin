import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bulletMarkdown } from '../shared/bullets';
import { cacheOf } from '../shared/testcache';
import { milestoneCount, openTaskMarkdown, taskHierarchies } from './projecttasks';

const NOTE = [
    '---', //                                   0
    'type: project', //                         1
    '---', //                                   2
    '- [ ] Offerte vragen', //                  3
    '    - [x] Aannemer bellen', //             4
    '        - nummer in [[contacten]]', //     5
    '    - [ ] Offertes vergelijken', //        6
    '- Fase 2', //                              7
    '    - [x] Tegels kiezen', //               8
    '    - [ ] Tegels bestellen', //            9
    '- Een notitie', //                         10
].join('\n');

const lines = NOTE.split('\n');
const items = cacheOf(NOTE).listItems;

test('each task under no other task starts a hierarchy, also under a plain bullet', () => {
    assert.deepEqual(taskHierarchies(items), [
        { line: 3, endLine: 6, done: false },
        { line: 8, endLine: 8, done: true },
        { line: 9, endLine: 9, done: false },
    ]);
});

test('a hierarchy comes with its subtasks', () => {
    assert.equal(
        bulletMarkdown(lines, { line: 3, endLine: 6 }),
        [
            '- [ ] Offerte vragen',
            '    - [x] Aannemer bellen',
            '        - nummer in [[contacten]]',
            '    - [ ] Offertes vergelijken',
        ].join('\n'),
    );
});

test('the open markdown leaves out finished subtasks with what hangs under them', () => {
    assert.equal(
        openTaskMarkdown(lines, items, { line: 3, endLine: 6 }),
        '- [ ] Offerte vragen\n    - [ ] Offertes vergelijken',
    );
});

test('a task under a plain bullet is moved left to the start of the line', () => {
    assert.equal(openTaskMarkdown(lines, items, { line: 9, endLine: 9 }), '- [ ] Tegels bestellen');
});

test('milestoneCount counts the hierarchies, and the ticked-off ones as reached', () => {
    assert.deepEqual(milestoneCount(items), { reached: 1, total: 3 });
    assert.deepEqual(milestoneCount([]), { reached: 0, total: 0 });
});
