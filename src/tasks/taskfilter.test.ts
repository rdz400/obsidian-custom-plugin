import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    levelCounts,
    matchesFilter,
    normaliseQuery,
    noteCounts,
    tagCounts,
    type TaskFilter,
} from './taskfilter';
import { LEVEL_CHIPS } from './levels';

const task = (text: string, tags: string[], gtd?: 'today' | 'inbox', links: string[] = []) => ({
    text,
    tags,
    links,
    gtd,
});

const tasks = [
    task('Bel Jan', ['prio', 'thuis'], 'today'),
    task('Mail Piet', ['prio/werk'], 'inbox'),
    task('Fiets', ['thuis'], undefined, ['260901-tuin']),
];

const filter = (query = '', tags: string[] = [], notes: string[] = [], levels: string[] = []): TaskFilter => ({
    query: normaliseQuery(query),
    tags: new Set(tags),
    notes: new Set(notes),
    levels: new Set(levels),
});

const visible = (f: TaskFilter) => tasks.filter((t) => matchesFilter(t, f)).map((t) => t.text);

test('normaliseQuery lowercases and drops a leading #', () => {
    assert.equal(normaliseQuery('#Prio'), 'prio');
    assert.equal(normaliseQuery('C#'), 'c#');
});

test('matchesFilter matches the query in text, tags and links', () => {
    assert.deepEqual(visible(filter('jan')), ['Bel Jan']);
    assert.deepEqual(visible(filter('#thuis')), ['Bel Jan', 'Fiets']);
    assert.deepEqual(visible(filter('tuin')), ['Fiets']);
});

test('matchesFilter needs every tag chip, a nested tag counting', () => {
    assert.deepEqual(visible(filter('', ['prio'])), ['Bel Jan', 'Mail Piet']);
    assert.deepEqual(visible(filter('', ['prio', 'thuis'])), ['Bel Jan']);
});

test('matchesFilter takes a task in any active note chip', () => {
    assert.deepEqual(visible(filter('', [], ['today', 'inbox'])), ['Bel Jan', 'Mail Piet']);
    assert.deepEqual(visible(filter('', [], [])), ['Bel Jan', 'Mail Piet', 'Fiets']);
});

test('tagCounts counts each chip against the other filters', () => {
    const chips = [{ value: 'prio', type: 'other' }, { value: 'thuis', type: 'context' }];
    const counts = tagCounts(tasks, filter('', ['prio']), chips);
    assert.equal(counts.get('prio'), 2);
    assert.equal(counts.get('thuis'), 1);
});

test('noteCounts counts the tasks of each note that match query and tags', () => {
    const chips = [{ value: 'today', type: 'gtd' }, { value: 'inbox', type: 'gtd' }];
    const counts = noteCounts(tasks, filter('', ['thuis'], ['inbox']), chips);
    assert.equal(counts.get('today'), 1);
    assert.equal(counts.get('inbox'), 0);
});

// Own tags first, then inherited ones, as `listLines` gives them.
const leveled = [
    task('Bel Jan', ['p0', 'thuis'], 'today'),
    task('Nummer zoeken', ['p1', 'p0', 'thuis'], 'today'),
    task('Mail Piet', ['werk', 'p1'], 'inbox'),
    task('Fiets', ['thuis']),
];

test('a level chip lets through the tasks whose own level, else the inherited one, is it', () => {
    const texts = (f: TaskFilter) => leveled.filter((t) => matchesFilter(t, f)).map((t) => t.text);
    assert.deepEqual(texts(filter('', [], [], ['p0'])), ['Bel Jan']);
    assert.deepEqual(texts(filter('', [], [], ['p1'])), ['Nummer zoeken', 'Mail Piet']);
});

test('level chips are OR\'d together and AND with the other rows', () => {
    const texts = (f: TaskFilter) => leveled.filter((t) => matchesFilter(t, f)).map((t) => t.text);
    assert.deepEqual(texts(filter('', [], [], ['p0', 'p1'])), ['Bel Jan', 'Nummer zoeken', 'Mail Piet']);
    assert.deepEqual(texts(filter('', ['thuis'], ['today'], ['p1'])), ['Nummer zoeken']);
});

test('levelCounts counts each level against the other rows and the query', () => {
    const counts = levelCounts(leveled, filter('', ['thuis'], [], ['p0']), LEVEL_CHIPS);
    assert.deepEqual([...counts], [['p0', 1], ['p1', 1], ['p2', 0]]);
});

test('the active levels narrow the tag and note counts', () => {
    assert.equal(tagCounts(leveled, filter('', [], [], ['p1']), [{ value: 'thuis', type: 'context' }]).get('thuis'), 1);
    assert.equal(noteCounts(leveled, filter('', [], [], ['p1']), [{ value: 'today', type: 'gtd' }]).get('today'), 1);
});
