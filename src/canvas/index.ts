/**
 * Canvas
 * ======
 *
 * Small helpers for working in a canvas. Everything is in this folder, a
 * section at the end of styles.css and one call in main.ts, so the feature
 * can be removed by deleting those.
 *
 * How to use it
 * -------------
 * Both commands are offered only while a canvas is the active view.
 * - "Toggle frontmatter in canvas" hides or shows the properties (and the
 *   raw frontmatter) of the notes on every canvas. The choice is remembered
 *   for this vault on this device.
 * - "Add note to canvas" asks for a note and adds it to the right of
 *   everything on the canvas. It writes the .canvas file, in the open JSON
 *   Canvas format, and the open canvas shows the note straight away. The
 *   canvas's own undo (Mod+Z) takes it out again.
 *
 * Where the code is
 * -----------------
 * - frontmatter.ts   hiding the frontmatter
 * - addnote.ts       the "Add note to canvas" command
 * - canvasjson.ts    adding a note node to the canvas file's JSON
 */

import type RonaldPlugin from '../main';
import { activeCanvasFile, addNoteToCanvas } from './addnote';
import { CanvasFrontmatter } from './frontmatter';

/** Register the canvas features. */
export function registerCanvas(plugin: RonaldPlugin): void {
    const frontmatter = new CanvasFrontmatter(plugin);

    plugin.addCommand({
        id: 'canvas-toggle-frontmatter',
        name: 'Toggle frontmatter in canvas',
        icon: 'eye-off',
        checkCallback: (checking) => {
            if (!activeCanvasFile(plugin.app)) return false;
            if (!checking) frontmatter.toggle();
            return true;
        },
    });

    plugin.addCommand({
        id: 'canvas-add-note',
        name: 'Add note to canvas',
        icon: 'file-plus',
        checkCallback: (checking) => {
            const canvas = activeCanvasFile(plugin.app);
            if (!canvas) return false;
            if (!checking) addNoteToCanvas(plugin.app, canvas);
            return true;
        },
    });
}
