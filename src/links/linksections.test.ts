import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf } from '../shared/testcache';
import {
    PROPERTIES_SECTION,
    TOP_SECTION,
    headingSections,
    headingText,
    sameSection,
    sectionAt,
} from './linksections';

const NOTE = [
    '# Title', //            0
    'intro [[A]]', //        1
    '## First', //           2
    'text [[B]]', //         3
    '### Sub', //            4
    'more [[C]]', //         5
    '## Second [[D|Dee]]', // 6
    'last [[E]]', //         7
].join('\n');

test('only H2 headings start a section', () => {
    const sections = headingSections(cacheOf(NOTE).headings);
    assert.deepEqual(
        sections.map(({ title, start }) => [title, start]),
        [
            ['First', 2],
            ['Second Dee', 6],
        ],
    );
});

test('a line belongs to the last H2 at or above it', () => {
    const sections = headingSections(cacheOf(NOTE).headings);
    assert.equal(sectionAt(sections, 1), TOP_SECTION);
    assert.equal(sectionAt(sections, 2).title, 'First');
    assert.equal(sectionAt(sections, 5).title, 'First');
    assert.equal(sectionAt(sections, 6).title, 'Second Dee');
    assert.equal(sectionAt(sections, 7).title, 'Second Dee');
});

test('a note without H2 headings, or a link without a line, is all top', () => {
    assert.equal(sectionAt(headingSections(cacheOf('# Only\n### Not\n[[A]]').headings), 2), TOP_SECTION);
    assert.equal(sectionAt(headingSections(undefined), 0), TOP_SECTION);
    assert.equal(sectionAt(headingSections(cacheOf(NOTE).headings), undefined), TOP_SECTION);
});

test('heading text reads its links as plain text', () => {
    assert.equal(headingText('Over [[Project X]]'), 'Over Project X');
    assert.equal(headingText('[[Map/Note|Alias]] notes'), 'Alias notes');
    assert.equal(headingText('See [the site](https://x.com) '), 'See the site');
});

test('sections are told apart by kind and start', () => {
    const [first] = headingSections(cacheOf(NOTE).headings);
    assert.ok(first);
    assert.ok(sameSection(first, { ...first }));
    assert.ok(!sameSection(TOP_SECTION, PROPERTIES_SECTION));
    assert.ok(!sameSection(TOP_SECTION, { kind: 'heading', title: '', start: 0 }));
});
