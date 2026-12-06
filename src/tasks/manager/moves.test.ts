import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listLines } from '../../shared/taskline';
import { cacheOf, testFile } from '../../shared/testcache';
import { noteTaskItems } from '../taskitems';
import { deleteTasks, insertTasks, type MoveTarget, takeTasks } from './moves';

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
