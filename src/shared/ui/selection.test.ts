import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Selection } from './selection';

const all = (keys: string[]) => (key: string) => keys.includes(key);

test('layout leaves every task unfocused', () => {
    const s = new Selection();
    s.layout(['a', 'b'], all(['a', 'b']));
    assert.equal(s.focused, undefined);
    s.layout(['b', 'a'], all(['a', 'b']));
    assert.equal(s.focused, undefined);
});

test('move without a focus goes to the first task, either way', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.move(-1);
    assert.equal(s.focused, 'a');
    s.clearFocus();
    s.move(1);
    assert.equal(s.focused, 'a');
});

test('move steps through the visible tasks and stops at the ends', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.setFocus('a');
    s.move(1);
    s.move(1);
    s.move(1);
    assert.equal(s.focused, 'c');
    s.move(-5);
    assert.equal(s.focused, 'a');
});

test('clearFocus leaves the selection alone, and focusing selects nothing', () => {
    const s = new Selection();
    s.layout(['a', 'b'], all(['a', 'b']));
    s.toggle('b');
    s.setFocus('a');
    assert.deepEqual([...s.selected], ['b']);
    assert.equal(s.clearFocus(), true);
    assert.equal(s.clearFocus(), false);
    assert.equal(s.focused, undefined);
    assert.deepEqual([...s.selected], ['b']);
});

test('layout keeps the focus on its task when tasks above it change', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.setFocus('c');
    s.layout(['x', 'y', 'a', 'b', 'c'], all(['x', 'y', 'a', 'b', 'c']));
    assert.equal(s.focused, 'c');
});

test('layout moves the focus to its old place, or the last task, when its task is gone', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.setFocus('b');
    s.layout(['a', 'c'], all(['a', 'c']));
    assert.equal(s.focused, 'c');
    s.layout(['a'], all(['a']));
    assert.equal(s.focused, 'a');
    s.layout([], all([]));
    assert.equal(s.focused, undefined);
});

test('refocus follows a moved task only when a task had the focus', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.refocus('c');
    assert.equal(s.focused, undefined);
    s.setFocus('a');
    s.refocus('c');
    assert.equal(s.focused, 'c');
});

test('the selection keeps hidden tasks that still exist and drops the ones that are gone', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.selectAll();
    s.layout(['a'], all(['a', 'b']));
    assert.deepEqual([...s.selected], ['a', 'b']);
    assert.equal(s.hiddenCount(), 1);
});

test('targets are the selection in list order, or else the focused task, or nothing', () => {
    const s = new Selection();
    const order = ['a', 'b', 'c'];
    s.layout(order, all(order));
    const rank = (key: string) => order.indexOf(key);
    assert.deepEqual(s.targets(rank), []);
    s.setFocus('a');
    assert.deepEqual(s.targets(rank), ['a']);
    s.toggle('c');
    s.toggle('a');
    assert.deepEqual(s.targets(rank), ['a', 'c']);
    s.toggle('a');
    assert.deepEqual(s.targets(rank), ['c']);
    assert.equal(s.clear(), true);
    assert.equal(s.clear(), false);
});

test('rekey keeps a changed task selected and focused', () => {
    const s = new Selection();
    s.layout(['a', 'b'], all(['a', 'b']));
    s.setFocus('a');
    s.toggle('a');
    s.rekey('a', 'a2');
    assert.deepEqual([...s.selected], ['a2']);
    assert.equal(s.focused, 'a2');
    s.layout(['a2', 'b'], all(['a2', 'b']));
    assert.equal(s.focused, 'a2');
});

test('after gives the task that follows the first of those that move', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c', 'd'], all(['a', 'b', 'c', 'd']));
    assert.equal(s.after(['b', 'c']), 'd');
    assert.equal(s.after(['b', 'd']), 'c');
    assert.equal(s.after(['d']), undefined);
});

test('extend without a selection selects the focused task and the next one', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c', 'd'], all(['a', 'b', 'c', 'd']));
    s.setFocus('c');
    s.extend(-1);
    assert.deepEqual([...s.selected].sort(), ['b', 'c']);
    assert.equal(s.focused, 'b');
});

test('extend without a focus focuses and selects the first task', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.extend(-1);
    assert.equal(s.focused, 'a');
    assert.deepEqual([...s.selected], ['a']);
    s.extend(1);
    assert.deepEqual([...s.selected].sort(), ['a', 'b']);
});

test('going back toward the anchor shrinks the range, and past it grows the other way', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c', 'd', 'e'], all(['a', 'b', 'c', 'd', 'e']));
    s.setFocus('b');
    s.extend(1);
    s.extend(1);
    s.extend(1);
    assert.deepEqual([...s.selected].sort(), ['b', 'c', 'd', 'e']);
    s.extend(-1);
    assert.deepEqual([...s.selected].sort(), ['b', 'c', 'd']);
    assert.equal(s.focused, 'd');
    s.extend(-3);
    assert.deepEqual([...s.selected].sort(), ['a', 'b']);
    assert.equal(s.focused, 'a');
});

test('shrinking never deselects what was selected before the range started', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c', 'd'], all(['a', 'b', 'c', 'd']));
    s.toggle('d');
    s.setFocus('b');
    s.extend(2);
    assert.deepEqual([...s.selected].sort(), ['b', 'c', 'd']);
    s.extend(-2);
    assert.deepEqual([...s.selected].sort(), ['b', 'd']);
});

test('another focus move or a selection change ends the range', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c', 'd'], all(['a', 'b', 'c', 'd']));
    s.setFocus('a');
    s.extend(1);
    s.move(1);
    s.extend(1);
    s.extend(-2);
    // A new range from c: back to a, keeping a and b from the first one.
    assert.deepEqual([...s.selected].sort(), ['a', 'b', 'c']);
    // x on b ends the range: the next one starts at b, with c kept.
    s.toggle('b');
    s.extend(1);
    s.extend(-1);
    assert.deepEqual([...s.selected].sort(), ['a', 'b', 'c']);
    assert.equal(s.focused, 'b');
});

test('extendTo selects the visible tasks between the focus and the one clicked', () => {
    const s = new Selection();
    s.layout(['a', 'c', 'e'], all(['a', 'b', 'c', 'd', 'e']));
    s.setFocus('a');
    s.extendTo('e');
    assert.deepEqual([...s.selected].sort(), ['a', 'c', 'e']);
    assert.equal(s.focused, 'e');
    s.extendTo('c');
    assert.deepEqual([...s.selected].sort(), ['a', 'c']);
    s.extendTo('b');
    assert.deepEqual([...s.selected].sort(), ['a', 'c']);
});

test('a changed list ends the range and keeps what it selected; the same list keeps it going', () => {
    const s = new Selection();
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.setFocus('a');
    s.extend(2);
    s.layout(['a', 'b', 'c'], all(['a', 'b', 'c']));
    s.extend(-1);
    assert.deepEqual([...s.selected].sort(), ['a', 'b']);
    s.extend(1);
    s.layout(['a', 'c'], all(['a', 'b', 'c']));
    s.extend(-1);
    assert.deepEqual([...s.selected].sort(), ['a', 'b', 'c']);
    assert.equal(s.focused, 'a');
    assert.equal(s.hiddenCount(), 1);
});
