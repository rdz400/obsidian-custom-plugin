import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf } from '../shared/testcache';
import { closedSubtrees } from './closedtasks';

const note = [
    '## Werk', //               0
    '- [x] A', //               1
    '\t- [x] A1', //            2
    '\t- notitie', //           3
    '- [ ] B', //               4
    '\t- [x] B1', //            5
    '\t- [-] B2', //            6
    '\t\t- [x] B2a', //         7
    '\t- [ ] B3', //            8
    '- [-] C', //               9
    '- [x] D', //              10
    '\t- [ ] D1', //           11
    '\t- [x] D2', //           12
    '- Bullet', //             13
    '\t- [x] E', //            14
    '- [o] F', //              15
    '', //                     16
    '> - [x] in quote', //     17
].join('\n');

const taken = (text: string) => {
    const { lines, roots } = closedSubtrees(cacheOf(text).listItems ?? [], text.split('\n'));
    return { lines: [...lines].sort((a, b) => a - b), roots: [...roots].sort((a, b) => a - b) };
};

test('closedSubtrees takes every closed task with no open work below it, wherever it is', () => {
    const { roots } = taken(note);
    // A (top level), B1 and B2 (under open B), C (cancelled), D2 (under D,
    // which stays for its open D1), E (under a plain bullet), F (a stray
    // marker closes a task too).
    assert.deepEqual(roots, [1, 5, 6, 9, 12, 14, 15]);
});

test('closedSubtrees takes a task with everything below it', () => {
    const { lines } = taken(note);
    assert.deepEqual(lines, [1, 2, 3, 5, 6, 7, 9, 12, 14, 15]);
});

test('closedSubtrees leaves open tasks, plain bullets and quotes', () => {
    const { lines } = taken(note);
    for (const line of [0, 4, 8, 10, 11, 13, 17]) assert.equal(lines.includes(line), false, `line ${line}`);
});

test('closedSubtrees finds nothing in a note without closed tasks', () => {
    assert.deepEqual(taken('- [ ] Een\n\t- [ ] Twee\n- Bullet'), { lines: [], roots: [] });
});
