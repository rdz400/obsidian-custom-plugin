import assert from 'node:assert/strict';
import { test } from 'node:test';

import { testFile } from '../../shared/testcache';
import type { NoteHeading } from '../manager/cards';
import { findHeadingByName, headingChoices, type Place } from './places';

const h = (line: number, level: number, text: string): NoteHeading => ({ line, level, text });

const today: Place = {
    id: 'today',
    name: 'today',
    letter: 'a',
    file: testFile('0-taken/today.md'),
    headings: [h(0, 2, 'Werk'), h(4, 3, 'Later'), h(8, 2, 'Thuis')],
};
const overview: Place = {
    id: 'overview',
    name: 'overview',
    letter: 's',
    file: testFile('0-taken/overview.md'),
    headings: [h(0, 2, 'Werk'), h(6, 2, 'Uit vandaag [[261212]]')],
};
const places = [today, overview];

const names = (choices: ReturnType<typeof headingChoices>) =>
    choices.map(({ place, heading, indent }) => `${place.name}:${heading.text}:${indent}`);

test('headingChoices lists the current note\'s headings, indented, while nothing is typed', () => {
    assert.deepEqual(names(headingChoices(places, today, '  ')), [
        'today:Werk:0',
        'today:Later:1',
        'today:Thuis:0',
    ]);
});

test('headingChoices puts the current note first, then the other notes', () => {
    assert.deepEqual(names(headingChoices(places, overview, 'werk')), ['overview:Werk:0', 'today:Werk:0']);
});

test('headingChoices matches every word, the note\'s name too for another note', () => {
    assert.deepEqual(names(headingChoices(places, today, 'overview werk')), ['overview:Werk:0']);
    assert.deepEqual(names(headingChoices(places, today, 'today werk')), []);
    assert.deepEqual(names(headingChoices(places, today, 'uit 261212')), ['overview:Uit vandaag [[261212]]:0']);
});

test('headingChoices has nothing for a note without headings', () => {
    const inbox: Place = { id: 'inbox', name: 'inbox', file: testFile('0-taken/inbox.md'), headings: [] };
    assert.deepEqual(headingChoices([inbox], inbox, ''), []);
});

test('findHeadingByName finds a heading by its name, case and spaces ignored', () => {
    assert.deepEqual(findHeadingByName(today.headings, ' thuis '), { heading: h(8, 2, 'Thuis') });
});

test('findHeadingByName takes part of a name when only one heading has it', () => {
    assert.deepEqual(findHeadingByName(overview.headings, 'vandaag'), {
        heading: h(6, 2, 'Uit vandaag [[261212]]'),
    });
});

test('findHeadingByName says when no heading or several have the name', () => {
    assert.deepEqual(findHeadingByName(today.headings, 'tuin'), { problem: 'none' });
    assert.deepEqual(findHeadingByName(today.headings, 'r'), { problem: 'several' });
    const twice = [h(0, 2, 'Later'), h(5, 2, 'Later')];
    assert.deepEqual(findHeadingByName(twice, 'later'), { problem: 'several' });
});

test('findHeadingByName prefers the exact name over a longer one holding it', () => {
    const headings = [h(0, 2, 'Werk'), h(3, 2, 'Werk thuis')];
    assert.deepEqual(findHeadingByName(headings, 'werk'), { heading: h(0, 2, 'Werk') });
});
