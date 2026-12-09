import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkState } from './urihandler';

test('a link without filters leaves the view as it is', () => {
    assert.equal(linkState({}), undefined);
});

test('a link sets every filter, the ones it lacks to empty', () => {
    assert.deepEqual(linkState({ query: 'bel' }), { query: 'bel', tags: [], notes: [], heading: '', project: '' });
});

test('chips are read as in the other links', () => {
    assert.deepEqual(linkState({ tags: '#Prio, vandaag', notes: 'Today,inbox', heading: ' Werk ' }), {
        query: '',
        tags: ['prio', 'vandaag'],
        notes: ['today', 'inbox'],
        heading: 'Werk',
        project: '',
    });
});

test('an empty parameter still counts as a filter, to clear the view', () => {
    assert.deepEqual(linkState({ heading: '' }), { query: '', tags: [], notes: [], heading: '', project: '' });
});

test('a link filters on a project by name, or on the tasks without one', () => {
    assert.deepEqual(linkState({ project: ' 2612-verbouwing ' }), {
        query: '',
        tags: [],
        notes: [],
        heading: '',
        project: '2612-verbouwing',
    });
    assert.equal(linkState({ notes: 'inbox', project: '-' })?.project, '-');
});
