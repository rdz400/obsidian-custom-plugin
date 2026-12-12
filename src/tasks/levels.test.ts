import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isLevel, levelOf, setLevel, splitLevels, toggleLevel, withOneLevel } from './levels';

test('isLevel knows p0, p1 and p2 only', () => {
    assert.equal(isLevel('p0'), true);
    assert.equal(isLevel('p2'), true);
    assert.equal(isLevel('p3'), false);
    assert.equal(isLevel('prio'), false);
    assert.equal(isLevel('p1/x'), false);
});

test("levelOf takes the first level: a subtask's own wins over its parent's", () => {
    assert.equal(levelOf(['thuis', 'p1', 'p0']), 'p1');
    assert.equal(levelOf(['thuis']), undefined);
    assert.equal(levelOf([]), undefined);
});

test('setLevel leaves one level on the line', () => {
    assert.equal(setLevel('- [ ] Bel Jan', 'p0'), '- [ ] Bel Jan #p0');
    assert.equal(setLevel('- [ ] Bel Jan #p1 #thuis', 'p0'), '- [ ] Bel Jan #thuis #p0');
    assert.equal(setLevel('- [ ] Bel #p0 Jan #p2', 'p0'), '- [ ] Bel #p0 Jan');
    assert.equal(setLevel('- [ ] Bel Jan #p1 ^abc', undefined), '- [ ] Bel Jan ^abc');
});

test('setLevel keeps an estimate and a block id where they belong', () => {
    assert.equal(setLevel('- [ ] Bel Jan \\20 #p2 ^abc', 'p1'), '- [ ] Bel Jan \\20 #p1 ^abc');
});

test('toggleLevel takes its own level off, or puts it in place of another', () => {
    assert.equal(toggleLevel('- [ ] Bel #p1', 'p1'), '- [ ] Bel');
    assert.equal(toggleLevel('- [ ] Bel #p1', 'p0'), '- [ ] Bel #p0');
    assert.equal(toggleLevel('- [ ] Bel', 'p2'), '- [ ] Bel #p2');
});

test('withOneLevel keeps the first level and every other tag', () => {
    assert.deepEqual(withOneLevel(['p0', 'thuis', 'p1', 'p0']), ['p0', 'thuis']);
    assert.deepEqual(withOneLevel(['thuis', 'werk']), ['thuis', 'werk']);
});

test("splitLevels parts a link's tags", () => {
    assert.deepEqual(splitLevels(['p0', 'thuis', 'p1']), { levels: ['p0', 'p1'], tags: ['thuis'] });
});
