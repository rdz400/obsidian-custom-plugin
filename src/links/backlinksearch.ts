import { App, Loc, Notice, Reference, SuggestModal, TFile, setIcon } from 'obsidian';

import { FilterBar, FilterChip } from '../shared/ui/filterbar';
import {
    NoteTypeSetting,
    configuredTypes,
    matchesNoteType,
    noteTypeFilterValue,
    noteTypeFilters,
    renderTypePill,
} from '../shared/ui/notetype';
import { openFileFromSearch, registerNewTabEnter } from '../shared/ui/openfile';
import { templateMatcher } from '../shared/vault';

/** A note linking to the target note, plus what is shown for it. */
export interface BacklinkItem {
    file: TFile;
    /** How many links in this note point at the target. */
    count: number;
    /** Frontmatter `type` of the linking note, shown as a pill; '' when absent. */
    type: string;
    /**
     * Line of the first link to the target in the body, so choosing the note
     * can jump to it. Absent when every link is in the frontmatter, which
     * carries no position — those notes are simply opened at the top.
     */
    line?: number;
}

/**
 * True when `link` resolves to `target` when written in `sourcePath`.
 *
 * The stored link text is whatever the author typed — a bare name, a relative
 * path, one with an extension, one with a "#heading" or "|display" tail — so it
 * is put back through the same resolver Obsidian uses and the resulting file is
 * compared. That keeps two same-named notes in different folders apart, which
 * matching on text alone would not.
 */
export function linkResolvesTo(
    app: App,
    link: Reference,
    sourcePath: string,
    target: TFile,
): boolean {
    const path = link.link.split('#')[0]?.split('|')[0]?.trim() ?? '';
    if (path === '') return false;
    return app.metadataCache.getFirstLinkpathDest(path, sourcePath) === target;
}

/**
 * Every note that links to `target`, most links first.
 *
 * The per-file cache is read rather than `resolvedLinks`, because the latter
 * holds only counts: to jump to a link we need where it sits, which `links`
 * carries as a `Pos` per reference. Embeds count as links, matching what
 * `resolvedLinks` counts and what Obsidian's own backlinks pane shows.
 *
 * Frontmatter links are counted too but have no position, so a note that links
 * only from its frontmatter gets no jump target and opens at the top — which is
 * the sensible destination there anyway.
 */
export function collectBacklinks(app: App, target: TFile): BacklinkItem[] {
    const items: BacklinkItem[] = [];
    // A template's links are a pattern for new notes, not a mention.
    const isTemplate = templateMatcher(app);

    for (const file of app.vault.getMarkdownFiles()) {
        if (file.path === target.path || isTemplate(file)) continue;

        const cache = app.metadataCache.getFileCache(file);
        if (!cache) continue;

        const body = [...(cache.links ?? []), ...(cache.embeds ?? [])].filter((link) =>
            linkResolvesTo(app, link, file.path, target),
        );
        const frontmatter = (cache.frontmatterLinks ?? []).filter((link) =>
            linkResolvesTo(app, link, file.path, target),
        );

        const count = body.length + frontmatter.length;
        if (count === 0) continue;

        // The earliest body link, so Enter lands on the first mention rather
        // than whichever reference the cache happens to list first.
        const first = body.reduce<Loc | undefined>(
            (best, link) =>
                best === undefined || link.position.start.offset < best.offset
                    ? link.position.start
                    : best,
            undefined,
        );

        const type: unknown = cache.frontmatter?.type;
        items.push({
            file,
            count,
            type: typeof type === 'string' ? type : '',
            line: first?.line,
        });
    }

    return items.sort(
        (a, b) => b.count - a.count || a.file.basename.localeCompare(b.file.basename),
    );
}

/**
 * Open the note at the line its first link to the target sits on, the same way
 * the task search jumps to a task's line.
 *
 * A note whose only links are in the frontmatter has no line to go to and is
 * opened at the top. Selecting the link text itself is deliberately not
 * attempted: `eState` moves the cursor but does not hold a selection through
 * the modal closing, and the line is enough to find the mention by eye.
 */
function openBacklink(
    app: App,
    item: BacklinkItem,
    event?: MouseEvent | KeyboardEvent,
): void {
    const line = item.line;
    if (line === undefined) {
        openFileFromSearch(app, item.file, event);
        return;
    }

    openFileFromSearch(app, item.file, event, {
        eState: { line, cursor: { from: { line, ch: 0 } } },
    });
}

/**
 * Search the notes linking to one note by name, showing each note's type and
 * how many links it carries. Choosing one opens it at the line of its first
 * link to the target; Mod+Enter does the same in a new tab.
 */
export class BacklinkSearchModal extends SuggestModal<BacklinkItem> {
    private items: BacklinkItem[];
    /** The first and last match, which open and close the card. */
    private firstRow?: BacklinkItem;
    private lastRow?: BacklinkItem;
    private readonly noteTypes: readonly NoteTypeSetting[];
    /** The type values with a chip of their own; the rest answer to "overige". */
    private readonly configured: ReadonlySet<string>;
    private readonly typeChips: FilterChip[];
    private readonly typeFilters: FilterBar;

