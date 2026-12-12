import type { App, CachedMetadata, TFile } from 'obsidian';

import { listLines } from '../../shared/taskline';
import { isTaskNote, readTaskNoteLines } from '../../shared/tasknotes';
import { addCounts, openTaskLinks } from '../taskcounts';

/**
 * The open-task counts of the projects, kept per task note, so a change to
 * one task note recounts only that note. The task folder is the task
 * settings' (`taskFolder`), read each time.
 */
export class TaskCountStore {
    /** For each task note, by path: open tasks per linked note path. */
    private readonly perNote = new Map<string, Map<string, number>>();

    constructor(
        private readonly app: App,
        private readonly taskFolder: () => string,
    ) {}

    /** Count every task note again. */
    async load(): Promise<void> {
        this.perNote.clear();
        for (const { file, lines } of await readTaskNoteLines(this.app, this.taskFolder())) {
            this.perNote.set(file.path, openTaskLinks(lines, this.resolver(file)));
        }
    }

    /**
     * `file` changed, now holding `data` as parsed into `cache`: recount it
     * when it is a task note, drop it when it no longer is one. True when the
     * counts may have changed.
     */
    update(file: TFile, data: string, cache: CachedMetadata): boolean {
        if (!isTaskNote(this.app, file, this.taskFolder())) return this.perNote.delete(file.path);
        const lines = listLines(cache.listItems ?? [], data.split('\n'));
        this.perNote.set(file.path, openTaskLinks(lines, this.resolver(file)));
        return true;
    }

    /** A note at `path` is gone; true when it was a task note. */
    remove(path: string): boolean {
        return this.perNote.delete(path);
    }

    /** Open tasks per project path, over every task note. */
    totals(): Map<string, number> {
        const totals = new Map<string, number>();
        for (const counts of this.perNote.values()) addCounts(totals, counts);
        return totals;
    }

    private resolver(file: TFile): (link: string) => string | undefined {
        return (link) => this.app.metadataCache.getFirstLinkpathDest(link, file.path)?.path;
    }
}
