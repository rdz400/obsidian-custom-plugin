import { App, MarkdownView, Notice, type TFile } from 'obsidian';

import { freshCache } from '../shared/editor/freshcache';
import { closedSubtrees } from './closedtasks';
import { todayLink, underHeading } from './dayheading';
import { outdent, withoutLines } from './listblocks';
import { Move } from './undomove';

/** The note finished tasks are moved to, and opened by "Open klaar". */
const KLAAR_NOTE = 'klaar';

/**
 * The "klaar" note, resolved the way `[[klaar]]` is: in any folder, and the
 * same note for moving and opening when more than one note is called that.
 */
function findKlaarNote(app: App): TFile | null {
    return app.metadataCache.getFirstLinkpathDest(KLAAR_NOTE, '');
}

/**
 * Move every closed task (done `[x]` or cancelled `[-]`) of the active note,
 * a task note, to the note named "klaar", under a heading for today. The
 * command is only offered in task notes, where the task rule of open and
 * closed holds.
 *
 * A closed task goes with everything below it, wherever it sits: at the top
 * level, under a plain bullet or under an open task. One with an open
 * checkbox below it stays, as `closedSubtrees` describes; moved subtasks
 * land at the top level of "klaar".
 */
export async function moveFinishedTasksToKlaar(app: App): Promise<void> {
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    if (!view) {
        new Notice('No active note');
        return;
    }

    const target = findKlaarNote(app);
    if (!target) {
        new Notice('Note "klaar" not found');
        return;
    }

    const sourceFile = view.file;
    if (!sourceFile) {
        new Notice('No active note');
        return;
    }
    if (target === sourceFile) {
        new Notice('Cannot move tasks from "klaar" into itself');
        return;
    }

    const editor = view.editor;
    // The lines below are removed from the editor, so they must come from a
    // cache of what the editor shows, not of an older save.
    const text = editor.getValue();
    const cache = await freshCache(app, sourceFile, text);
    if (!cache || editor.getValue() !== text) {
        new Notice('Note changed while moving; try again');
        return;
    }

    const lines = text.split('\n');
    const taken = closedSubtrees(cache.listItems ?? [], lines);
    if (taken.roots.size === 0) {
        new Notice('No finished tasks to move');
        return;
    }
    const indexes = [...taken.lines].sort((a, b) => a - b);
    const moved = outdent(
        indexes.map((i) => lines[i]!),
        new Set(indexes.flatMap((line, i) => (taken.roots.has(line) ? [i] : []))),
    ).join('\n');

    // Append to "klaar" first; only remove from the source if that succeeds.
    // Tasks go under a `## [[<daily note>]]` heading for today, which is added
    // when the note doesn't already end with one.
    const move = new Move(app, sourceFile);
    const heading = `## ${todayLink(app)}`;
    await move.append(target, (content) => underHeading(content, heading, moved));

    // Edits while writing would shift the lines; they are in "klaar" already.
    if (editor.getValue() !== text) {
        new Notice(`Note changed while moving; copied to ${target.basename} but left here too`);
        return;
    }
    // One edit, so a single undo puts every task back and takes them (and a
    // heading added for them) out of "klaar" again.
    move.finish(editor, withoutLines(lines, taken.lines).join('\n'), moved);

    new Notice(`Moved ${taken.roots.size} task(s) to ${target.basename}`);
}

/** Open the "klaar" note in the most recent tab of the main area. */
export async function openKlaar(app: App): Promise<void> {
    const note = findKlaarNote(app);
    if (!note) {
        new Notice(`Note "${KLAAR_NOTE}" not found`);
        return;
    }
    const leaf =
        app.workspace.getMostRecentLeaf(app.workspace.rootSplit) ?? app.workspace.getLeaf(false);
    await leaf.openFile(note);
}
