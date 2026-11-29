import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dateKey, formatDatum, parseDatum } from './date';

test('parseDatum reads both spellings of a datum', () => {
    assert.equal(parseDatum('2026-10-24'), 20261024);
    assert.equal(parseDatum(' 20261024 '), 20261024);
    assert.equal(parseDatum(20261024), 20261024);
});

test('parseDatum turns down what is not a date', () => {
    assert.equal(parseDatum('{{date:YYYY-MM-DD}}'), undefined);
    assert.equal(parseDatum('2026-13-01'), undefined);
    assert.equal(parseDatum('2026-01-00'), undefined);
    assert.equal(parseDatum(undefined), undefined);
    assert.equal(parseDatum(['2026-10-24']), undefined);
});

test('formatDatum writes the day first', () => {
    assert.equal(formatDatum(20261024), '24-10-2026');
});

test('dateKey matches parseDatum', () => {
    assert.equal(dateKey(new Date(2026, 0, 5)), parseDatum('2026-01-05'));
});
