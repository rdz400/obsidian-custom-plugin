import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkState } from './urihandler';

test('a link without filters leaves the view as it is', () => {
    assert.equal(linkState({}), undefined);
});

test('a link sets every filter, the ones it lacks to empty', () => {
    assert.deepEqual(linkState({ query: 'bel' }), { query: 'bel', tags: [], notes: [], levels: [], heading: '', project: '' });
});

test('chips are read as in the other links', () => {
    assert.deepEqual(linkState({ tags: '#Thuis, buiten', notes: 'Today,inbox', heading: ' Werk ' }), {
        query: '',
        tags: ['thuis', 'buiten'],
        notes: ['today', 'inbox'],
        levels: [],
        heading: 'Werk',
        project: '',
    });
});

test('an empty parameter still counts as a filter, to clear the view', () => {
    assert.deepEqual(linkState({ heading: '' }), { query: '', tags: [], notes: [], levels: [], heading: '', project: '' });
});

test('a link filters on a project by name, or on the tasks without one', () => {
    assert.deepEqual(linkState({ project: ' 2612-verbouwing ' }), {
        query: '',
        tags: [],
        notes: [],
        levels: [],
        heading: '',
        project: '2612-verbouwing',
    });
    assert.equal(linkState({ notes: 'inbox', project: '-' })?.project, '-');
});

test('a level among the tags switches on its chip in the level row', () => {
    const state = linkState({ tags: 'thuis,P0,p1' });
    assert.deepEqual(state?.tags, ['thuis']);
    assert.deepEqual(state?.levels, ['p0', 'p1']);
});
