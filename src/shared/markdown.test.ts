import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addMissing, blockIdOf, isHeading, linksOnLine, tagsOnLine, textToAppend, withoutBlockId } from './markdown';

test('linksOnLine gives the target of each link', () => {
    assert.deepEqual(linksOnLine('- [ ] Bel [[jan]] over [[260901-tuin]]'), ['jan', '260901-tuin']);
});

test('linksOnLine gives the target, not the display text', () => {
    assert.deepEqual(linksOnLine('[[260815-website|de website]]'), ['260815-website']);
});

test('linksOnLine leaves out the heading or block part', () => {
    assert.deepEqual(linksOnLine('[[note#Kopje]] [[other^abc|tekst]]'), ['note', 'other']);
});

test('linksOnLine keeps a path as written', () => {
    assert.deepEqual(linksOnLine('[[1-projecten/tuin]]'), ['1-projecten/tuin']);
});

test('tagsOnLine gives the tags lower case without #', () => {
    assert.deepEqual(tagsOnLine('- [ ] Bel #Prio #thuis/keuken'), ['prio', 'thuis/keuken']);
});

test('addMissing appends only what is new, keeping the order', () => {
    assert.deepEqual(addMissing(['a', 'b'], ['b', 'c', 'a', 'd']), ['a', 'b', 'c', 'd']);
});

test('isHeading tells ATX headings from other lines', () => {
    assert.ok(isHeading('## Werk'));
    assert.ok(isHeading('#'));
    assert.ok(isHeading('###### Diep'));
    assert.ok(!isHeading('#tag'));
    assert.ok(!isHeading('####### Te diep'));
    assert.ok(!isHeading('- [ ] ## Geen kop'));
    assert.ok(!isHeading(''));
});

test('textToAppend puts text on lines of its own', () => {
    assert.equal(textToAppend('', '- [ ] Een'), '- [ ] Een\n');
    assert.equal(textToAppend('- [ ] Bel', '- [ ] Een'), '\n- [ ] Een\n');
    assert.equal(textToAppend('- [ ] Bel\n', '- [ ] Een'), '- [ ] Een\n');
});

test('textToAppend leaves a blank line below a heading that ends the note', () => {
    assert.equal(textToAppend('## Inbox', '- [ ] Een'), '\n\n- [ ] Een\n');
    assert.equal(textToAppend('## Inbox\n', '- [ ] Een'), '\n- [ ] Een\n');
    assert.equal(textToAppend('## Inbox\n\n', '- [ ] Een'), '- [ ] Een\n');
});

test('blockIdOf finds an id at the end of a line, after whitespace', () => {
    assert.deepEqual(blockIdOf('- [ ] Bel #prio ^abc123'), { id: 'abc123', from: 15 });
    assert.deepEqual(blockIdOf('- [ ] Bel\t^abc-1  '), { id: 'abc-1', from: 9 });
    assert.deepEqual(blockIdOf('- [ ] Bel ^a_b\r'), { id: 'a_b', from: 9 });
});

test('blockIdOf finds none in the middle, glued to a word, or without an id', () => {
    assert.equal(blockIdOf('- [ ] Bel ^abc morgen'), undefined);
    assert.equal(blockIdOf('- [ ] Bel^abc'), undefined);
    assert.equal(blockIdOf('- [ ] Bel ^'), undefined);
    assert.equal(blockIdOf('- [ ] 2^10 ^ab.c'), undefined);
});

test('withoutBlockId drops the id and the whitespace before it', () => {
    assert.equal(withoutBlockId('- [ ] Bel #prio ^abc123'), '- [ ] Bel #prio');
    assert.equal(withoutBlockId('- [ ] Bel  \t^abc '), '- [ ] Bel');
    assert.equal(withoutBlockId('- [ ] Bel ^abc morgen'), '- [ ] Bel ^abc morgen');
});
