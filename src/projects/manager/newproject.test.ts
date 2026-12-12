import assert from 'node:assert/strict';
import { test } from 'node:test';

import { newProjectContent, newProjectPath } from './newproject';

const DATE = new Date(2026, 11, 12, 9, 30);

test('a new project is named by the naming convention, in 1-projecten', () => {
    assert.equal(newProjectPath('Tuin opknappen', DATE), '1-projecten/261212-tuin-opknappen.md');
    assert.equal(newProjectPath('  Café bezoek! ', DATE), '1-projecten/261212-cafe-bezoek.md');
});

test('a title with nothing to name it by gives no path', () => {
    assert.equal(newProjectPath('---', DATE), null);
    assert.equal(newProjectPath('', DATE), null);
});

test('the content is the template frontmatter, backlog, dated today', () => {
    assert.equal(
        newProjectContent(DATE),
        '---\ndatum: 2026-12-12\ntype: project\nlinks:\ngebieden:\nstatus: backlog\ntags:\neind:\nherinnering:\n---\n',
    );
});
