import { App, Component, SuggestModal, type TFile } from 'obsidian';

import { openFileFromSearch, registerNewTabEnter, wantsNewTab } from '../shared/ui/openfile';
import { renderBullet } from '../shared/ui/renderedbullet';

/** How many hierarchies the list shows; typing or a chip narrows it to the rest. */
const MAX_RESULTS = 100;

/** A hierarchy of tasks in a note, as the modals below show it. */
export interface ShownHierarchy {
    file: TFile;
    /** Where its highest task is: Enter opens the note there. */
    line: number;
}

/**
 * Opens `file` at `line`, in a new tab when `newTab`: how a view that opens
 * the modal keeps the note out of its own tab.
 */
export type OpenAt = (file: TFile, line: number, newTab: boolean) => void;

/**
 * A modal of task hierarchies rendered as they read in their notes, in a
 * card per note (docs/searchcards.md): the milestones in the project notes,
 * and a project's open tasks in the task notes. The items come in the order
 * they are shown, a note's together.
 *
 * Enter or a click opens the note at the hierarchy, Mod+Enter in a new tab; a
 * click on a link in a task follows that link instead. Opened from the
 * project manager, `openAt` opens the note in the tab used last other than the
 * manager's; otherwise it opens where the searches open a note.
 */
export abstract class HierarchyModal<T extends ShownHierarchy> extends SuggestModal<T> {
    /** Owns what the markdown renderer sets up; unloaded with the modal. */
    private readonly component = new Component();
    /** Each item's rendered markdown, by note, line and markdown. */
    private readonly rendered = new Map<string, HTMLElement>();
    /** The items in the current list that open their note's card. */
    private openers: ReadonlySet<T> = new Set();
    /** The items in the current list that close their note's card. */
    private closers: ReadonlySet<T> = new Set();

    constructor(
        app: App,
        private readonly openAt?: OpenAt,
    ) {
        super(app);
        this.limit = MAX_RESULTS;
        this.modalEl.addClass('ronald-project-task-search');
        registerNewTabEnter(this);
    }

    /** The items that match `query` and the chips, in their order. */
    protected abstract matching(query: string): T[];

    /** The markdown shown for `item`. */
    protected abstract markdownOf(item: T): string;

    /** The title above a note's card, or none. */
    protected heading(_item: T): HTMLElement | undefined {
        return undefined;
    }

    onOpen(): void {
        this.component.load();
        void super.onOpen();
    }

    onClose(): void {
        super.onClose();
        this.component.unload();
    }

    getSuggestions(query: string): T[] {
        const results = this.matching(query).slice(0, MAX_RESULTS);
        this.openers = new Set(results.filter((item, index) => results[index - 1]?.file !== item.file));
        this.closers = new Set(results.filter((item, index) => results[index + 1]?.file !== item.file));
        return results;
    }

    renderSuggestion(item: T, el: HTMLElement): void {
        // A note's hierarchies form one card, as the notes do in the bullets search.
        el.addClass('ronald-project-task');
        if (this.openers.has(item)) {
            // In front of the row rather than in it, so it isn't part of what gets selected.
            const heading = this.heading(item);
            if (heading) el.insertAdjacentElement('beforebegin', heading);
            el.addClass('is-first-of-note');
        }
        if (this.closers.has(item)) el.addClass('is-last-of-note');
        el.appendChild(this.renderedMarkdown(item));
    }

    /**
     * The item's markdown, rendered the first time it is shown. Rendering is
     * the slow part, so the result is kept and moved into the row whenever the
     * list is drawn again.
     */
    private renderedMarkdown(item: T): HTMLElement {
        const markdown = this.markdownOf(item);
        const key = `${item.file.path}:${item.line}:${markdown}`;
        const existing = this.rendered.get(key);
        if (existing) return existing;

        // A click on a link in the task follows it; on a tag, it chooses the task.
        const { el } = renderBullet(
            this,
            markdown,
            item.file.path,
            this.component,
            'ronald-project-task-content',
            (event) => this.selectSuggestion(item, event),
        );
        this.rendered.set(key, el);
        return el;
    }

    onChooseSuggestion(item: T, event: MouseEvent | KeyboardEvent): void {
        const { line } = item;
        if (this.openAt) {
            this.openAt(item.file, line, wantsNewTab(event));
            return;
        }
        openFileFromSearch(this.app, item.file, event, {
            eState: { line, cursor: { from: { line, ch: 0 } } },
        });
    }
}
