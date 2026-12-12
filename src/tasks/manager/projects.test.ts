import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf, testFile } from '../../shared/testcache';
import { normaliseQuery, type TaskFilter } from '../taskfilter';
import { buildCards, type Card, isUnfiltered, snapshotOf } from './cards';
import { headingChoices, projectChoices } from './choices';
import {
    displayText,
    matchesProject,
    type ProjectLookup,
    projectFilterOf,
    projectFilterValue,
    projectOrder,
    type ProjectRef,
    taskProjects,
} from './projects';

const ref = (name: string): ProjectRef => ({ path: `projecten/${name}.md`, name });
const verbouwing = ref('2612-verbouwing');
const tuin = ref('2611-tuin');
const oud = ref('2501-oud');

/** Links to these names are projects, as the metadata cache would say. */
const lookup: ProjectLookup = (link) =>
    [verbouwing, tuin, oud].find((p) => p.name === link || p.path === `${link}.md`);

const snapshot = (path: string, text: string) => snapshotOf(testFile(path), undefined, text, cacheOf(text));

const filter = (query = ''): TaskFilter => ({ query: normaliseQuery(query), tags: new Set(), notes: new Set(), levels: new Set() });

/** Each task row as "text | projects", an inherited project in brackets. */
const show = (card: Card) =>
    card.rows.flatMap((row) =>
        row.kind === 'heading'
            ? [`# ${row.text}`]
            : [[row.text, ...row.projects.map((p) => (p.inherited ? `(${p.ref.name})` : p.ref.name))].join(' | ')],
    );

const note = snapshot(
    '1-taken/inbox.md',
    [
        '- [ ] Offerte [[2612-verbouwing]] \\20 #werk', //  0
        '\t- [ ] Bijlage', //                               1
        '\t\t- [ ] Scan', //                                2
        '- Tuin [[2611-tuin]]', //                          3  plain bullet
        '\t- [ ] Snoeien', //                               4
        '- [ ] Bel [[Jan]] over [[2611-tuin]] morgen', //   5
        '- [ ] [[2612-verbouwing]]', //                     6  nothing but its project
        '- [ ] Fiets', //                                   7
        '- [ ] Oud werk [[2501-oud]]', //                   8
        '- [ ] Beide [[2611-tuin]] [[projecten/2612-verbouwing|v]]', // 9
        '- [ ] Embed ![[2611-tuin]]', //                    10
    ].join('\n'),
);
const task = (line: number) => note.tasks.find((t) => t.line === line)!;

test('taskProjects tells own projects from inherited ones, and ignores other links and embeds', () => {
    assert.deepEqual(taskProjects(task(0), lookup), { own: [verbouwing], inherited: [] });
    assert.deepEqual(taskProjects(task(2), lookup), { own: [], inherited: [verbouwing] });
    assert.deepEqual(taskProjects(task(4), lookup), { own: [], inherited: [tuin] });
    assert.deepEqual(taskProjects(task(5), lookup), { own: [tuin], inherited: [] });
    assert.deepEqual(taskProjects(task(9), lookup), { own: [tuin, verbouwing], inherited: [] });
    assert.deepEqual(taskProjects(task(10), lookup).own, []);
});

test('matchesProject: a project by name, case ignored, own or inherited; or none at all', () => {
    const named = projectFilterOf('2612-VERBOUWING');
    assert.ok(matchesProject(taskProjects(task(0), lookup), named));
    assert.ok(matchesProject(taskProjects(task(2), lookup), named));
    assert.ok(!matchesProject(taskProjects(task(4), lookup), named));
    assert.ok(matchesProject(taskProjects(task(7), lookup), projectFilterOf('-')));
    assert.ok(!matchesProject(taskProjects(task(4), lookup), projectFilterOf('-')));
    assert.ok(matchesProject(taskProjects(task(4), lookup), undefined));
});

test('projectFilterOf and projectFilterValue go back and forth', () => {
    assert.equal(projectFilterOf(' '), undefined);
    assert.deepEqual(projectFilterOf('-'), { kind: 'none' });
    assert.deepEqual(projectFilterOf(' 2611-tuin '), { kind: 'project', name: '2611-tuin' });
    for (const value of ['', '-', '2611-tuin']) assert.equal(projectFilterValue(projectFilterOf(value)), value);
});

test('displayText leaves project links out, wherever they stand, and keeps other links', () => {
    assert.equal(displayText(task(0), lookup), 'Offerte \\20');
    assert.equal(displayText(task(5), lookup), 'Bel [[Jan]] over morgen');
    assert.equal(displayText(task(7), lookup), 'Fiets');
    assert.equal(displayText(task(10), lookup), 'Embed ![[2611-tuin]]');
});

