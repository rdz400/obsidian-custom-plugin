import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toggleCheckbox } from './checkbox';

test('toggleCheckbox cycles plain → open → done → cancelled → plain', () => {
    const cycle = ['- Bellen', '- [ ] Bellen', '- [x] Bellen', '- [-] Bellen', '- Bellen'];
    for (let i = 0; i < cycle.length - 1; i++) assert.equal(toggleCheckbox(cycle[i]!), cycle[i + 1]);
});

test('toggleCheckbox takes `[X]` as done', () => {
    assert.equal(toggleCheckbox('- [X] Klaar'), '- [-] Klaar');
});

test('toggleCheckbox keeps indentation and the bullet character', () => {
    assert.equal(toggleCheckbox('\t* [x] Sub'), '\t* [-] Sub');
    assert.equal(toggleCheckbox('\t* [-] Sub'), '\t* Sub');
});

test('toggleCheckbox starts another marker over at open', () => {
    assert.equal(toggleCheckbox('- [o] Oud'), '- [ ] Oud');
});

test('toggleCheckbox handles an empty item and leaves other lines alone', () => {
    assert.equal(toggleCheckbox('- [-]'), '- ');
    assert.equal(toggleCheckbox('- '), '- [ ] ');
    assert.equal(toggleCheckbox('Geen lijst'), 'Geen lijst');
});
