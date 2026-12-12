import { type App, MarkdownView, Notice, TFile } from 'obsidian';

import { formatDate } from '../../shared/date';
import { PROJECT_TYPE } from '../projectnote';
import { type ProjectStatus, statusChange } from '../statuses';
import { applyStatus, revertStatus, type StatusEdit } from './statusedit';

/**
 * Writing a status to project notes, and undoing it. Each write goes through
 * `processFrontMatter` on the note as it is now; an editor of the note with
 * typing not saved yet is saved first, so nothing typed is lost or
 * overwritten.
 */

/** One project's part of a status change. */
interface ProjectEdit {
    file: TFile;
    edit: StatusEdit;
}

/** The status changes the view made, the last one on top. */
export class StatusUndo {
    private readonly stack: ProjectEdit[][] = [];

    get size(): number {
        return this.stack.length;
    }

    push(edits: ProjectEdit[]): void {
        if (edits.length > 0) this.stack.push(edits);
    }

    pop(): ProjectEdit[] | undefined {
        return this.stack.pop();
    }

    clear(): void {
        this.stack.length = 0;
    }
}

/** Save every editor of `file` whose text isn't on disk yet. */
async function saveOpenEditors(app: App, file: TFile): Promise<void> {
    for (const leaf of app.workspace.getLeavesOfType('markdown')) {
        const view = leaf.view;
        if (!(view instanceof MarkdownView) || view.file?.path !== file.path) continue;
        if (view.editor.getValue() !== (await app.vault.cachedRead(file))) await view.save();
    }
}

/**
 * Give `files` the status `to`, by the domain rule for `eind`. A note that
 * already holds it, or is no longer a project, isn't written. Returns what
 * was written, for undo, and says so in a notice.
 */
export async function setStatus(app: App, files: readonly TFile[], to: ProjectStatus): Promise<ProjectEdit[]> {
    const today = formatDate(new Date(), 'YYYY-MM-DD');
    const edits: ProjectEdit[] = [];
    for (const file of files) {
        // `processFrontMatter` writes the frontmatter out again even when
        // nothing changed, so a note the metadata cache says needs nothing,
        // or isn't a project, is left alone. The cache is what the view
        // shows, so this skips only what the list already shows as done.
        const cached = app.metadataCache.getFileCache(file)?.frontmatter;
        if (cached?.type !== PROJECT_TYPE) continue;
        if (!statusChange({ status: cached.status, eind: cached.eind }, to, today)) continue;
        await saveOpenEditors(app, file);
        let edit: StatusEdit | undefined;
        try {
            await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
                if (fm.type !== PROJECT_TYPE) return;
                edit = applyStatus(fm, to, today);
            });
        } catch (error) {
            console.error(error);
            new Notice(`Could not write ${file.basename}`);
            continue;
        }
        if (edit) edits.push({ file, edit });
    }
    if (edits.length === 1) new Notice(`${edits[0]!.file.basename} to ${to.value}`);
    else if (edits.length > 1) new Notice(`${edits.length} projects to ${to.value}`);
    return edits;
}

/** Undo `edits`: each note that still holds what was written gets its old status and `eind` back. */
export async function undoStatus(app: App, edits: readonly ProjectEdit[]): Promise<void> {
    const skipped: string[] = [];
    for (const { file, edit } of edits) {
        const current = app.vault.getFileByPath(file.path);
        if (!(current instanceof TFile)) {
            skipped.push(file.basename);
            continue;
        }
        await saveOpenEditors(app, current);
        let reverted = false;
        await app.fileManager.processFrontMatter(current, (fm: Record<string, unknown>) => {
            reverted = revertStatus(fm, edit);
        });
        if (!reverted) skipped.push(file.basename);
    }
    if (skipped.length > 0) new Notice(`Not undone, changed since: ${skipped.join(', ')}`);
    else new Notice(edits.length === 1 ? `Undone: ${edits[0]!.file.basename}` : `Undone: ${edits.length} projects`);
}
