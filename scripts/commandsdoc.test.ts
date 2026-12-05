import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOC, collect, entriesOf, render } from './commandsdoc';

test('docs/commands.md is up to date (run npm run commands)', () => {
    assert.equal(readFileSync(DOC, 'utf8'), render(collect()));
});

test('a command made in a loop gets placeholders', () => {
    const code = `
        for (const note of GTD_NOTES) {
            plugin.addCommand({ id: \`open-\${note.id}\`, name: \`Open \${note.name}\`, icon: note.icon, callback: open });
        }`;
    assert.deepEqual(entriesOf(code, 'tasks'), [
        { feature: 'tasks', name: 'Open {note.name}', id: 'open-{note.id}', icon: '{note.icon}' },
    ]);
});

test('a ribbon icon belongs to the command with its name', () => {
    const code = `
        plugin.addCommand({ id: 'a', name: 'Open a', icon: 'x', callback: () => openA() });
        plugin.addRibbonIcon('x', 'Open a', () => somethingElse());`;
    assert.equal(entriesOf(code, 'f')[0]?.ribbon, 'Open a');
});

test('else to the command with its callback', () => {
    const code = `
        plugin.addCommand({ id: 'add', name: 'Add a record', icon: 'x', callback: () => add(app) });
        plugin.addRibbonIcon('x', 'Add', () =>
            void add(app),
        );`;
    assert.equal(entriesOf(code, 'f')[0]?.ribbon, 'Add');
});

test('a ribbon icon without a command gets a row of its own', () => {
    const code = `plugin.addRibbonIcon('x', 'Lonely', () => go());`;
    assert.deepEqual(entriesOf(code, 'f'), [
        { feature: 'f', name: 'Lonely', id: '', icon: 'x', ribbon: 'Lonely' },
    ]);
});

test('an addCommand without an object literal is an error', () => {
    assert.throws(() => entriesOf('plugin.addCommand(command);', 'f'), /object literal/);
});
