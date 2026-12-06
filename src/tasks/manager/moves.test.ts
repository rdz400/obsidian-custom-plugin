import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listLines } from '../../shared/taskline';
import { cacheOf, testFile } from '../../shared/testcache';
import { noteTaskItems } from '../taskitems';
import { deleteTasks, insertTasks, type MoveTarget, staysFor, takeTasks } from './moves';

const inbox = [
    '# Inbox', //                0
    '- [ ] Een', //              1
    '\t- [ ] Een sub', //        2
    '\t\t- Notitie', //          3
    '', //                       4
    '- [ ] Twee', //             5
    '\t- [ ] Twee sub', //       6
    '- [ ] Drie', //             7
    '', //                       8
].join('\n');

const tasksOf = (text: string) =>
    noteTaskItems(testFile('1-taken/inbox.md'), 'inbox', listLines(cacheOf(text).listItems, text.split('\n')));

const pick = (text: string, ...names: string[]) =>
    tasksOf(text).filter((task) => names.includes(task.text));

const take = (text: string, ...names: string[]) => takeTasks(text, cacheOf(text), pick(text, ...names));

test('takeTasks takes a task with its subtree, plain bullets included', () => {
    const taken = take(inbox, 'Een');
    assert.deepEqual([...taken.lines].sort(), [1, 2, 3]);
    assert.deepEqual(taken.text, ['- [ ] Een', '\t- [ ] Een sub', '\t\t- Notitie']);
});

test('takeTasks outdents a subtask taken without its parent', () => {
    assert.deepEqual(take(inbox, 'Twee sub').text, ['- [ ] Twee sub']);
});

test('takeTasks takes a task and its selected subtask once, nested as before', () => {
    assert.deepEqual(take(inbox, 'Een sub', 'Een').text, [
        '- [ ] Een',
        '\t- [ ] Een sub',
        '\t\t- Notitie',
    ]);
});

test('takeTasks reports a task that changed since it was read', () => {
    const tasks = pick(inbox, 'Een', 'Drie');
    const changed = inbox.replace('- [ ] Drie', '- [ ] Drie!');
    const taken = takeTasks(changed, cacheOf(changed), tasks);
    assert.deepEqual(taken.missing.map((t) => t.text), ['Drie']);
    assert.equal(taken.text.length, 3);
});

test('takeTasks leaves a task in a block quote alone', () => {
    const quoted = { ...pick(inbox, 'Drie')[0]!, raw: '> - [ ] Drie', line: 9 };
    const text = `${inbox}\n> - [ ] Drie`;
    assert.deepEqual(takeTasks(text, cacheOf(text), [quoted]).quoted, [quoted]);
});

const today = [
    '# Vandaag', //          0
    '- [ ] Bel', //          1
    '', //                   2
    '## Werk', //            3
    '- [ ] Mail', //         4
    '', //                   5
    '## Thuis', //           6
    '', //                   7
].join('\n');

const werk: MoveTarget = { kind: 'heading', level: 2, text: 'Werk', line: 3 };

test('insertTasks adds the blocks at the end of a note', () => {
    assert.equal(insertTasks('- [ ] Bel', cacheOf('- [ ] Bel'), { kind: 'note' }, ['- [ ] Een']), '- [ ] Bel\n- [ ] Een\n');
    assert.equal(insertTasks('', cacheOf(''), { kind: 'note' }, ['- [ ] Een']), '- [ ] Een\n');
});

test('insertTasks adds the blocks after the last line with text of a section', () => {
    assert.equal(
        insertTasks(today, cacheOf(today), werk, ['- [ ] Een', '\t- [ ] Sub']),
        ['# Vandaag', '- [ ] Bel', '', '## Werk', '- [ ] Mail', '- [ ] Een', '\t- [ ] Sub', '', '## Thuis', ''].join('\n'),
    );
});

test('insertTasks puts the blocks a blank line below a heading with an empty section', () => {
    const thuis: MoveTarget = { kind: 'heading', level: 2, text: 'Thuis', line: 6 };
    assert.equal(
        insertTasks(today, cacheOf(today), thuis, ['- [ ] Een']),
        ['# Vandaag', '- [ ] Bel', '', '## Werk', '- [ ] Mail', '', '## Thuis', '', '- [ ] Een', ''].join('\n'),
    );
});

test('insertTasks leaves a blank line below a heading that ends the note', () => {
    for (const text of ['## Inbox', '## Inbox\n']) {
        assert.equal(insertTasks(text, cacheOf(text), { kind: 'note' }, ['- [ ] Een']), '## Inbox\n\n- [ ] Een\n');
    }
});

test('insertTasks finds a heading that moved, and gives up when it is gone', () => {
    const moved = `Bovenaan\n${today}`;
    assert.match(insertTasks(moved, cacheOf(moved), werk, ['- [ ] Een'])!, /- \[ \] Mail\n- \[ \] Een\n/);
    const gone = today.replace('## Werk', '## Kantoor');
    assert.equal(insertTasks(gone, cacheOf(gone), werk, ['- [ ] Een']), undefined);
});

