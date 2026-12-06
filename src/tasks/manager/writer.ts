import { App, CachedMetadata, MarkdownView, TFile } from 'obsidian';

import { replaceChanged } from '../../shared/editor/lines';
import type { TaskNoteStore } from './store';
import type { NoteChange } from './undo';

/**
 * Reading a note to change it, and writing it back, for every action of the
 * task manager.
 *
 * A write is guarded: it happens only while the note still reads as the text
 * it was computed from. A note open in an editor is changed through that
 * editor, so the change is part of the editor's own history and can't clash
 * with typing there; written to the file instead, it would reach the editor
 * as an edit of its own (see undomove.ts).
 */

/** The editor view `file` is open in, if any. */
export function editorOf(app: App, file: TFile): MarkdownView | undefined {
    for (const leaf of app.workspace.getLeavesOfType('markdown')) {
        const view = leaf.view;
        if (view instanceof MarkdownView && view.file === file) return view;
    }
    return undefined;
}

/** Whether `file` is still in the vault, at the same path. */
export function stillThere(app: App, file: TFile): boolean {
    return app.vault.getFileByPath(file.path) === file;
}

/** The note's text now: its editor's when it is open in one, else the file's. */
export async function readText(app: App, file: TFile): Promise<string> {
    return editorOf(app, file)?.editor.getValue() ?? (await app.vault.read(file));
}

/** A note's text now, with the cache made from exactly that text. */
export interface NoteText {
    file: TFile;
    text: string;
    cache: CachedMetadata;
}

/** The note's text and its cache, for a change that needs line structure; null when it has none in time. */
export async function readNote(app: App, store: TaskNoteStore, file: TFile): Promise<NoteText | null> {
    const text = await readText(app, file);
    const cache = await store.cacheFor(file, text);
    return cache ? { file, text, cache } : null;
}

/**
 * Replace the text of `file` with `next`, but only while it is still
 * `expected`. The change, or undefined when the note changed meanwhile.
 */
export async function writeNote(
    app: App,
    file: TFile,
    expected: string,
    next: string,
): Promise<NoteChange | undefined> {
    const view = editorOf(app, file);
    if (view) {
        if (view.editor.getValue() !== expected) return undefined;
        replaceChanged(view.editor, next);
        // Saved now rather than when the editor gets to it, so the view
        // shows the change without waiting.
        void view.save();
        return { file, before: expected, after: next };
    }
    if (!stillThere(app, file)) return undefined;
    let written = false;
    await app.vault.process(file, (data) => {
        if (data !== expected) return data;
        written = true;
        return next;
    });
    return written ? { file, before: expected, after: next } : undefined;
}
