import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listLines } from '../shared/taskline';
import { cacheOf, testFile } from '../shared/testcache';
import {
    findTaskLine,
    noteTaskItems,
    editableBody,
    setEditableBody,
    setTaskBody,
    setTaskMarker,
    taskBody,
    taskText,
    textParts,
} from './taskitems';

/** The tasks of `text`, as they would be read from a task note. */
function tasksOf(text: string) {
    const lines = listLines(cacheOf(text).listItems, text.split('\n'));
    return noteTaskItems(testFile('1-taken/huis.md'), undefined, lines);
}

test('noteTaskItems collects tasks only, plain bullets passing their tags on', () => {
    const tasks = tasksOf(['- Bullet #thuis', '\t- [ ] Taak #prio', '- [x] Klaar'].join('\n'));
    assert.deepEqual(
        tasks.map(({ line, text, done, depth, tags }) => ({ line, text, done, depth, tags })),
        [
            { line: 1, text: 'Taak', done: false, depth: 2, tags: ['prio', 'thuis'] },
            { line: 2, text: 'Klaar', done: true, depth: 1, tags: [] },
        ],
    );
});

test('setTaskMarker sets the checkbox only', () => {
    assert.equal(setTaskMarker('\t- [ ] Bel [x]', 'x'), '\t- [x] Bel [x]');
    assert.equal(setTaskMarker('- [x] Bel', ' '), '- [ ] Bel');
    assert.equal(setTaskMarker('- Bel', 'x'), '- Bel');
});

test('taskText strips the marker, checkbox and tags', () => {
    assert.equal(taskText('\t- [ ] Bel  [[Jan]] #prio over #thuis de tuin'), 'Bel [[Jan]] over de tuin');
});

test('textParts keeps links in place, by their display text and without brackets', () => {
    assert.deepEqual(textParts('Bel [[260901-jan|Jan]] over [[tuin]] nu'), [
        { text: 'Bel ', link: false },
        { text: 'Jan', link: true },
        { text: ' over ', link: false },
        { text: 'tuin', link: true },
        { text: ' nu', link: false },
    ]);
});

test('findTaskLine trusts the line number only while the text there matches', () => {
    const task = { line: 1, raw: '- [ ] Bel' };
    assert.equal(findTaskLine(['- [ ] Een', '- [ ] Bel'], task), 1);
    assert.equal(findTaskLine(['Kop', '- [ ] Een', '- [ ] Bel'], task), 2);
    assert.equal(findTaskLine(['- [ ] Bel', 'Kop', '- [ ] Bel'], task), undefined);
    assert.equal(findTaskLine(['- [ ] Een'], task), undefined);
});

test('taskBody is the line after the checkbox, tags and links included', () => {
    assert.equal(taskBody('  - [ ] Bel [[Jan]] \\20 #prio'), 'Bel [[Jan]] \\20 #prio');
    assert.equal(taskBody('\t* [x] Klaar'), 'Klaar');
});

test('setTaskBody keeps indentation, marker and checkbox, and makes one line', () => {
    assert.equal(setTaskBody('\t- [x] Oud #prio', 'Nieuw #week'), '\t- [x] Nieuw #week');
    assert.equal(setTaskBody('- [ ] Oud', 'Een\ntwee'), '- [ ] Een twee');
});

test('taskText drops a block id at the end, not one in the middle', () => {
    assert.equal(taskText('- [ ] Bel Jan #prio ^abc123'), 'Bel Jan');
    assert.equal(taskText('- [ ] Bel ^abc morgen'), 'Bel ^abc morgen');
});

test('editableBody leaves the block id out', () => {
    assert.equal(editableBody('- [ ] Bel #prio ^abc123'), 'Bel #prio');
    assert.equal(editableBody('  - [ ] Bel\t^abc'), 'Bel');
    assert.equal(editableBody('- [ ] Bel #prio'), 'Bel #prio');
    assert.equal(editableBody('- [ ] ^abc'), '');
});

test('setEditableBody puts the block id back last, as it was', () => {
    assert.equal(setEditableBody('- [ ] Bel #prio ^abc123', 'Bel #prio #thuis'), '- [ ] Bel #prio #thuis ^abc123');
    assert.equal(setEditableBody('\t- [x] Bel\t^abc', 'Nieuw  '), '\t- [x] Nieuw\t^abc');
    assert.equal(setEditableBody('- [ ] Bel ^abc ', 'Bel'), '- [ ] Bel ^abc ');
    assert.equal(setEditableBody('- [ ] Bel ^abc', 'Een\ntwee'), '- [ ] Een twee ^abc');
});

test('setEditableBody adds no second id, and keeps another typed one as text', () => {
    assert.equal(setEditableBody('- [ ] Bel ^abc', 'Bel ^abc'), '- [ ] Bel ^abc');
    assert.equal(setEditableBody('- [ ] Bel ^abc', 'Bel ^xyz'), '- [ ] Bel ^xyz ^abc');
});

test('setEditableBody without a block id is setTaskBody', () => {
    assert.equal(setEditableBody('- [ ] Oud', 'Nieuw  '), '- [ ] Nieuw  ');
});

test('editableBody and setEditableBody round trip', () => {
    for (const raw of ['- [ ] Bel #prio ^abc123', '  * [x] Klaar\t^a-1 ', '- [ ] Bel', '- [ ] Bel ^abc morgen']) {
        assert.equal(setEditableBody(raw, editableBody(raw)), raw);
    }
});
