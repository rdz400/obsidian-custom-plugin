import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkState } from './urihandler';

test('a link without filters leaves the view as it is', () => {
    assert.equal(linkState({}), undefined);
});

test('a link sets every filter, the ones it lacks to empty', () => {
    assert.deepEqual(linkState({ query: 'bel' }), { query: 'bel', tags: [], notes: [], heading: '' });
});

test('chips are read as in the other links', () => {
    assert.deepEqual(linkState({ tags: '#Prio, vandaag', notes: 'Today,inbox', heading: ' Werk ' }), {
        query: '',
        tags: ['prio', 'vandaag'],
        notes: ['today', 'inbox'],
        heading: 'Werk',
    });
});

test('an empty parameter still counts as a filter, to clear the view', () => {
    assert.deepEqual(linkState({ heading: '' }), { query: '', tags: [], notes: [], heading: '' });
});
