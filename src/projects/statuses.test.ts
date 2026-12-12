import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
    findStatus,
    hasEind,
    isOpenStatus,
    OPEN_STATUSES,
    PROJECT_STATUSES,
    statusChange,
    statusRank,
    type ProjectStatus,
} from './statuses';

const TODAY = '2026-12-12';
const status = (value: string): ProjectStatus => findStatus(value)!;

test('the statuses, in their order, with a letter each', () => {
    assert.deepEqual(
        PROJECT_STATUSES.map((s) => `${s.letter}:${s.value}`),
        ['a:actief', 's:backlog', 'd:wachten', 'f:misschien', 'g:klaar', 'h:geannuleerd'],
    );
    assert.deepEqual(
        OPEN_STATUSES.map((s) => s.value),
        ['actief', 'backlog', 'wachten', 'misschien'],
    );
});

test('findStatus matches the value exactly, and only strings', () => {
    assert.equal(findStatus('klaar')?.value, 'klaar');
    assert.equal(findStatus('Klaar'), undefined);
    assert.equal(findStatus(''), undefined);
    assert.equal(findStatus(['klaar']), undefined);
    assert.equal(findStatus(undefined), undefined);
});

test('isOpenStatus is false for closed statuses only', () => {
    assert.equal(isOpenStatus('actief'), true);
    assert.equal(isOpenStatus('wachten'), true);
    assert.equal(isOpenStatus('klaar'), false);
    assert.equal(isOpenStatus('geannuleerd'), false);
    assert.equal(isOpenStatus('refining'), true);
    assert.equal(isOpenStatus(undefined), true);
});

test('statusRank follows the list; unknown and missing sort last', () => {
    assert.equal(statusRank('actief'), 0);
    assert.equal(statusRank('wachten'), 2);
    assert.equal(statusRank('geannuleerd'), 5);
    assert.equal(statusRank('nu'), 6);
    assert.equal(statusRank(undefined), 6);
});

test('hasEind: a date, not empty or null', () => {
    assert.equal(hasEind('2026-12-01'), true);
    assert.equal(hasEind(''), false);
    assert.equal(hasEind(null), false);
    assert.equal(hasEind(undefined), false);
});

test('closing an open project sets eind to today', () => {
    assert.deepEqual(statusChange({ status: 'actief', eind: null }, status('klaar'), TODAY), {
        status: 'klaar',
        eind: TODAY,
    });
});

test('closing an open project with a stray eind still sets today', () => {
    assert.deepEqual(statusChange({ status: 'actief', eind: '2025-01-01' }, status('klaar'), TODAY), {
        status: 'klaar',
        eind: TODAY,
    });
});

test('between closed statuses eind keeps its date', () => {
    assert.deepEqual(statusChange({ status: 'klaar', eind: '2026-11-03' }, status('geannuleerd'), TODAY), {
        status: 'geannuleerd',
        eind: '2026-11-03',
    });
});

test('a closed project without eind gets today when closed again', () => {
    assert.deepEqual(statusChange({ status: 'klaar', eind: null }, status('geannuleerd'), TODAY), {
        status: 'geannuleerd',
        eind: TODAY,
    });
    assert.deepEqual(statusChange({ status: 'klaar', eind: '' }, status('klaar'), TODAY), {
        status: 'klaar',
        eind: TODAY,
    });
});

test('an open status removes eind, reopening included', () => {
    assert.deepEqual(statusChange({ status: 'klaar', eind: '2026-11-03' }, status('actief'), TODAY), {
        status: 'actief',
        eind: null,
    });
    assert.deepEqual(statusChange({ status: 'backlog', eind: null }, status('actief'), TODAY), {
        status: 'actief',
        eind: null,
    });
});

test('nothing to write when the note already holds what the rule gives', () => {
    assert.equal(statusChange({ status: 'actief', eind: null }, status('actief'), TODAY), undefined);
    assert.equal(statusChange({ status: 'actief', eind: undefined }, status('actief'), TODAY), undefined);
    assert.equal(statusChange({ status: 'klaar', eind: '2026-11-03' }, status('klaar'), TODAY), undefined);
});

test('the same open status repairs a stray eind', () => {
    assert.deepEqual(statusChange({ status: 'actief', eind: '2026-11-03' }, status('actief'), TODAY), {
        status: 'actief',
        eind: null,
    });
});

test('an unknown or list status is replaced by a plain value', () => {
    assert.deepEqual(statusChange({ status: 'refining', eind: null }, status('backlog'), TODAY), {
        status: 'backlog',
        eind: null,
    });
    assert.deepEqual(statusChange({ status: ['actief'], eind: null }, status('actief'), TODAY), {
        status: 'actief',
        eind: null,
    });
});
