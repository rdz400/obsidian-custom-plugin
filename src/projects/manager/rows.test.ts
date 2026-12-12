import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fieldText } from '../statuses';
import { buildCards, chipCounts, matches, openRows, type ProjectInput } from './rows';

function input(name: string, status: unknown, extra: Partial<ProjectInput> = {}): ProjectInput {
    return {
        path: `1-projecten/${name}.md`,
        name,
        status,
        eind: null,
        milestones: { reached: 0, total: 0 },
        openTasks: 0,
        ...extra,
    };
}

const INPUTS = [
    input('261101-tuin', 'actief'),
    input('261001-belasting', 'actief'),
    input('260901-verbouwing', 'backlog'),
    input('260801-zolder', 'klaar', { eind: '2026-11-01' }),
    input('260701-fiets', 'geannuleerd'),
    input('260601-boek', 'misschien'),
    input('260501-oud', 'refining'),
    input('260401-leeg', undefined),
    input('260301-ander', 'nu'),
    input('260201-wacht', 'wachten'),
];

const ALL = { query: '', statuses: new Set<string>() };

test('closed projects are never rows', () => {
    const names = openRows(INPUTS).map((row) => row.name);
    assert.ok(!names.includes('260801-zolder'));
    assert.ok(!names.includes('260701-fiets'));
    assert.equal(names.length, 8);
});

test('cards follow the statuses, then no status, then unknown ones alphabetically; rows by name', () => {
    const cards = buildCards(openRows(INPUTS), ALL);
    assert.deepEqual(
        cards.map((card) => `${card.status || '-'}:${card.known}:${card.rows.map((row) => row.name).join(',')}`),
        [
            'actief:true:261001-belasting,261101-tuin',
            'backlog:true:260901-verbouwing',
            'wachten:true:260201-wacht',
            'misschien:true:260601-boek',
            '-:false:260401-leeg',
            'nu:false:260301-ander',
            'refining:false:260501-oud',
        ],
    );
});

test('status chips show their statuses only; the query narrows on the name', () => {
    const rows = openRows(INPUTS);
    const filter = { query: '', statuses: new Set(['actief', 'backlog']) };
    assert.deepEqual(
        buildCards(rows, filter).map((card) => card.status),
        ['actief', 'backlog'],
    );
    assert.deepEqual(
        buildCards(rows, { query: 'tuin', statuses: new Set() }).flatMap((card) => card.rows.map((row) => row.name)),
        ['261101-tuin'],
    );
    assert.equal(matches(rows[0]!, { query: 'TUIN'.toLowerCase(), statuses: new Set(['backlog']) }), false);
});

test('chip counts follow the query, not the other chips', () => {
    const counts = chipCounts(openRows(INPUTS), '');
    assert.equal(counts.get('actief'), 2);
    assert.equal(counts.get('backlog'), 1);
    assert.equal(counts.get('klaar'), undefined);
    assert.equal(chipCounts(openRows(INPUTS), 'tuin').get('actief'), 1);
});

test('drift: an unknown status, or eind on an open project', () => {
    const rows = openRows([
        input('a', 'refining'),
        input('b', 'actief', { eind: '2026-11-01' }),
        input('c', 'actief', { eind: '' }),
        input('d', undefined),
        input('e', ['actief']),
    ]);
    assert.match(rows[0]!.drift!, /not a project status/);
    assert.match(rows[1]!.drift!, /eind is set/);
    assert.equal(rows[2]!.drift, undefined);
    assert.equal(rows[3]!.drift, undefined);
    assert.equal(rows[4]!.drift, 'status is not plain text');
});

test('fieldText: text as it is, a list joined, nothing empty', () => {
    assert.equal(fieldText(' actief'), 'actief');
    assert.equal(fieldText(['actief', 'nu']), 'actief, nu');
    assert.equal(fieldText(null), '');
    assert.equal(fieldText(undefined), '');
    assert.equal(fieldText(2026), '2026');
});
