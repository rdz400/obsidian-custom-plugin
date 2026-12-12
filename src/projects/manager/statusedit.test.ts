import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findStatus } from '../statuses';
import { applyStatus, revertStatus } from './statusedit';

const TODAY = '2026-12-12';

test('closing writes the status and today as eind, and undo puts both back', () => {
    const fm: Record<string, unknown> = { type: 'project', status: 'actief', eind: null };
    const edit = applyStatus(fm, findStatus('klaar')!, TODAY);
    assert.deepEqual(fm, { type: 'project', status: 'klaar', eind: TODAY });
    assert.ok(edit);
    assert.equal(revertStatus(fm, edit), true);
    assert.deepEqual(fm, { type: 'project', status: 'actief', eind: null });
});

test('nothing written, and nothing to undo, when the note already holds it', () => {
    const fm: Record<string, unknown> = { status: 'backlog', eind: null };
    assert.equal(applyStatus(fm, findStatus('backlog')!, TODAY), undefined);
    assert.deepEqual(fm, { status: 'backlog', eind: null });
});

test('undo removes keys that were not there', () => {
    const fm: Record<string, unknown> = { type: 'project' };
    const edit = applyStatus(fm, findStatus('actief')!, TODAY)!;
    assert.deepEqual(fm, { type: 'project', status: 'actief', eind: null });
    revertStatus(fm, edit);
    assert.deepEqual(fm, { type: 'project' });
});

test('undo leaves a note alone that changed since', () => {
    const fm: Record<string, unknown> = { status: 'actief', eind: '2026-01-01' };
    const edit = applyStatus(fm, findStatus('wachten')!, TODAY)!;
    assert.deepEqual(fm, { status: 'wachten', eind: null });
    fm.status = 'misschien';
    assert.equal(revertStatus(fm, edit), false);
    assert.deepEqual(fm, { status: 'misschien', eind: null });
});

test('undo of a repaired eind brings the stray date back', () => {
    const fm: Record<string, unknown> = { status: 'actief', eind: '2026-01-01' };
    const edit = applyStatus(fm, findStatus('actief')!, TODAY)!;
    assert.deepEqual(fm, { status: 'actief', eind: null });
    assert.equal(revertStatus(fm, edit), true);
    assert.deepEqual(fm, { status: 'actief', eind: '2026-01-01' });
});
