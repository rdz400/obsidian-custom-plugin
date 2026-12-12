import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyTagChanges, nextTagState, tagCandidates, tagChanges, tagState, typedTag } from './tagedits';

const lines = ['- [ ] Een #prio', '- [ ] Twee #prio ^abc', '- [ ] Drie'];

test('tagState counts own tags only', () => {
    assert.equal(tagState(lines, 'prio'), 'some');
    assert.equal(tagState(lines.slice(0, 2), 'prio'), 'all');
    assert.equal(tagState(lines, 'week'), 'none');
    assert.equal(tagState(['- [ ] Een #prio/x'], 'prio'), 'none');
});

test('nextTagState flips ticked and empty', () => {
    assert.equal(nextTagState('all', 'all'), 'none');
    assert.equal(nextTagState('all', 'none'), 'all');
    assert.equal(nextTagState('none', 'none'), 'all');
    assert.equal(nextTagState('none', 'all'), 'none');
});

test('nextTagState cycles a mixed tag through ticked and empty back to mixed', () => {
    assert.equal(nextTagState('some', 'some'), 'all');
    assert.equal(nextTagState('some', 'all'), 'none');
    assert.equal(nextTagState('some', 'none'), 'some');
});

test('tagChanges keeps the tags that changed, a mixed one left alone', () => {
    const changes = tagChanges([
        ['prio', { start: 'some', now: 'all' }],
        ['week', { start: 'all', now: 'none' }],
        ['thuis', { start: 'none', now: 'none' }],
        ['vandaag', { start: 'some', now: 'some' }],
        ['zolder', { start: 'some', now: 'none' }],
    ]);
    assert.deepEqual([...changes], [['prio', 'add'], ['week', 'remove'], ['zolder', 'remove']]);
});

test('applyTagChanges removes, then adds in order, a block id staying last', () => {
    const changes = new Map([['thuis', 'add'], ['week', 'remove'], ['prio', 'add']] as const);
    assert.equal(applyTagChanges('- [ ] Twee #prio #week ^abc', changes), '- [ ] Twee #prio #thuis ^abc');
    assert.equal(applyTagChanges('- [ ] Drie', changes), '- [ ] Drie #thuis #prio');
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

test('applyTagChanges puts an added level in place of the other one', () => {
    const changes = new Map([['p0', 'add' as const]]);
    assert.equal(applyTagChanges('- [ ] Bel #p1 #thuis', changes), '- [ ] Bel #thuis #p0');
});
