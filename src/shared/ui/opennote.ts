import type { App, TFile, WorkspaceLeaf } from 'obsidian';

/**
 * Open `file` with the cursor on `line`: in a new tab, or else in the tab
 * used last other than `except`, the view's own (the task or project
 * manager), so the note is never pushed into the view's tab. `lastActive`
 * tells when a tab was last used (see `TabRecency`).
 */
export function openNoteAt(
    app: App,
    file: TFile,
    line: number | undefined,
    options: { newTab: boolean; except: WorkspaceLeaf; lastActive: (leaf: WorkspaceLeaf) => number },
): void {
    let leaf: WorkspaceLeaf | undefined;
    if (!options.newTab) {
        let last = -1;
        app.workspace.iterateRootLeaves((candidate) => {
            const time = options.lastActive(candidate);
            if (candidate !== options.except && time > last) {
                leaf = candidate;
                last = time;
            }
        });
    }
    leaf ??= app.workspace.getLeaf('tab');
    const eState =
        line === undefined ? undefined : { line, cursor: { from: { line, ch: 0 }, to: { line, ch: 0 } } };
    void leaf.openFile(file, { active: true, eState });
}
