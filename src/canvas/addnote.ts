import type { App, TFile } from 'obsidian';

import { NoteSuggestModal } from '../shared/ui/modals';
import { addFileNode, newNodeId } from './canvasjson';

/** The canvas file in the active view, or null when that isn't a canvas. */
export function activeCanvasFile(app: App): TFile | null {
    const file = app.workspace.getActiveFile();
    return file?.extension === 'canvas' ? file : null;
}

/**
 * Ask for a note and add it to the canvas file. An open canvas picks up the
 * change to its file and shows the note straight away.
 */
export function addNoteToCanvas(app: App, canvas: TFile): void {
    new NoteSuggestModal(app, (note) => {
        void app.vault.process(canvas, (text) => addFileNode(text, note.path, newNodeId()));
    }).open();
}
