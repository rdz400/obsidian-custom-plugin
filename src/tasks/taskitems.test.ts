import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listLines } from '../shared/taskline';
import { cacheOf, testFile } from '../shared/testcache';
import {
    findTaskLine,
    noteTaskItems,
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
