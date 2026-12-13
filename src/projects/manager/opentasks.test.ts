import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf } from '../../shared/testcache';
import { openTaskHierarchies } from './opentasks';

const isTuin = (target: string) => target === '2611-tuin';

function hierarchies(note: string) {
    return openTaskHierarchies(note.split('\n'), cacheOf(note).listItems, isTuin);
}

test('a task with the link, with its open subtasks, the link left out', () => {
    const note = [
        '- [ ] Tuin opruimen [[2611-tuin]] #thuis', // 0
        '    - [ ] Snoeien', //                       1
        '    - [x] Blad harken', //                   2
        '        - [ ] Zakken kopen', //              3
        '    - [-] Hek verven', //                    4
        '- [ ] Iets anders', //                        5
    ].join('\n');
    assert.deepEqual(hierarchies(note), [
        { line: 0, markdown: '- [ ] Tuin opruimen #thuis\n    - [ ] Snoeien' },
    ]);
});

test('a subtask with the link under a task without it is a hierarchy of its own', () => {
    const note = ['- [ ] Weekend', '    - [ ] Gras maaien [[2611-tuin]]', '    - [ ] Boodschappen'].join('\n');
    assert.deepEqual(hierarchies(note), [{ line: 1, markdown: '- [ ] Gras maaien' }]);
});

test('under a plain bullet with the link, each open task is its own hierarchy', () => {
    const note = ['- Tuin [[2611-tuin]]', '    - [ ] Snoeien', '    - [x] Harken', '    - [ ] Zaaien'].join('\n');
    assert.deepEqual(hierarchies(note), [
        { line: 1, markdown: '- [ ] Snoeien' },
        { line: 3, markdown: '- [ ] Zaaien' },
    ]);
});

test('an open subtask under a finished task with the link stands on its own', () => {
    const note = ['- [x] Tuin [[2611-tuin]]', '    - [ ] Nog snoeien'].join('\n');
    assert.deepEqual(hierarchies(note), [{ line: 1, markdown: '- [ ] Nog snoeien' }]);
});

test('a task that is nothing but the link keeps it; other links stay', () => {
    const note = ['- [ ] [[2611-tuin]]', '- [ ] Bel [[Jan]] over [[2611-tuin|de tuin]]'].join('\n');
    assert.deepEqual(hierarchies(note), [
        { line: 0, markdown: '- [ ] [[2611-tuin]]' },
        { line: 1, markdown: '- [ ] Bel [[Jan]] over' },
    ]);
});

test('tasks of other projects, finished ones and plain bullets are left out', () => {
    const note = ['- [ ] Bel [[2612-verbouwing]]', '- [x] Snoeien [[2611-tuin]]', '- Tuin [[2611-tuin]]'].join('\n');
    assert.deepEqual(hierarchies(note), []);
});
