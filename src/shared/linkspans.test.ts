import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkSpans, removeLinks } from './linkspans';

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
