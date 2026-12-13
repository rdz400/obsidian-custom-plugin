import assert from 'node:assert/strict';
import { test } from 'node:test';

import { newProjectContent, newProjectPath } from './newproject';

const DATE = new Date(2026, 11, 12, 9, 30);

test('a new project is named as typed, without a date, in 1-projecten', () => {
    assert.equal(newProjectPath('Tuin opknappen'), '1-projecten/Tuin opknappen.md');
    assert.equal(newProjectPath('  Café   bezoek! '), '1-projecten/Café bezoek!.md');
});

test('characters a note name cannot hold are left out', () => {
    assert.equal(newProjectPath('Overleg: Jan/Piet [#1]?'), '1-projecten/Overleg JanPiet 1.md');
    assert.equal(newProjectPath('.verborgen'), '1-projecten/verborgen.md');
});

test('a title with nothing to name it by gives no path', () => {
    assert.equal(newProjectPath('???'), null);
    assert.equal(newProjectPath('   '), null);
    assert.equal(newProjectPath(''), null);
});

test('the content is the template frontmatter, backlog, dated today', () => {
    assert.equal(
        newProjectContent(DATE),
        '---\ndatum: 2026-12-12\ntype: project\nlinks:\ngebieden:\nstatus: backlog\ntags:\neind:\nherinnering:\n---\n',
    );
});
