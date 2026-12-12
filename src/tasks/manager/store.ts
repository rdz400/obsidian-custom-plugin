import { App, CachedMetadata, Component, TAbstractFile, TFile } from 'obsidian';

import { collectTaskNotes, isTaskNote } from '../../shared/tasknotes';
import { gtdNoteOf } from '../gtdlist';
import type { TaskSettings } from '../settings';
import type { TaskItem } from '../taskitems';
import { inCardOrder, type NoteSnapshot, snapshotOf, type TaskKey } from './cards';

/** How long to wait for Obsidian to parse a note's new text. */
const PARSE_TIMEOUT_MS = 3000;

/** Someone waiting for the cache of `text`. */
interface Waiter {
    path: string;
    text: string;
    resolve: (cache: CachedMetadata | null) => void;
}

/**
 * The task notes as the task manager last read them: one snapshot per note,
 * kept up to date note by note from the metadata cache's `changed` event,
 * which passes the text and the cache of one parse together. A rename reloads
 * everything, since `changed` doesn't fire for one.
 *
 * The snapshots are for display. A write reads the note again (writer.ts),
 * and gets the cache that matches that text from `cacheFor`.
 */
export class TaskNoteStore {
    private readonly notes = new Map<string, NoteSnapshot>();
    /** The text and cache of the latest parse of each task note seen. */
    private readonly parsed = new Map<string, { data: string; cache: CachedMetadata }>();
    private readonly waiters = new Set<Waiter>();
    private byKey: Map<TaskKey, TaskItem> | undefined;

    constructor(
        private readonly app: App,
        private readonly settings: () => TaskSettings,
        /**
         * Called after a change; `reload` asks for a full load first, `path`
         * is the note that was read again or dropped.
         */
        private readonly onChange: (reload: boolean, path?: string) => void,
    ) {}

    /** Listen for changes for as long as `owner`, the view, is loaded. */
    register(owner: Component): void {
        const { metadataCache, vault } = this.app;
        owner.registerEvent(
            metadataCache.on('changed', (file, data, cache) => this.changed(file, data, cache)),
        );
        owner.registerEvent(
            vault.on('delete', (file: TAbstractFile) => {
                if (!this.notes.delete(file.path)) return;
                this.parsed.delete(file.path);
                this.byKey = undefined;
                this.onChange(false, file.path);
            }),
        );
        owner.registerEvent(vault.on('rename', () => this.onChange(true)));
    }

    /**
     * Read every task note. A note whose cache isn't ready yet is left out;
     * its `changed` event brings it in.
     */
    async load(): Promise<void> {
        const settings = this.settings();
        const notes = new Map<string, NoteSnapshot>();
        for (const file of collectTaskNotes(this.app, settings.taskFolder)) {
            const cache = this.app.metadataCache.getFileCache(file);
            if (!cache) continue;
            const text = cache.listItems?.length ? await this.app.vault.cachedRead(file) : '';
            notes.set(file.path, snapshotOf(file, gtdNoteOf(file, settings)?.id, text, cache));
        }
        this.notes.clear();
        for (const [path, note] of notes) this.notes.set(path, note);
        this.byKey = undefined;
    }

    private changed(file: TFile, data: string, cache: CachedMetadata): void {
        if (!isTaskNote(this.app, file, this.settings().taskFolder)) {
            if (this.notes.delete(file.path)) {
                this.byKey = undefined;
                this.onChange(false, file.path);
            }
            return;
        }
        this.parsed.set(file.path, { data, cache });
        for (const waiter of this.waiters) {
            if (waiter.path === file.path && waiter.text === data) waiter.resolve(cache);
        }
        this.notes.set(file.path, snapshotOf(file, gtdNoteOf(file, this.settings())?.id, data, cache));
        this.byKey = undefined;
        this.onChange(false, file.path);
    }

    /** The task notes in card order, their GTD roles as settings give them now. */
    snapshots(): NoteSnapshot[] {
        const settings = this.settings();
        for (const note of this.notes.values()) {
            const gtd = gtdNoteOf(note.file, settings)?.id;
            if (gtd === note.gtd) continue;
            note.gtd = gtd;
            for (const task of note.tasks) task.gtd = gtd;
        }
        return inCardOrder([...this.notes.values()]);
    }

    /** The task with `key`, while it is in its note. */
    task(key: TaskKey): TaskItem | undefined {
        if (!this.byKey) {
            this.byKey = new Map();
            for (const note of this.notes.values()) {
                note.keys.forEach((k, i) => this.byKey!.set(k, note.tasks[i]!));
            }
        }
        return this.byKey.get(key);
    }

    /**
     * The cache Obsidian made from exactly `text`, the note's text now, so its
     * line numbers point at the right lines.
     *
     * The latest parse seen is used when it is of `text`. Otherwise a parse is
     * on its way: the one of the editor's text, saved here first when the
     * editor is ahead of the disk, or of what was just written. When none
     * comes in time and the disk holds `text`, the cache Obsidian has is
     * taken; null when the note is gone.
     */
    async cacheFor(file: TFile, text: string): Promise<CachedMetadata | null> {
        const last = this.parsed.get(file.path);
        if (last?.data === text) return last.cache;

        let resolve: (cache: CachedMetadata | null) => void = () => {};
        const parse = new Promise<CachedMetadata | null>((r) => (resolve = r));
        const waiter: Waiter = { path: file.path, text, resolve };
        // Listening before writing, so a fast parse can't slip past.
        this.waiters.add(waiter);
        const timer = window.setTimeout(() => resolve(null), PARSE_TIMEOUT_MS);
        try {
            if (this.app.vault.getFileByPath(file.path) !== file) return null;
            const disk = await this.app.vault.read(file);
            if (disk !== text) await this.app.vault.modify(file, text);
            else if (!last) return this.app.metadataCache.getFileCache(file);
            const cache = await parse;
            if (cache) return cache;
            const now = await this.app.vault.read(file);
            return now === text ? this.app.metadataCache.getFileCache(file) : null;
        } finally {
            window.clearTimeout(timer);
            this.waiters.delete(waiter);
        }
    }
}
