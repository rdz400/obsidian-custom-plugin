/**
 * Commands overview
 * =================
 *
 * Writes docs/commands.md: every command the plugin adds, with its feature,
 * name, ID, icon and whether a ribbon icon runs it. It reads the source in
 * src/ rather than the running plugin, so the result is the same whichever
 * vault the plugin is in.
 *
 * - `npm run commands` writes the file.
 * - `npm test` fails while the file is out of date (commandsdoc.test.ts).
 *
 * A command made in a loop (one per GTD note, one per tag) is one row, with
 * the loop variable as a placeholder: `open-{note.id}`.
 *
 * A ribbon icon belongs to the command with the same name, or else to the
 * command in the same file with the same callback. A ribbon icon that matches
 * no command gets a row of its own.
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/** A command or a ribbon icon found in the source. */
export interface Entry {
    /** The feature folder in src/, such as `tasks`. */
    feature: string;
    /** The command's name, or a lone ribbon icon's title. */
    name: string;
    /** The command's ID, without the plugin's prefix; empty for a lone ribbon icon. */
    id: string;
    icon: string;
    /** The ribbon icon's title, when a ribbon icon runs the command. */
    ribbon?: string;
}

/** A call found in one file, before ribbon icons are matched to commands. */
interface Found {
    name: string;
    id: string;
    icon: string;
    /** The callback's source, to match a ribbon icon to its command. */
    callback: string;
}

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
export const SRC = join(ROOT, 'src');
export const DOC = join(ROOT, 'docs', 'commands.md');

/**
 * An argument as text: a string as it is, a template literal with each
 * `${expression}` as `{expression}`, anything else as `{expression}`.
 */
function text(node: ts.Node | undefined, source: ts.SourceFile): string {
    if (!node) return '';
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
    if (ts.isTemplateExpression(node)) {
        return (
            node.head.text +
            node.templateSpans
                .map((span) => `{${span.expression.getText(source)}}${span.literal.text}`)
                .join('')
        );
    }
    return `{${node.getText(source)}}`;
}

/** A callback's source without whitespace, a leading `void` or `() =>`. */
function callbackKey(node: ts.Node | undefined, source: ts.SourceFile): string {
    if (!node) return '';
    return node
        .getText(source)
        .replace(/\s+/g, '')
        .replace(/^\(\)=>/, '')
        .replace(/^void/, '');
}

/** The property `name` of an object literal. */
function property(object: ts.ObjectLiteralExpression, name: string): ts.Expression | undefined {
    for (const prop of object.properties) {
        if (ts.isPropertyAssignment(prop) && prop.name.getText() === name) return prop.initializer;
        if (ts.isShorthandPropertyAssignment(prop) && prop.name.text === name) return prop.name;
    }
    return undefined;
}

/** The commands and ribbon icons in one file's source; `file` is for errors. */
export function findInSource(code: string, file = 'source.ts'): { commands: Found[]; ribbons: Found[] } {
    const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
    const commands: Found[] = [];
    const ribbons: Found[] = [];

    const visit = (node: ts.Node): void => {
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
            const method = node.expression.name.text;
            const [first, second, third] = node.arguments;
            const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
            if (method === 'addCommand') {
                if (!first || !ts.isObjectLiteralExpression(first)) {
                    throw new Error(`${file}:${line}: addCommand without an object literal`);
                }
                commands.push({
                    name: text(property(first, 'name'), source),
                    id: text(property(first, 'id'), source),
                    icon: text(property(first, 'icon'), source),
                    callback: callbackKey(property(first, 'callback'), source),
                });
            } else if (method === 'addRibbonIcon') {
                ribbons.push({
                    name: text(second, source),
                    id: '',
                    icon: text(first, source),
                    callback: callbackKey(third, source),
                });
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(source);
    return { commands, ribbons };
}

/** One file's entries: each command, with its ribbon icon if it has one. */
export function entriesOf(code: string, feature: string, file?: string): Entry[] {
    const { commands, ribbons } = findInSource(code, file);
    const entries: Entry[] = commands.map(({ name, id, icon }) => ({ feature, name, id, icon }));
    for (const ribbon of ribbons) {
        let index = commands.findIndex((c) => c.name === ribbon.name);
        if (index < 0) {
            index = commands.findIndex((c) => c.callback !== '' && c.callback === ribbon.callback);
        }
        const entry = entries[index];
        if (entry && entry.ribbon === undefined) entry.ribbon = ribbon.name;
        else entries.push({ feature, name: ribbon.name, id: '', icon: ribbon.icon, ribbon: ribbon.name });
    }
    return entries;
}

/** The TypeScript files below `dir`, tests left out. */
function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
        const path = join(dir, item.name);
        if (item.isDirectory()) return sourceFiles(path);
        return item.name.endsWith('.ts') && !item.name.endsWith('.test.ts') ? [path] : [];
    });
}

/** Every entry in src/, by feature, then by name. */
export function collect(src = SRC): Entry[] {
    const entries = sourceFiles(src).flatMap((path) => {
        const file = relative(src, path);
        const feature = file.includes(sep) ? file.split(sep)[0]! : '(main)';
        return entriesOf(readFileSync(path, 'utf8'), feature, `src/${file}`);
    });
    return entries.sort(
        (a, b) => a.feature.localeCompare(b.feature) || a.name.localeCompare(b.name),
    );
}

/** A table cell: no pipes or line breaks to break the table. */
function cell(value: string): string {
    return value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

/** docs/commands.md for these entries. */
export function render(entries: Entry[]): string {
    const ribbon = (e: Entry) =>
        e.ribbon === undefined ? '' : e.ribbon === e.name ? '✓' : `✓ "${cell(e.ribbon)}"`;
    const rows = entries.map(
        (e) =>
            `| ${e.feature} | ${cell(e.name)} | ${e.id ? `\`${cell(e.id)}\`` : '—'} | ${cell(e.icon)} | ${ribbon(e)} |`,
    );
    return [
        '# Commands',
        '',
        '<!-- Generated by `npm run commands` from the source in src/. Do not edit by hand. -->',
        '',
        `${entries.filter((e) => e.id).length} commands, ${entries.filter((e) => e.ribbon !== undefined).length} with a ribbon icon. ` +
            'IDs are prefixed with `plugin-van-ronald:`. A `{placeholder}` marks a command made ' +
            'in a loop, once per GTD note or tag. The ribbon column shows the ribbon icon\'s ' +
            'title when it differs from the command\'s name; an ID of — is a ribbon icon without a command.',
        '',
        '| Feature | Name | ID | Icon | Ribbon |',
        '|---|---|---|---|---|',
        ...rows,
        '',
    ].join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    writeFileSync(DOC, render(collect()));
    process.stdout.write(`Wrote ${relative(ROOT, DOC)}\n`);
}
