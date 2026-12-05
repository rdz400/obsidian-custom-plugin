import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    matchesFilter,
    normaliseQuery,
    noteCounts,
    tagCounts,
    type TaskFilter,
} from './taskfilter';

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

const filter = (query = '', tags: string[] = [], notes: string[] = []): TaskFilter => ({
    query: normaliseQuery(query),
    tags: new Set(tags),
    notes: new Set(notes),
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
