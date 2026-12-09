import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findEstimate } from './estimate/estimate';
import { insertLink, linkSpans, removeLinks, setProjectLink } from './projectlinks';

/** Projects by link target, as a test vault would resolve them. */
const PROJECTS: Record<string, string> = {
    '2612-verbouwing': 'projecten/2612-verbouwing.md',
    'projecten/2612-verbouwing': 'projecten/2612-verbouwing.md',
    '2611-tuin': 'projecten/2611-tuin.md',
};
const projectOf = (target: string) => PROJECTS[target];
const verbouwing = { link: '[[2612-verbouwing]]', path: 'projecten/2612-verbouwing.md' };
const tuin = { link: '[[2611-tuin]]', path: 'projecten/2611-tuin.md' };

test('linkSpans finds each wikilink with its target, but no embed', () => {
    const line = '- [ ] Bel [[Jan|jan]] over [[2611-tuin#Fase 1]] ![[2612-verbouwing]]';
    assert.deepEqual(
        linkSpans(line).map((span) => [span.target, line.slice(span.from, span.to)]),
        [
            ['Jan', '[[Jan|jan]]'],
            ['2611-tuin', '[[2611-tuin#Fase 1]]'],
        ],
    );
});

test('insertLink puts the link after the text', () => {
    assert.equal(insertLink('- [ ] Bel Jan', '[[x]]'), '- [ ] Bel Jan [[x]]');
    assert.equal(insertLink('  - [ ] Bel Jan', '[[x]]'), '  - [ ] Bel Jan [[x]]');
    assert.equal(insertLink('- [ ] Bel [[Jan]]', '[[x]]'), '- [ ] Bel [[Jan]] [[x]]');
});

test('insertLink goes before an estimate, tags and a block id, and the estimate still counts', () => {
    const line = insertLink('- [ ] Bel Jan \\20 #prio #thuis ^abc', '[[x]]');
    assert.equal(line, '- [ ] Bel Jan [[x]] \\20 #prio #thuis ^abc');
    assert.equal(findEstimate(line)?.minutes, 20);
    assert.equal(insertLink('- [ ] Bel Jan #prio', '[[x]]'), '- [ ] Bel Jan [[x]] #prio');
    assert.equal(insertLink('- [ ] Bel Jan ^abc', '[[x]]'), '- [ ] Bel Jan [[x]] ^abc');
    assert.equal(insertLink('- [ ] Bel #werk Jan #prio', '[[x]]'), '- [ ] Bel #werk Jan [[x]] #prio');
});

test('insertLink on a task with no text, or tags right after the checkbox', () => {
    assert.equal(insertLink('- [ ] ', '[[x]]'), '- [ ] [[x]]');
    assert.equal(insertLink('- [ ]', '[[x]]'), '- [ ] [[x]]');
    assert.equal(insertLink('- [ ] #werk', '[[x]]'), '- [ ] [[x]] #werk');
    assert.equal(insertLink('- [ ] \\20', '[[x]]'), '- [ ] [[x]] \\20');
});

test('insertLink keeps whitespace at the end of the line where it was', () => {
    assert.equal(insertLink('- [ ] Bel  ', '[[x]]'), '- [ ] Bel [[x]]  ');
});

test('removeLinks takes a link out with one space, wherever it stands', () => {
    const drop = (target: string) => target === 'x';
    assert.equal(removeLinks('- [ ] Bel Jan [[x]]', drop), '- [ ] Bel Jan');
    assert.equal(removeLinks('- [ ] [[x]] Bel Jan', drop), '- [ ] Bel Jan');
    assert.equal(removeLinks('- [ ] Bel [[x]] Jan', drop), '- [ ] Bel Jan');
    assert.equal(removeLinks('- [ ] Bel [[x|de x]] \\20 #prio ^abc', drop), '- [ ] Bel \\20 #prio ^abc');
    assert.equal(removeLinks('- [ ] [[x]] [[x#Fase]] Bel', drop), '- [ ] Bel');
    assert.equal(removeLinks('- [ ] [[x]]', drop), '- [ ] ');
});

test('removeLinks leaves other links, embeds and the checkbox alone', () => {
    const drop = (target: string) => target === 'x';
    assert.equal(removeLinks('- [ ] Bel [[Jan]] ![[x]]', drop), '- [ ] Bel [[Jan]] ![[x]]');
    assert.equal(removeLinks('\t- [x] [[x]]Bel', drop), '\t- [x] Bel');
});

test('setProjectLink adds the project when the line has none', () => {
    assert.equal(
        setProjectLink('- [ ] Bel \\20 #prio ^abc', verbouwing, projectOf),
        '- [ ] Bel [[2612-verbouwing]] \\20 #prio ^abc',
    );
});

test('setProjectLink replaces another project, wherever it stands', () => {
    assert.equal(setProjectLink('- [ ] Bel [[2611-tuin]] morgen #prio', verbouwing, projectOf), '- [ ] Bel morgen [[2612-verbouwing]] #prio');
    assert.equal(setProjectLink('- [ ] [[2611-tuin]] Bel', verbouwing, projectOf), '- [ ] Bel [[2612-verbouwing]]');
});

test('setProjectLink keeps a link to the project as it is, and drops the others', () => {
    const line = '- [ ] Bel [[projecten/2612-verbouwing|de verbouwing]] #prio';
    assert.equal(setProjectLink(line, verbouwing, projectOf), line);
    assert.equal(
        setProjectLink('- [ ] Bel [[2611-tuin]] [[2612-verbouwing#Fase 1]]', verbouwing, projectOf),
        '- [ ] Bel [[2612-verbouwing#Fase 1]]',
    );
});

test('setProjectLink leaves links that are no project alone', () => {
    assert.equal(
        setProjectLink('- [ ] Bel [[Jan]] over [[Onbekend]]', tuin, projectOf),
        '- [ ] Bel [[Jan]] over [[Onbekend]] [[2611-tuin]]',
    );
});

test('setProjectLink without a project takes every project link out', () => {
    assert.equal(
        setProjectLink('- [ ] Bel [[2611-tuin]] [[Jan]] [[2612-verbouwing]] \\20', undefined, projectOf),
        '- [ ] Bel [[Jan]] \\20',
    );
    assert.equal(setProjectLink('- [ ] Bel [[Jan]]', undefined, projectOf), '- [ ] Bel [[Jan]]');
});
