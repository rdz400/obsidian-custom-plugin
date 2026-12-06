import { Notice } from 'obsidian';

import { type ActionHost, byNote, tasksCount } from './actions';
import type { KeyedTask } from './cards';
import { deleteTasks as deleteFrom } from './moves';
import type { NoteChange } from './undo';
import { readNote, stillThere, writeNote } from './writer';

/**
 * Delete `tasks`, with their subtrees, from their notes: one guarded write
 * per note, all of them one action on the undo stack. `hidden` is how many of
 * them the filter hides, for the notice. True when something was deleted.
 *
 * There is no confirmation, as in Gmail: Mod+Z puts the tasks back.
 */
export async function deleteTasks(
    host: ActionHost,
    tasks: readonly KeyedTask[],
    hidden: number,
): Promise<boolean> {
    const { app, store } = host;
    const changes: NoteChange[] = [];
    const busy: string[] = [];
    let deleted = 0;
    let subtasks = 0;
    let missing = 0;
    let quoted = 0;
    for (const [file, inNote] of byNote(tasks)) {
        if (!stillThere(app, file)) {
            missing += inNote.length;
            continue;
        }
        const note = await readNote(app, store, file);
        if (!note) {
            busy.push(file.basename);
            continue;
        }
        const result = deleteFrom(note.text, note.cache, inNote.map(({ task }) => task));
        missing += result.taken.missing.length;
        quoted += result.taken.quoted.length;
        if (result.found === 0) continue;
        const written = await writeNote(app, file, note.text, result.text);
        if (!written) {
            missing += result.found;
            continue;
        }
        changes.push(written);
        deleted += result.found;
        subtasks += result.subtasks;
    }

    const problems: string[] = [];
    if (missing > 0) problems.push(`${missing} not found (changed meanwhile)`);
    if (quoted > 0) problems.push(`${quoted} in a quote or callout left alone`);
    if (busy.length > 0) problems.push(`${busy.join(', ')} still being saved; try again`);
    if (deleted === 0) {
        new Notice(['Nothing deleted', ...problems].join('; '));
        return false;
    }

    const count = tasksCount(deleted);
    host.undo.push({ label: `deleted ${count}`, changes });
    const along = subtasks === 0 ? '' : ` with ${subtasks} subtask${subtasks === 1 ? '' : 's'}`;
    const shown = hidden === 0 ? '' : ` (${hidden} hidden)`;
    new Notice([`Deleted ${count}${along}${shown}`, ...problems].join('; '));
    return true;
}
