import { Notice, TFile } from 'obsidian';

import { withoutLines } from '../listblocks';
import { type ActionHost, byNote, tasksCount } from './actions';
import type { KeyedTask } from './cards';
import { insertTasks, type MoveTarget, takeTasks, type Taken } from './moves';
import type { NoteChange } from './undo';
import { type NoteText, readNote, stillThere, writeNote } from './writer';

/** A source note of a move, read, with the blocks to take out of it. */
interface Source {
    note: NoteText;
    taken: Taken;
    /** How many of the tasks asked for were found. */
    found: number;
}

/**
 * Move `tasks`, with their subtrees, to `target` in `file`, called `name` in
 * notices ("overview › Werk"). True when something moved.
 *
 * Nothing is ever in neither note: every source is read and its blocks worked
 * out first, then the target is written, then each source, guarded by the
 * text it was read as. A source that changed meanwhile keeps its tasks, which
 * are then in both notes, and the notice says so. When the target is a
 * source too, it is one write: in, then out.
 */
export async function moveTasks(
    host: ActionHost,
    tasks: readonly KeyedTask[],
    file: TFile,
    target: MoveTarget,
    name: string,
): Promise<boolean> {
    const { app, store } = host;
    if (!stillThere(app, file)) {
        new Notice(`${name} is gone`);
        return false;
    }

    const sources: Source[] = [];
    const busy: string[] = [];
    let missing = 0;
    let quoted = 0;
    for (const [source, inNote] of byNote(tasks)) {
        if (!stillThere(app, source)) {
            missing += inNote.length;
            continue;
        }
        const note = await readNote(app, store, source);
        if (!note) {
            busy.push(source.basename);
            continue;
        }
        const taken = takeTasks(note.text, note.cache, inNote.map(({ task }) => task));
        missing += taken.missing.length;
        quoted += taken.quoted.length;
        const found = inNote.length - taken.missing.length - taken.quoted.length;
        if (found > 0) sources.push({ note, taken, found });
    }
    if (busy.length > 0) {
        new Notice(`${busy.join(', ')} is still being saved; try again`);
        return false;
    }
    if (sources.length === 0) {
        new Notice(
            quoted > 0
                ? 'Nothing moved: tasks in a quote or callout stay where they are'
                : 'Nothing moved: the tasks changed; try again',
        );
        return false;
    }

    const own = sources.find((source) => source.note.file === file);
    const targetNote = own?.note ?? (await readNote(app, store, file));
    if (!targetNote) {
        new Notice(`${file.basename} is still being saved; try again`);
        return false;
    }
    const blocks = sources.flatMap((source) => source.taken.text);
    const next = insertTasks(targetNote.text, targetNote.cache, target, blocks, own?.taken.lines);
    if (next === undefined) {
        const heading = target.kind === 'heading' ? target.text : '';
        new Notice(`Heading '${heading}' is no longer in ${file.basename}`);
        return false;
    }
    // Only tasks already last where they go leave the text as it is.
    if (next === targetNote.text) return false;

    const changes: NoteChange[] = [];
    const written = await writeNote(app, file, targetNote.text, next);
    if (!written) {
        new Notice(`Nothing moved: ${file.basename} changed; try again`);
        return false;
    }
    changes.push(written);

    const leftIn: string[] = [];
    for (const { note, taken } of sources) {
        if (note.file === file) continue;
        const rest = withoutLines(note.text.split('\n'), taken.lines).join('\n');
        const out = await writeNote(app, note.file, note.text, rest);
        if (out) changes.push(out);
        else leftIn.push(note.file.basename);
    }

    const count = tasksCount(sources.reduce((sum, source) => sum + source.found, 0));
    host.undo.push({ label: `moved ${count} to ${name}`, changes });

    const problems: string[] = [];
    if (missing > 0) problems.push(`${missing} not found (changed meanwhile)`);
    if (quoted > 0) problems.push(`${quoted} in a quote or callout left alone`);
    const message =
        leftIn.length > 0
            ? `Copied to ${name} but left in ${leftIn.join(', ')} too: ${leftIn.join(', ')} changed`
            : `Moved ${count} to ${name}`;
    new Notice([message, ...problems].join('; '));
    return true;
}
