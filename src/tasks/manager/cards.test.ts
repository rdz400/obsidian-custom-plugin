import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf, testFile } from '../../shared/testcache';
import type { GtdNote } from '../gtdlist';
import { normaliseQuery, type TaskFilter } from '../taskfilter';
import { buildCards, type Card, headingsAbove, isUnfiltered, occurrenceOf, snapshotOf, taskKey } from './cards';
import { headingChoices } from './choices';

const snapshot = (path: string, text: string, gtd?: GtdNote['id']) =>
    snapshotOf(testFile(path), gtd, text, cacheOf(text));

const filter = (query = '', tags: string[] = []): TaskFilter => ({
    query: normaliseQuery(query),
    tags: new Set(tags),
    notes: new Set(),
    levels: new Set(),
});

/** A card as text: headings as "# text", tasks by their text. */
const show = (card: Card) =>
    card.rows.map((row) =>
        row.kind === 'heading' ? `# ${row.text}` : row.task.text,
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
    const cards = buildCards([other, today], filter(), {}, new Set());
    assert.deepEqual(
        cards.map((card) => card.file.basename),
        ['vandaag', 'auto'],
    );
    assert.deepEqual(show(cards[0]!), [
        '# Vandaag',
        'Bel Jan',
        '# Werk',
        '# Mails',
        'Offerte',
        'Bijlage',
    ]);
});

test('buildCards keeps a heading whose tasks all sit under a deeper one', () => {
    const cards = buildCards([today], filter('bijlage'), {}, new Set());
    assert.deepEqual(show(cards[0]!), ['# Vandaag', '# Werk', '# Mails', 'Bijlage']);
});

test('buildCards leaves out notes without visible tasks', () => {
    assert.deepEqual(
        buildCards([today, other], filter('offerte'), {}, new Set()).map((c) => c.file.basename),
        ['vandaag'],
    );
    assert.equal(buildCards([today], filter('niets'), {}, new Set()).length, 0);
});

test('buildCards never lists a finished task', () => {
    assert.equal(buildCards([today], filter('afwas'), {}, new Set()).length, 0);
});

test('buildCards leaves out a task ticked in the view before its note is read again', () => {
    const bel = today.keys[today.tasks.findIndex((t) => t.text === 'Bel Jan')]!;
    const card = buildCards([today], filter(), {}, new Set([bel]))[0]!;
    assert.ok(!show(card).includes('Bel Jan'));
    assert.ok(show(card).includes('Offerte'));
});

test('buildCards gives a task row the block id on its own line', () => {
    const note = snapshot('1-taken/a.md', ['- [ ] Bel #prio ^abc123', '- [ ] Mail'].join('\n'));
    const rows = buildCards([note], filter(), {}, new Set())[0]!.rows;
    assert.deepEqual(
        rows.map((row) => (row.kind === 'task' ? [row.task.text, row.blockId] : [])),
        [['Bel', 'abc123'], ['Mail', undefined]],
    );
});

test('buildCards tells own tags from inherited ones', () => {
    const note = snapshot('1-taken/a.md', ['- [ ] Ouder #werk', '\t- [ ] Kind #prio #werk', '\t- [ ] Ander'].join('\n'));
    const rows = buildCards([note], filter(), {}, new Set())[0]!.rows.flatMap((row) =>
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
    const cards = buildCards([overview, today, other], filter(), { heading: 'Werk' }, new Set());
    assert.deepEqual(cards.map(show), [
        ['# Vandaag', '# Werk', '# Mails', 'Offerte', 'Bijlage'],
        ['# werk', 'Factuur'],
    ]);
    const heading = cards[0]!.rows[1]!;
    assert.equal(heading.kind === 'heading' && heading.active, true);
});

test('buildCards with a heading in no note shows nothing', () => {
    assert.equal(buildCards([today], filter(), { heading: 'Nergens' }, new Set()).length, 0);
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

const plain = snapshot('1-taken/plain.md', 'Alleen tekst, geen taken of koppen.');
const headed = snapshot('1-taken/headed.md', ['## Ooit', '- [x] Klaar', '## Nooit'].join('\n'), 'someday');

test('isUnfiltered ignores GTD chips but not a query, a tag chip or a heading', () => {
    assert.ok(isUnfiltered(filter(), {}));
    assert.ok(isUnfiltered({ ...filter(), notes: new Set(['today']) }, {}));
    assert.ok(!isUnfiltered(filter('bel'), {}));
    assert.ok(!isUnfiltered(filter('', ['prio']), {}));
    assert.ok(!isUnfiltered(filter(), { heading: 'Werk' }));
});

test('buildCards with empty headings, unfiltered, shows every heading', () => {
    const card = buildCards([today], filter(), {}, new Set(), true)[0]!;
    assert.deepEqual(show(card), [
        '# Vandaag',
        'Bel Jan',
        '# Werk',
        '# Mails',
        'Offerte',
        'Bijlage',
        '# Thuis',
        '# Leeg',
    ]);
});

test('buildCards with empty headings gives a note with headings only a card, a note with neither none', () => {
    const cards = buildCards([today, headed, plain], filter(), {}, new Set(), true);
    assert.deepEqual(cards.map((c) => c.file.basename), ['vandaag', 'headed']);
    assert.deepEqual(show(cards[1]!), ['# Ooit', '# Nooit']);
});

test('buildCards with empty headings and a GTD chip shows only the chosen notes, with all their headings', () => {
    const cards = buildCards([today, headed, other], { ...filter(), notes: new Set(['someday']) }, {}, new Set(), true);
    assert.deepEqual(cards.map((c) => c.file.basename), ['headed']);
    assert.deepEqual(show(cards[0]!), ['# Ooit', '# Nooit']);
});

test('buildCards with empty headings but a filter shows only headings with visible tasks', () => {
    for (const [f, heading] of [[filter('offerte'), undefined], [filter('', ['werk']), undefined], [filter(), 'Werk']] as const) {
        const cards = buildCards([today, headed], f, { heading }, new Set(), true);
        assert.deepEqual(cards.map((c) => c.file.basename), ['vandaag']);
        assert.ok(!show(cards[0]!).some((line) => line.includes('Leeg') || line.includes('Thuis')));
    }
});

test('buildCards without empty headings leaves them out unfiltered too', () => {
    const cards = buildCards([today, headed], filter(), {}, new Set(), false);
    assert.deepEqual(cards.map((c) => c.file.basename), ['vandaag']);
    assert.ok(!show(cards[0]!).includes('# Leeg'));
});

test('a level chip narrows the list, so empty headings stay hidden', () => {
    assert.equal(isUnfiltered({ ...filter(), levels: new Set(['p0']) }, {}), false);
});
