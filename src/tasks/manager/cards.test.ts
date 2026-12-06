import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf, testFile } from '../../shared/testcache';
import type { GtdNote } from '../gtdlist';
import { normaliseQuery, type TaskFilter } from '../taskfilter';
import { buildCards, type Card, headingChoices, headingsAbove, occurrenceOf, snapshotOf, taskKey } from './cards';

const snapshot = (path: string, text: string, gtd?: GtdNote['id']) =>
    snapshotOf(testFile(path), gtd, text, cacheOf(text));

const filter = (query = '', tags: string[] = []): TaskFilter => ({
    query: normaliseQuery(query),
    tags: new Set(tags),
    notes: new Set(),
});

/** A card as text: headings as "## text" indented, tasks by their text. */
const show = (card: Card) =>
    card.rows.map((row) =>
        row.kind === 'heading' ? `${'  '.repeat(row.indent)}# ${row.text}` : row.task.text,
    );

const today = snapshot(
    '1-taken/vandaag.md',
    [
        '# Vandaag', //             0
        '- [ ] Bel Jan #prio', //   1
        '## Werk', //               2
        '### Mails', //             3
        '- [ ] Offerte #werk', //   4
        '\t- [ ] Bijlage', //       5
        '## Thuis', //              6
        '- [x] Afwas', //           7
        '## Leeg', //               8
    ].join('\n'),
    'today',
);
const other = snapshot('1-taken/auto.md', '- [ ] Banden #prio');

test('snapshotOf keys tasks by path, line text and occurrence', () => {
    const twice = snapshot('1-taken/a.md', ['- [ ] Bel', '- [ ] Bel'].join('\n'));
    assert.deepEqual(twice.keys, [
        taskKey('1-taken/a.md', '- [ ] Bel', 0),
        taskKey('1-taken/a.md', '- [ ] Bel', 1),
    ]);
    assert.equal(occurrenceOf(['a', 'b', 'a', 'a'], 3), 2);
});

test('buildCards orders the cards and shows headings whose section has a visible task', () => {
    const cards = buildCards([other, today], filter(), undefined, new Set());
    assert.deepEqual(
        cards.map((card) => card.file.basename),
        ['vandaag', 'auto'],
    );
    assert.deepEqual(show(cards[0]!), [
        '# Vandaag',
        'Bel Jan',
        '  # Werk',
        '    # Mails',
        'Offerte',
        'Bijlage',
    ]);
});

test('buildCards keeps a heading whose tasks all sit under a deeper one', () => {
    const cards = buildCards([today], filter('bijlage'), undefined, new Set());
    assert.deepEqual(show(cards[0]!), ['# Vandaag', '  # Werk', '    # Mails', 'Bijlage']);
});

test('buildCards leaves out notes without visible tasks', () => {
    assert.deepEqual(
        buildCards([today, other], filter('offerte'), undefined, new Set()).map((c) => c.file.basename),
        ['vandaag'],
    );
    assert.equal(buildCards([today], filter('niets'), undefined, new Set()).length, 0);
});

test('buildCards shows a finished task only while it is kept visible', () => {
    const done = today.keys[today.tasks.findIndex((t) => t.done)]!;
    const card = buildCards([today], filter('afwas'), undefined, new Set([done]))[0]!;
    assert.deepEqual(show(card), ['# Vandaag', '  # Thuis', 'Afwas']);
    assert.equal(buildCards([today], filter('afwas'), undefined, new Set()).length, 0);
});

test('buildCards tells own tags from inherited ones', () => {
    const note = snapshot('1-taken/a.md', ['- [ ] Ouder #werk', '\t- [ ] Kind #prio #werk', '\t- [ ] Ander'].join('\n'));
    const rows = buildCards([note], filter(), undefined, new Set())[0]!.rows.flatMap((row) =>
        row.kind === 'task' ? [[row.ownTags, row.inheritedTags]] : [],
    );
    assert.deepEqual(rows, [
        [['werk'], []],
        [['prio', 'werk'], []],
        [[], ['werk']],
    ]);
});

const overview = snapshot(
    '1-taken/overzicht.md',
    [
        '## werk', //                0
        '- [ ] Factuur', //          1
        '## Later', //               2
        '- [ ] Zolder #prio', //     3
    ].join('\n'),
    'overview',
);

test('headingsAbove gives the nearest heading and the higher ones above it', () => {
    const offerte = today.tasks.find((t) => t.text === 'Offerte')!;
    assert.deepEqual(headingsAbove(today, offerte.line).map((h) => h.text), ['Mails', 'Werk', 'Vandaag']);
    assert.deepEqual(headingsAbove(other, 0), []);
});

test('buildCards with a heading shows its sections in every note, subheadings included', () => {
    const cards = buildCards([overview, today, other], filter(), 'Werk', new Set());
    assert.deepEqual(cards.map(show), [
        ['# Vandaag', '  # Werk', '    # Mails', 'Offerte', 'Bijlage'],
        ['# werk', 'Factuur'],
    ]);
    const heading = cards[0]!.rows[1]!;
    assert.equal(heading.kind === 'heading' && heading.active, true);
});

test('buildCards with a heading in no note shows nothing', () => {
    assert.equal(buildCards([today], filter(), 'Nergens', new Set()).length, 0);
});

test('headingChoices names each heading once, in card order, with what it would show', () => {
    assert.deepEqual(headingChoices([overview, today, other], filter(), new Set()), [
        { text: 'Vandaag', count: 3 },
        { text: 'Werk', count: 3 },
        { text: 'Mails', count: 2 },
        { text: 'Later', count: 1 },
    ]);
    assert.deepEqual(headingChoices([overview, today], filter('#prio'), new Set()), [
        { text: 'Vandaag', count: 1 },
        { text: 'Later', count: 1 },
    ]);
});
