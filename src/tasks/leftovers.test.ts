import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cacheOf } from '../shared/testcache';
import { takeLeftovers } from './leftovers';

const today = [
    '---',
    'type: taken',
    '---',
    '# Vandaag',
    '',
    '- [ ] Bel Jan #vandaag #prio',
    '\t- [x] nummer opzoeken #vandaag',
    '\t- notitie bij Jan',
    '- [x] Klaar #vandaag',
    '\t- [x] sub',
    '- [-] Afgezegd',
    '',
    '- Werk',
    '\t- [ ] onder bullet',
    '',
    '- [ ] Offerte #vandaag/later \\30',
    '',
    '> - [ ] in callout',
].join('\n');

test('takeLeftovers takes out the open task hierarchies, in note order, tags and all', () => {
    const { text, taken, moved } = takeLeftovers(today, cacheOf(today));
    assert.equal(moved, 2);
    assert.equal(
        taken,
        [
            '- [ ] Bel Jan #vandaag #prio',
            '\t- [x] nummer opzoeken #vandaag',
            '\t- notitie bij Jan',
            '- [ ] Offerte #vandaag/later \\30',
        ].join('\n'),
    );
    assert.equal(
        text,
        [
            '---',
            'type: taken',
            '---',
            '# Vandaag',
            '',
            '- [x] Klaar #vandaag',
            '\t- [x] sub',
            '- [-] Afgezegd',
            '',
            '- Werk',
            '\t- [ ] onder bullet',
            '',
            '> - [ ] in callout',
        ].join('\n'),
    );
});

test('takeLeftovers leaves a note with only closed tasks alone', () => {
    const done = '# Vandaag\n\n- [x] Een\n\t- [X] Twee\n- [-] Vier\n- Bullet\n\t- [ ] Drie';
    assert.deepEqual(takeLeftovers(done, cacheOf(done)), { text: done, taken: '', moved: 0 });
});

test('takeLeftovers moves a finished task with an open subtask', () => {
    const note = '- [x] Een\n\t- [ ] Twee';
    const { text, taken, moved } = takeLeftovers(note, cacheOf(note));
    assert.equal(moved, 1);
    assert.equal(taken, note);
    assert.equal(text, '');
});
