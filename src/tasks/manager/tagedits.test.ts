import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tagCandidates, tagState, tagToggle, typedTag } from './tagedits';

const lines = ['- [ ] Een #prio', '- [ ] Twee #prio ^abc', '- [ ] Drie'];

test('tagState counts own tags only', () => {
    assert.equal(tagState(lines, 'prio'), 'some');
    assert.equal(tagState(lines.slice(0, 2), 'prio'), 'all');
    assert.equal(tagState(lines, 'week'), 'none');
    assert.equal(tagState(['- [ ] Een #prio/x'], 'prio'), 'none');
});

test('tagToggle adds the tag to the lines that lack it', () => {
    const { adding, change } = tagToggle(lines, 'prio');
    assert.equal(adding, true);
    assert.deepEqual(lines.map(change), ['- [ ] Een #prio', '- [ ] Twee #prio ^abc', '- [ ] Drie #prio']);
});

test('tagToggle removes the tag when every line has it, a block id staying last', () => {
    const all = ['- [ ] Een #prio', '- [ ] Twee #prio #week ^abc'];
    const { adding, change } = tagToggle(all, 'prio');
    assert.equal(adding, false);
    assert.deepEqual(all.map(change), ['- [ ] Een', '- [ ] Twee #week ^abc']);
});

test('tagCandidates lists the settings first, then the other tags by use', () => {
    const tasks = ['- [ ] a #thuis #zolder', '- [ ] b #zolder', '- [ ] c #prio #auto'];
    assert.deepEqual(
        tagCandidates([['prio', 'vandaag'], ['#Thuis', ''], ['vandaag']], tasks),
        ['prio', 'vandaag', 'thuis', 'zolder', 'auto'],
    );
});

test('typedTag accepts a valid tag only', () => {
    assert.equal(typedTag(' #Nieuw '), 'nieuw');
    assert.equal(typedTag('project/tuin'), 'project/tuin');
    assert.equal(typedTag('12'), undefined);
    assert.equal(typedTag('#'), undefined);
    assert.equal(typedTag('twee woorden'), undefined);
});
