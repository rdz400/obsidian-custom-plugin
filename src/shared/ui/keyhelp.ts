import { type App, Modal, Platform } from 'obsidian';

/**
 * The keys overlay of a list view (the task manager, the project manager):
 * `?` in the list shows what each key does, and `?` or Escape closes it
 * again. Each view lists its own keys, next to where it binds them.
 */

/** The key that shows the overlay, by the character typed (Shift+/ on most layouts). */
export const HELP_KEY = '?';

/** One line of the overlay: the keys that each do it, and what they do. */
export interface KeyHelpRow {
    /** As typed: "x", "Shift+P", "Mod+Z"; Mod is Cmd on macOS and Ctrl elsewhere. */
    keys: readonly string[];
    does: string;
}

/** A group of lines under a title. */
export interface KeyHelpSection {
    title: string;
    rows: readonly KeyHelpRow[];
}

/** The overlay, over the view; the keys of the view rest while it is open. */
export class KeyHelpModal extends Modal {
    constructor(
        app: App,
        private readonly sections: readonly KeyHelpSection[],
    ) {
        super(app);
    }

    onOpen(): void {
        this.titleEl.setText('Keys');
        this.modalEl.addClass('ronald-key-help');
        this.scope.register(null, HELP_KEY, () => {
            this.close();
            return false;
        });
        const grid = this.contentEl.createDiv({ cls: 'ronald-key-help-sections' });
        for (const section of this.sections) {
            const el = grid.createDiv({ cls: 'ronald-key-help-section' });
            el.createDiv({ cls: 'ronald-key-help-title', text: section.title });
            const list = el.createEl('dl', { cls: 'ronald-key-help-list' });
            for (const row of section.rows) {
                const keys = list.createEl('dt', { cls: 'ronald-key-help-keys' });
                for (const key of row.keys) keys.createEl('kbd', { text: keyLabel(key) });
                list.createEl('dd', { cls: 'ronald-key-help-does', text: row.does });
            }
        }
    }

    onClose(): void {
        this.contentEl.empty();
    }
}

/** A key as this platform calls it: "Mod+Z" is "Cmd+Z" on macOS, "Ctrl+Z" elsewhere. */
function keyLabel(key: string): string {
    return key.replace(/^Mod\+/, Platform.isMacOS ? 'Cmd+' : 'Ctrl+');
}
