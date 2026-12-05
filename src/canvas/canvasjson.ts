/**
 * Adding a note to a .canvas file, in the open JSON Canvas format
 * (https://jsoncanvas.org). Only the fields used here are typed; everything
 * else in the file is kept as it is.
 */

interface CanvasNode {
    x: number;
    y: number;
    width: number;
    height: number;
}

interface CanvasData {
    nodes?: CanvasNode[];
}

/** The size Obsidian gives a note it adds to a canvas. */
const WIDTH = 400;
const HEIGHT = 400;
/** Space between the new note and the nodes left of it (JSON Canvas suggests 50-100). */
const GAP = 60;

/**
 * The canvas text with a node for the note at `path` added to the right of
 * everything on it, level with the topmost node. On an empty canvas it goes
 * at the origin.
 */
export function addFileNode(text: string, path: string, id: string): string {
    const data = (text.trim() ? JSON.parse(text) : {}) as CanvasData;
    const nodes = data.nodes ?? [];
    const x = nodes.length ? Math.max(...nodes.map((n) => n.x + n.width)) + GAP : 0;
    const y = nodes.length ? Math.min(...nodes.map((n) => n.y)) : 0;
    data.nodes = [...nodes, { id, type: 'file', file: path, x, y, width: WIDTH, height: HEIGHT } as CanvasNode];
    return JSON.stringify(data, null, '\t');
}

/** A random 16-digit hex id, as Obsidian makes them. */
export function newNodeId(): string {
    return Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}