test('displayText keeps the links of a task that is nothing but its project', () => {
    assert.equal(displayText(task(6), lookup), '[[2612-verbouwing]]');
});

test('projectOrder: picked last first, then most open tasks, then by name', () => {
    const counts = new Map([[tuin.path, 3], [verbouwing.path, 5]]);
    const order = (last?: string) => projectOrder([oud, tuin, verbouwing], counts, last).map((p) => p.name);
    assert.deepEqual(order(), ['2612-verbouwing', '2611-tuin', '2501-oud']);
    assert.deepEqual(order(oud.path), ['2501-oud', '2612-verbouwing', '2611-tuin']);
});

test('buildCards shows a project below its task, an inherited one only where it isn\'t obvious', () => {
    const [card] = buildCards([note], filter(), { projects: lookup }, new Set());
    assert.deepEqual(show(card!), [
        'Offerte \\20 | 2612-verbouwing',
        'Bijlage', //                             its parent shows it
        'Scan', //                                so does the row above
        'Snoeien | (2611-tuin)', //               from a plain bullet, never a row
        'Bel [[Jan]] over morgen | 2611-tuin',
        '[[2612-verbouwing]] | 2612-verbouwing',
        'Fiets',
        'Oud werk | 2501-oud',
        'Beide | 2611-tuin | 2612-verbouwing',
        'Embed ![[2611-tuin]]',
    ]);
});

test('buildCards shows an inherited project faint when the filter hides the parent', () => {
    const [card] = buildCards([note], filter('scan'), { projects: lookup }, new Set());
    assert.deepEqual(show(card!), ['Scan | (2612-verbouwing)']);
});

test('buildCards starts over after a heading line', () => {
    const headed = snapshot('1-taken/a.md', ['- [ ] Ouder [[2611-tuin]]', '## Kop', '\t- [ ] Kind'].join('\n'));
    // The cache nests "Kind" under "Ouder" only by indentation; the heading between them still counts.
    const [card] = buildCards([headed], filter(), { projects: lookup }, new Set(), true);
    assert.deepEqual(show(card!), ['Ouder | 2611-tuin', '# Kop', 'Kind | (2611-tuin)']);
});

test('buildCards without a lookup knows no projects', () => {
    const [card] = buildCards([note], filter('offerte'), {}, new Set());
    assert.deepEqual(show(card!), ['Offerte [[2612-verbouwing]] \\20']);
});

test('buildCards with a project filter lists that project\'s tasks, inherited ones too', () => {
    const narrowing = { projects: lookup, project: projectFilterOf('2612-verbouwing') };
    const [card] = buildCards([note], filter(), narrowing, new Set());
    assert.deepEqual(show(card!).map((row) => row.split(' | ')[0]), [
        'Offerte \\20',
        'Bijlage',
        'Scan',
        '[[2612-verbouwing]]',
        'Beide',
    ]);
    const [without] = buildCards([note], filter(), { projects: lookup, project: projectFilterOf('-') }, new Set());
    assert.deepEqual(show(without!), ['Fiets', 'Embed ![[2611-tuin]]']);
});

test('a project filter is a filter for empty headings', () => {
    assert.ok(!isUnfiltered(filter(), { project: projectFilterOf('-') }));
    assert.ok(isUnfiltered(filter(), { projects: lookup }));
});

test('projectChoices counts each open project and the tasks without one, given the other filters', () => {
    const isOpen = (p: ProjectRef) => p !== oud;
    assert.deepEqual(projectChoices([note], filter(), new Set(), { projects: lookup }, isOpen), {
        none: 2,
        projects: [
            { name: '2612-verbouwing', count: 5 },
            { name: '2611-tuin', count: 3 },
        ],
    });
    // The project filter itself doesn't count; the query does.
    const narrowing = { projects: lookup, project: projectFilterOf('2611-tuin') };
    assert.deepEqual(projectChoices([note], filter('bel'), new Set(), narrowing, isOpen), {
        none: 0,
        projects: [{ name: '2611-tuin', count: 1 }],
    });
});

test('headingChoices counts with the project filter', () => {
    const headed = snapshot('1-taken/a.md', ['## Werk', '- [ ] A [[2611-tuin]]', '- [ ] B'].join('\n'));
    assert.deepEqual(headingChoices([headed], filter(), new Set(), { projects: lookup, project: projectFilterOf('-') }), [
        { text: 'Werk', count: 1 },
    ]);
});
