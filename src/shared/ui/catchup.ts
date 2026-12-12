import { type App, type Component, MarkdownView, type TFile, type WorkspaceLeaf } from 'obsidian';

/**
 * Catch up on typing not saved yet: when a list view's `leaf` comes to the
 * front, or its `list` gets the focus, every editor of a note it shows
 * (`shows`) whose text isn't on disk yet is saved, so the list shows what the
 * notes hold (task manager spec §4.5).
 */
export function wireCatchUp(
    owner: Component,
    app: App,
    leaf: WorkspaceLeaf,
    list: HTMLElement,
    shows: (file: TFile) => boolean,
): void {
    let catchingUp = false;
    const catchUp = async () => {
        if (catchingUp) return;
        catchingUp = true;
        try {
            for (const other of app.workspace.getLeavesOfType('markdown')) {
                const view = other.view;
                if (!(view instanceof MarkdownView) || !view.file || !shows(view.file)) continue;
                if (view.editor.getValue() !== (await app.vault.cachedRead(view.file))) await view.save();
            }
        } finally {
            catchingUp = false;
        }
    };
    owner.registerEvent(
        app.workspace.on('active-leaf-change', (active) => {
            if (active === leaf) void catchUp();
        }),
    );
    owner.registerDomEvent(list, 'focus', () => void catchUp());
}
