import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Selection } from './selection';

const all = (keys: string[]) => (key: string) => keys.includes(key);

test('layout puts the cursor on the first task', () => {
    const s = new Selection();
    s.layout(['a', 'b'], all(['a', 'b']));
    assert.equal(s.cursor, 'a');
});

test('move steps through the visible tasks and stops at the ends', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.move(1);
    s.move(1);
    s.move(1);
    assert.equal(s.cursor, 'c');
    s.move(-5);
    assert.equal(s.cursor, 'a');
});

test('layout keeps the cursor on its task when tasks above it change', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.setCursor('c');
    s.layout(['x', 'y', 'a', 'b', 'c'], all(['x', 'y', 'a', 'b', 'c']));
    assert.equal(s.cursor, 'c');
});

test('layout moves the cursor to its old place, or the last task, when its task is gone', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.setCursor('b');
    s.layout(['a', 'c'], all(['a', 'c']));
    assert.equal(s.cursor, 'c');
    s.layout(['a'], all(['a']));
    assert.equal(s.cursor, 'a');
    s.layout([], all([]));
    assert.equal(s.cursor, undefined);
});

test('the selection keeps hidden tasks that still exist and drops the ones that are gone', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.selectAll();
    s.layout(['a'], all(['a', 'b']));
    assert.deepEqual([...s.selected], ['a', 'b']);
    assert.equal(s.hiddenCount(), 1);
});

test('targets are the selection in list order, or else the cursor task', () => {
    const s = new Selection();
    const order = ['a', 'b', 'c'];
    s.layout(order, all(order));
    const rank = (key: string) => order.indexOf(key);
    assert.deepEqual(s.targets(rank), ['a']);
    s.toggle('c');
    s.toggle('a');
    assert.deepEqual(s.targets(rank), ['a', 'c']);
    s.toggle('a');
    assert.deepEqual(s.targets(rank), ['c']);
    assert.equal(s.clear(), true);
    assert.equal(s.clear(), false);
});

test('rekey keeps a changed task selected and under the cursor', () => {
    const s = new Selection();
    s.layout(['a', 'b'], all(['a', 'b']));
    s.toggle('a');
    s.rekey('a', 'a2');
    assert.deepEqual([...s.selected], ['a2']);
    assert.equal(s.cursor, 'a2');
    s.layout(['a2', 'b'], all(['a2', 'b']));
    assert.equal(s.cursor, 'a2');
});

test('after gives the task that follows the first of those that move', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c', 'd'], all(['a', 'b', 'c', 'd']));
    assert.equal(s.after(['b', 'c']), 'd');
    assert.equal(s.after(['b', 'd']), 'c');
    assert.equal(s.after(['d']), undefined);
});
