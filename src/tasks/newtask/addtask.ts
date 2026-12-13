import { App, Notice, TFile } from 'obsidian';

import { freshCache } from '../../shared/editor/freshcache';
import { appendToNote } from '../../shared/vault';
import type { NoteHeading } from '../manager/cards';
import { insertTasks } from '../manager/moves';
import { readText, stillThere, writeNote } from '../manager/writer';

/** How often adding under a heading reads the note again when it changed while writing. */
const TRIES = 3;

/**
 * Add `line` to `file`, called `name` in the notice: at its end, or with
 * `heading` at the end of that heading's section, where the task manager's
 * move puts tasks. Says so in a notice. Returns whether it was written.
 */
export async function addTaskLine(
    app: App,
    file: TFile,
    name: string,
    line: string,
    heading?: NoteHeading,
): Promise<boolean> {
    const where = heading ? `${name} › ${heading.text}` : name;
    try {
        const added = heading ? await addUnderHeading(app, file, heading, line) : await appendLine(app, file, line);
        if (added !== true) {
            new Notice(added);
            return false;
        }
    } catch (error) {
        console.error('Plugin van Ronald: could not add the task', error);
        new Notice(`Could not add the task to ${where}`);
        return false;
    }
    new Notice(`Task added to ${where}`);
    return true;
}

async function appendLine(app: App, file: TFile, line: string): Promise<true> {
    await appendToNote(app, file, line);
    return true;
}

/**
 * Put `line` in at the end of `heading`'s section of `file`, from the note as
 * it is now: its editor's text when it is open in one, written through that
 * editor and only while it still reads the same, as the task manager writes.
 * True, or what the notice says instead.
 */
async function addUnderHeading(
    app: App,
    file: TFile,
    heading: NoteHeading,
    line: string,
): Promise<true | string> {
    for (let i = 0; i < TRIES; i++) {
        if (!stillThere(app, file)) return `${file.basename} is gone`;
        const text = await readText(app, file);
        const cache = await freshCache(app, file, text);
        if (!cache) continue;
        const target = { kind: 'heading', level: heading.level, text: heading.text, line: heading.line } as const;
        const next = insertTasks(text, cache, target, [line]);
        if (next === undefined) return `Heading "${heading.text}" is no longer in ${file.basename}`;
        if (await writeNote(app, file, text, next)) return true;
    }
    return `${file.basename} kept changing; the task wasn't added`;
}