test('insertTasks moves within a note: in, then out', () => {
    const cache = cacheOf(today);
    const taken = takeTasks(today, cache, tasksOf(today).filter((t) => t.text === 'Bel'));
    assert.equal(
        insertTasks(today, cache, werk, taken.text, taken.lines),
        ['# Vandaag', '', '## Werk', '- [ ] Mail', '- [ ] Bel', '', '## Thuis', ''].join('\n'),
    );
});

test('insertTasks changes nothing when the tasks are last in the section already', () => {
    const cache = cacheOf(today);
    const taken = takeTasks(today, cache, tasksOf(today).filter((t) => t.text === 'Mail'));
    assert.equal(insertTasks(today, cache, werk, taken.text, taken.lines), today);
});

test('insertTasks moves to the end of the same note', () => {
    const cache = cacheOf(inbox);
    const taken = takeTasks(inbox, cache, tasksOf(inbox).filter((t) => t.text === 'Twee'));
    assert.equal(
        insertTasks(inbox, cache, { kind: 'note' }, taken.text, taken.lines),
        ['# Inbox', '- [ ] Een', '\t- [ ] Een sub', '\t\t- Notitie', '', '- [ ] Drie', '- [ ] Twee', '\t- [ ] Twee sub', ''].join('\n'),
    );
});

test('deleteTasks takes a task out with its subtree, and counts the subtasks', () => {
    const deleted = deleteTasks(inbox, cacheOf(inbox), pick(inbox, 'Een'));
    assert.equal(deleted.text, ['# Inbox', '', '- [ ] Twee', '\t- [ ] Twee sub', '- [ ] Drie', ''].join('\n'));
    assert.equal(deleted.found, 1);
    assert.equal(deleted.subtasks, 1);
});

test('deleteTasks deletes a task and its selected subtask once', () => {
    const deleted = deleteTasks(inbox, cacheOf(inbox), pick(inbox, 'Twee', 'Twee sub'));
    assert.equal(deleted.text, ['# Inbox', '- [ ] Een', '\t- [ ] Een sub', '\t\t- Notitie', '', '- [ ] Drie', ''].join('\n'));
    assert.equal(deleted.found, 2);
    assert.equal(deleted.subtasks, 0);
});

test('deleteTasks leaves a task alone that changed meanwhile', () => {
    const [een] = pick(inbox, 'Een');
    const deleted = deleteTasks(inbox, cacheOf(inbox), [{ ...een!, raw: '- [ ] Een, anders' }]);
    assert.equal(deleted.text, inbox);
    assert.equal(deleted.found, 0);
    assert.equal(deleted.taken.missing.length, 1);
});

// Clearing today (0.4): c to overview under the day's heading, b to Later.

const vandaag = [
    '## Werk', //                    0
    '- [ ] Offerte #vandaag', //     1
    '\t- [ ] Bijlage #vandaag', //   2
    '- [x] Klaar', //                3
    '\t- [x] Ook klaar', //          4
    '- [x] Half', //                 5
    '\t- [ ] Nog open', //           6
    '', //                           7
    '## Later', //                   8
    '- [ ] Morgen', //               9
    '', //                           10
    '### Ooit', //                   11
    '- [ ] Ooit eens', //            12
    '', //                           13
    '## Thuis', //                   14
    '- [ ] Afwas #vandaag', //       15
    '', //                           16
].join('\n');

const dayHeading: MoveTarget = { kind: 'dayHeading', heading: '## Uit vandaag [[20261206]]', untag: 'vandaag' };
const later: MoveTarget = { kind: 'later' };

/** `names` taken out of today by the rule of `target`, from the today note `text`. */
const takeFor = (text: string, target: MoveTarget, own: boolean, ...names: string[]) => {
    const cache = cacheOf(text);
    return takeTasks(text, cache, pick(text, ...names), staysFor(target, cache, own));
};

test('c leaves a finished hierarchy for klaar, and takes one with an open checkbox', () => {
    const taken = takeFor(vandaag, dayHeading, false, 'Klaar', 'Half', 'Afwas');
    assert.deepEqual(taken.stayed.map(({ task, why }) => [task.text, why]), [['Klaar', 'finished']]);
    assert.deepEqual(taken.text, ['- [x] Half', '\t- [ ] Nog open', '- [ ] Afwas #vandaag']);
});

test('c doesn\'t count a finished subtask as staying when its parent moves', () => {
    const text = '- [ ] Open\n\t- [x] Klaar';
    const taken = takeFor(text, dayHeading, false, 'Open', 'Klaar');
    assert.deepEqual(taken.stayed, []);
    assert.deepEqual(taken.text, ['- [ ] Open', '\t- [x] Klaar']);
});

