import assert from 'node:assert/strict';
import { test } from 'node:test';

import { testFile } from '../shared/testcache';
import type { GtdNote } from './gtdlist';
import { groupedTasks } from './taskorder';

const item = (path: string, gtd?: GtdNote['id']) => ({ file: testFile(path), gtd });

test('groupedTasks puts the GTD notes first, in chip order, then the others by name', () => {
    const items = [
        item('1-taken/zolder.md'),
        item('1-taken/inbox.md', 'inbox'),
        item('1-taken/auto.md'),
        item('1-taken/vandaag.md', 'today'),
        item('1-taken/overzicht.md', 'overview'),
    ];
    assert.deepEqual(
        groupedTasks(items).map((i) => i.file.basename),
        ['vandaag', 'overzicht', 'inbox', 'auto', 'zolder'],
    );
});

test('groupedTasks keeps the order within a note', () => {
    const a = { ...item('1-taken/a.md'), n: 1 };
    const b = { ...item('1-taken/a.md'), n: 2 };
    const c = { ...item('1-taken/vandaag.md', 'today'), n: 3 };
    assert.deepEqual(groupedTasks([a, b, c]).map((i) => i.n), [3, 1, 2]);
});
