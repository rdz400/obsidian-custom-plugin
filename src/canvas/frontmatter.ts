import type RonaldPlugin from '../main';

/** On <body> while the frontmatter in canvases is hidden; see styles.css. */
const HIDDEN_CLASS = 'ronald-canvas-hide-frontmatter';
/** Where the choice is kept: this vault, this device. */
const STORAGE_KEY = 'ronald-canvas-hide-frontmatter';

/**
 * Hides the frontmatter of the notes in every canvas with a class on <body>,
 * so it holds for nodes added later too. Restored on load, removed on unload.
 *
 * The class goes on the main window's <body>, so a canvas in a popout window
 * keeps its frontmatter. `activeDocument` would put it on whichever window
 * happened to be active, and unloading would leave it behind there.
 */
export class CanvasFrontmatter {
    private hidden: boolean;

    constructor(private readonly plugin: RonaldPlugin) {
        this.hidden = plugin.app.loadLocalStorage(STORAGE_KEY) === true;
        this.apply(this.hidden);
        plugin.register(() => this.apply(false));
    }

    toggle(): void {
        this.hidden = !this.hidden;
        this.apply(this.hidden);
        this.plugin.app.saveLocalStorage(STORAGE_KEY, this.hidden);
    }

    private apply(hidden: boolean): void {
        // eslint-disable-next-line obsidianmd/prefer-active-doc -- main window on purpose, see above
        document.body.toggleClass(HIDDEN_CLASS, hidden);
    }
}
