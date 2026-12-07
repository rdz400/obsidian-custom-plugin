import { Notice, TFile } from 'obsidian';

import { withoutLines } from '../listblocks';
import { type ActionHost, byNote, tasksCount } from './actions';
import { blockIdsIn, blockLinks, linkedBlocks } from './blocklinks';
import type { KeyedTask } from './cards';
import { insertTasks, type MoveTarget, type Stay, staysFor, takeTasks, type Taken } from './moves';
import type { NoteChange } from './undo';
import { type NoteText, readNote, stillThere, writeNote } from './writer';

/** A source note of a move, read, with the blocks to take out of it. */
interface Source {
    note: NoteText;
    taken: Taken;
    /** How many of the tasks asked for were found. */
    found: number;
}

/** How the notice names the tasks that stay by the target's rule. */
const STAYED: Record<Stay, string> = {
    finished: 'finished, left for klaar',
    later: 'already in Later',
};

/**
 * Why nothing moved: every task stays by the target's rule, or sits in a
 * quote, or changed. `problems` are the caller's, `all` every problem.
 */
function nothingMoved(
    problems: readonly string[],
    all: readonly string[],
    stayed: ReadonlyMap<Stay, number>,
    quoted: boolean,
    missing: boolean,
): string {
    if (!quoted && !missing && stayed.size === 1 && stayed.has('later')) {
        return ['Already in Later', ...problems].join('; ');
    }
    if (stayed.size > 0) return ['Nothing moved', ...all].join('; ');
    return quoted
        ? 'Nothing moved: tasks in a quote or callout stay where they are'
        : 'Nothing moved: the tasks changed; try again';
}

/**
 * Move `tasks`, with their subtrees, to `target` in `file`, called `name` in
 * notices ("overview › Werk"). True when something moved. `problems` go in
 * the notice before those of the move ("2 not in today, left alone").
 *
 * Moving today's tasks to overview (`c`) leaves finished hierarchies for
 * klaar, and moving them to Later (`b`) leaves those already there; both
 * are told from the note as it is when writing.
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
    problems: readonly string[] = [],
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
    const stayed = new Map<Stay, number>();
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
        const stays = staysFor(target, note.cache, source === file);
        const taken = takeTasks(note.text, note.cache, inNote.map(({ task }) => task), stays);
        missing += taken.missing.length;
        quoted += taken.quoted.length;
        for (const { why } of taken.stayed) stayed.set(why, (stayed.get(why) ?? 0) + 1);
        const found = inNote.length - taken.missing.length - taken.quoted.length - taken.stayed.length;
        if (found > 0) sources.push({ note, taken, found });
    }
    if (busy.length > 0) {
        new Notice(`${busy.join(', ')} is still being saved; try again`);
        return false;
    }
    const all: string[] = [...problems];
    for (const [why, count] of stayed) all.push(`${count} ${STAYED[why]}`);
    if (missing > 0) all.push(`${missing} not found (changed meanwhile)`);
    if (quoted > 0) all.push(`${quoted} in a quote or callout left alone`);

    if (sources.length === 0) {
        new Notice(nothingMoved(problems, all, stayed, quoted > 0, missing > 0));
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
    const unlinked: string[] = [];
    for (const { note, taken } of sources) {
        if (note.file === file) continue;
        const lines = note.text.split('\n');
        const rest = withoutLines(lines, taken.lines).join('\n');
        const out = await writeNote(app, note.file, note.text, rest);
        if (!out) {
            leftIn.push(note.file.basename);
            continue;
        }
        changes.push(out);
        // Links to a block that left its note point at a line that isn't there.
        const ids = blockIdsIn([...taken.lines].map((line) => lines[line] ?? ''));
        const linked = linkedBlocks(app, note.file, ids);
        if (linked > 0) unlinked.push(`${blockLinks(linked)} still point to ${note.file.basename}`);
    }

    const count = tasksCount(sources.reduce((sum, source) => sum + source.found, 0));
    host.undo.push({ label: `moved ${count} to ${name}`, changes });

    const message =
        leftIn.length > 0
            ? `Copied to ${name} but left in ${leftIn.join(', ')} too: ${leftIn.join(', ')} changed`
            : `Moved ${count} to ${name}`;
    new Notice([message, ...all, ...unlinked].join('; '));
    return true;
}