test('insertTasks for c puts the tasks under a new day heading, without the today tag', () => {
    const overview = '## Project\n- [ ] Iets\n';
    const taken = takeFor(vandaag, dayHeading, false, 'Offerte', 'Afwas');
    assert.equal(
        insertTasks(overview, cacheOf(overview), dayHeading, taken.text),
        [
            '## Project',
            '- [ ] Iets',
            '',
            '## Uit vandaag [[20261206]]',
            '',
            '- [ ] Offerte',
            '\t- [ ] Bijlage',
            '- [ ] Afwas',
            '',
        ].join('\n'),
    );
});

test('insertTasks for c adds to the day heading when it is the last ## heading already', () => {
    const overview = '## Uit vandaag [[20261206]]\n\n- [ ] Eerder\n';
    assert.equal(
        insertTasks(overview, cacheOf(overview), dayHeading, ['- [ ] Later nog #vandaag']),
        '## Uit vandaag [[20261206]]\n\n- [ ] Eerder\n- [ ] Later nog\n',
    );
});

test('insertTasks for c with an empty today tag removes no tag', () => {
    const target: MoveTarget = { ...dayHeading, untag: '' };
    assert.match(insertTasks('', cacheOf(''), target, ['- [ ] Een #vandaag'])!, /- \[ \] Een #vandaag\n$/);
});

test('b leaves tasks in Later, subheadings included, where they are', () => {
    const taken = takeFor(vandaag, later, true, 'Morgen', 'Ooit eens', 'Afwas');
    assert.deepEqual(taken.stayed.map(({ task, why }) => [task.text, why]), [
        ['Morgen', 'later'],
        ['Ooit eens', 'later'],
    ]);
    assert.deepEqual(taken.text, ['- [ ] Afwas #vandaag']);
    assert.equal(staysFor(later, cacheOf(vandaag), false), undefined, 'only in today itself');
});

test('b moves tasks to the end of Later\'s own part, above its subheading', () => {
    const cache = cacheOf(vandaag);
    const taken = takeFor(vandaag, later, true, 'Offerte', 'Afwas');
    assert.equal(
        insertTasks(vandaag, cache, later, taken.text, taken.lines),
        [
            '## Werk',
            '- [x] Klaar',
            '\t- [x] Ook klaar',
            '- [x] Half',
            '\t- [ ] Nog open',
            '',
            '## Later',
            '- [ ] Morgen',
            '- [ ] Offerte #vandaag',
            '\t- [ ] Bijlage #vandaag',
            '- [ ] Afwas #vandaag',
            '',
            '### Ooit',
            '- [ ] Ooit eens',
            '',
            '## Thuis',
            '',
        ].join('\n'),
    );
});

test('b puts tasks a blank line below an empty Later', () => {
    const text = '## Werk\n- [ ] Een\n\n## Later\n';
    const cache = cacheOf(text);
    const taken = takeFor(text, later, true, 'Een');
    assert.equal(insertTasks(text, cache, later, taken.text, taken.lines), '## Werk\n\n## Later\n\n- [ ] Een\n');
});

test('b fills the first of two Laters', () => {
    const text = '## Later\n- [ ] Morgen\n\n## Werk\n- [ ] Een\n\n## Later\n';
    const cache = cacheOf(text);
    const taken = takeFor(text, later, true, 'Een');
    assert.equal(
        insertTasks(text, cache, later, taken.text, taken.lines),
        '## Later\n- [ ] Morgen\n- [ ] Een\n\n## Werk\n\n## Later\n',
    );
});

test('b fills a ### Later under another heading', () => {
    const text = '## Werk\n- [ ] Een\n### Later\n- [ ] Morgen\n## Thuis\n- [ ] Twee\n';
    const cache = cacheOf(text);
    const taken = takeFor(text, later, true, 'Twee');
    assert.equal(
        insertTasks(text, cache, later, taken.text, taken.lines),
        '## Werk\n- [ ] Een\n### Later\n- [ ] Morgen\n- [ ] Twee\n## Thuis\n',
    );
});

test('b adds Later at the end of a today without one, at its highest heading level', () => {
    const text = '## Werk\n### Klant\n- [ ] Een\n- [ ] Twee\n';
    const cache = cacheOf(text);
    const taken = takeFor(text, later, true, 'Een');
    assert.equal(
        insertTasks(text, cache, later, taken.text, taken.lines),
        '## Werk\n### Klant\n- [ ] Twee\n\n## Later\n\n- [ ] Een\n',
    );
});

test('b adds ## Later to a today without headings', () => {
    const text = '- [ ] Een\n- [ ] Twee';
    const cache = cacheOf(text);
    const taken = takeFor(text, later, true, 'Een', 'Twee');
    assert.equal(insertTasks(text, cache, later, taken.text, taken.lines), '## Later\n\n- [ ] Een\n- [ ] Twee\n');
});

test('b on tasks all in Later takes nothing', () => {
    const taken = takeFor(vandaag, later, true, 'Morgen');
    assert.deepEqual(taken.text, []);
    assert.equal(taken.stayed.length, 1);
});
