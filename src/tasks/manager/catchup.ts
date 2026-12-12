import { type App, type Component, MarkdownView, type WorkspaceLeaf } from 'obsidian';

import { isTaskNote } from '../../shared/tasknotes';

/**
 * Catch up on typing not saved yet: when the view's `leaf` comes to the
 * front, or its `list` gets the focus, every editor of a task note whose
 * text isn't on disk yet is saved, so the list shows what the notes hold
 * (§4.5).
 */
export function wireCatchUp(
    owner: Component,
    app: App,
    leaf: WorkspaceLeaf,
    list: HTMLElement,
    taskFolder: () => string,
): void {
    let catchingUp = false;
    const catchUp = async () => {
        if (catchingUp) return;
        catchingUp = true;
        try {
            const folder = taskFolder();
            for (const other of app.workspace.getLeavesOfType('markdown')) {
                const view = other.view;
                if (!(view instanceof MarkdownView) || !view.file || !isTaskNote(app, view.file, folder)) continue;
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