    constructor(
        app: App,
        target: TFile,
        items: BacklinkItem[],
        noteTypes: readonly NoteTypeSetting[],
    ) {
        super(app);
        this.items = items;
        this.noteTypes = noteTypes;
        this.configured = configuredTypes(noteTypes);
        this.typeChips = noteTypeFilters(noteTypes);
        this.setPlaceholder(`Search notes linking to ${target.basename}…`);
        this.modalEl.addClass('ronald-note-backlinks');
        registerNewTabEnter(this);

        this.typeFilters = new FilterBar({
            chips: this.typeChips,
            onChange: () => this.rerunSearch(),
        });
        this.mountFilters();

        // `getSuggestions` keeps the counts current from the first keystroke
        // on, but the bar is on screen before that, so seed it here.
        this.typeFilters.setCounts(this.typeCounts(''));
    }

    /**
     * Place the type chips and give them their keyboard shortcuts.
     *
     * The bar sits between the search field and the results, so it stays
     * visible while typing rather than scrolling away with the matches.
     *
     * Shortcuts are listened for on the modal rather than the input so they
     * work wherever focus sits, in the capture phase so Obsidian's own Mod+digit
     * bindings never see a press meant for a chip.
     */
    private mountFilters(): void {
        this.inputEl.parentElement?.insertAdjacentElement('afterend', this.typeFilters.el);

        this.modalEl.addEventListener(
            'keydown',
            (event) => {
                if (!this.typeFilters.handleKeyDown(event)) return;
                event.preventDefault();
                event.stopPropagation();
            },
            { capture: true },
        );
    }

    /**
     * Re-run the current query so the results reflect a changed type filter.
     *
     * `onInput` is what Obsidian's own input listener calls; it replaces the
     * result list in place. Dispatching an `input` event instead appends a
     * second set of results on top of the old ones, so it is not an option.
     */
    private rerunSearch(): void {
        (this as unknown as { onInput(): void }).onInput();
    }

    /** True when the query appears in the note's path. */
    private matchesQuery(item: BacklinkItem, q: string): boolean {
        // The folder is matched too, so a query can narrow to one part of the
        // vault when several notes share a name-ish prefix.
        return item.file.path.toLowerCase().includes(q);
    }

    getSuggestions(query: string): BacklinkItem[] {
        const q = query.toLowerCase();
        const matches = this.items.filter(
            (item) =>
                matchesNoteType(
                    item.type,
                    this.typeFilters.activeValues,
                    this.configured,
                ) && this.matchesQuery(item, q),
        );

        this.typeFilters.setCounts(this.typeCounts(q));
        this.firstRow = matches[0];
        this.lastRow = matches[matches.length - 1];
        return matches;
    }

    /**
     * How many notes each type chip stands for, given the query.
     *
     * The chips are OR'd together (see `matchesNoteType`), so turning one on
     * only ever adds its own matches regardless of which others are active —
     * the count for a chip is how many notes answer to it and match the query.
     */
    private typeCounts(q: string): Map<string, number> {
        const counts = new Map<string, number>();

        for (const { value } of this.typeChips) {
            counts.set(
                value,
                this.items.filter(
                    (item) =>
                        noteTypeFilterValue(item.type, this.configured) === value &&
                        this.matchesQuery(item, q),
                ).length,
            );
        }

        return counts;
    }

    /**
     * One row of the card, as a row of a table: icon, name, folder, link count
     * and type, the same columns as "Search links in this note". Every cell
     * but the type is created even when empty, so the cells after it stay in
     * their columns.
     */
    renderSuggestion(item: BacklinkItem, el: HTMLElement): void {
        el.addClass('ronald-note-backlink');
        if (item === this.firstRow) el.addClass('is-first-of-note');
        if (item === this.lastRow) el.addClass('is-last-of-note');

        setIcon(el.createSpan({ cls: 'ronald-note-backlink-icon' }), 'file-text');
        el.createSpan({ cls: 'ronald-note-backlink-name', text: item.file.basename });

        // Two notes can share a name; the folder tells them apart. A note in
        // the vault root leaves the cell empty.
        const folder = item.file.parent?.path ?? '';
        el.createSpan({
            cls: 'ronald-note-backlink-path',
            text: folder === '/' ? '' : folder,
        });

        // A single link is left blank: linking once is the ordinary case and
        // needs no number, so the count is reserved for the notes that stand
        // out by linking repeatedly.
        const links = el.createSpan({ cls: 'ronald-note-backlink-count' });
        if (item.count > 1) {
            links.setAttr('aria-label', `${item.count} links to this note`);
            setIcon(links.createSpan(), 'link');
            links.createSpan({ text: String(item.count) });
        }

        // The last column, so a note without a type can leave it out.
        renderTypePill(el, item.type, this.noteTypes);
    }

    onChooseSuggestion(item: BacklinkItem, event: MouseEvent | KeyboardEvent): void {
        openBacklink(this.app, item, event);
    }
}

/**
 * Search the notes linking to the active note in a modal. Choosing one opens it
 * — in the active tab, or in a new one with Mod+Enter — at the first link to
 * the note, or at the top when that link is in the frontmatter.
 *
 * `noteTypes` comes from the settings and decides which types get a chip of
 * their own; everything else answers to the "overige" chip.
 */
export function searchBacklinks(app: App, noteTypes: readonly NoteTypeSetting[]): void {
    const target = app.workspace.getActiveFile();
    if (!target) {
        new Notice('No note is open');
        return;
    }

    const items = collectBacklinks(app, target);
    if (items.length === 0) {
        new Notice(`No notes link to "${target.basename}"`);
        return;
    }

    new BacklinkSearchModal(app, target, items, noteTypes).open();
}
