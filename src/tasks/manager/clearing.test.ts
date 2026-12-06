import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf, testFile } from '../../shared/testcache';
import { type KeyedTask, snapshotOf } from './cards';
import { clearTargets } from './clearing';
import { findLater } from './later';

const keyed = (path: string, text: string): KeyedTask[] => {
    const note = snapshotOf(testFile(path), undefined, text, cacheOf(text));
    return note.tasks.map((task, i) => ({ key: note.keys[i]!, task }));
};

const TODAY = '1-taken/vandaag.md';
const todayText = [
    '## Werk', //            0
    '- [ ] Een', //          1
    '\t- [ ] Een sub', //    2
    '- [x] Klaar', //        3
    '## Later', //           4
    '- [ ] Morgen', //       5
    '### Ooit', //           6
    '- [ ] Ooit eens', //    7
    '## Thuis', //           8
    '- [ ] Twee', //         9
].join('\n');
const today = keyed(TODAY, todayText);
const later = findLater(snapshotOf(testFile(TODAY), 'today', todayText, cacheOf(todayText)).headings);
const inbox = keyed('1-taken/inbox.md', '- [ ] Post\n- [ ] Fiets');

const texts = (tasks: readonly KeyedTask[]) => tasks.map(({ task }) => task.text);

test('clearTargets without a selection takes the visible open tasks in today outside Later', () => {
    const { targets, elsewhere } = clearTargets([], [...today, ...inbox], TODAY, later);
    assert.deepEqual(texts(targets), ['Een', 'Een sub', 'Twee']);
    assert.equal(elsewhere, 0);
});

test('clearTargets without a selection takes only what is visible', () => {
    const visible = today.filter(({ task }) => task.text === 'Twee');
    assert.deepEqual(texts(clearTargets([], visible, TODAY, later).targets), ['Twee']);
});

test('clearTargets without a Later excludes nothing', () => {
    assert.deepEqual(texts(clearTargets([], today, TODAY, undefined).targets), [
        'Een',
        'Een sub',
        'Morgen',
        'Ooit eens',
        'Twee',
    ]);
});

test('clearTargets with a selection takes the selected tasks in today, Later and finished ones included', () => {
    const selected = [...today.filter(({ task }) => ['Klaar', 'Morgen'].includes(task.text)), ...inbox];
    const { targets, elsewhere } = clearTargets(selected, today, TODAY, later);
    assert.deepEqual(texts(targets), ['Klaar', 'Morgen']);
    assert.equal(elsewhere, 2);
});

test('clearTargets with only tasks elsewhere selected takes nothing, and never the visible ones', () => {
    const { targets, elsewhere } = clearTargets(inbox, today, TODAY, later);
    assert.deepEqual(targets, []);
    assert.equal(elsewhere, 2);
});
