import { App, Notice, SuggestModal, TFile, setIcon } from 'obsidian';

import { FilterBar, FilterChip } from '../shared/ui/filterbar';
import {
    NoteTypeSetting,
    configuredTypes,
    noteTypeFilterValue,
    noteTypeFilters,
    renderTypePill,
} from '../shared/ui/notetype';
import {
    openFileFromSearch,
    registerAltEnter,
    registerNewTabEnter,
    wantsAltAction,
} from '../shared/ui/openfile';
import { headingSections, type LinkSection } from './linksections';
import { OutgoingLinkItem, collectOutgoingLinks, inSameSection } from './outgoinglinks';

/** Lucide icon per kind of destination. */
const KIND_ICONS: Record<OutgoingLinkItem['kind'], string> = {
    note: 'file-text',
    external: 'globe',
    unresolved: 'file-question',
};

/**
 * The chip value standing for "points at a website", which no note type can
 * collide with: a frontmatter `type` is a bare word, never a URL scheme.
 */
const EXTERNAL_FILTER = 'extern:';

/**
 * The second filter row: the one chip that narrows to the links leaving the
 * vault.
 *
 * Its own bar rather than a sixth chip in the first, because it does not
 * compete with the type chips the way they compete with each other — a
 * destination is a project *or* a book, but "external" cuts across the whole
 * list. Kept on Alt so both rows number their chips from 1.
 */
const EXTERNAL_FILTERS: FilterChip[] = [
    { value: EXTERNAL_FILTER, type: 'external', label: 'extern' },
];

/**
 * The type chip a row answers to.
 *
 * Everything that is not a note with a configured type falls to "overige": a
 * note whose type is blank or unlisted, a link to a note that does not exist
 * yet, and a link that leaves the vault. So every row is reachable by some
 * chip, which is what makes the bar safe to reach for — turning one on can
 * never hide a row that no chip could bring back.
 */
function filterValue(item: OutgoingLinkItem, configured: ReadonlySet<string>): string {
    if (item.kind !== 'note') return noteTypeFilterValue('', configured);
    return noteTypeFilterValue(item.type, configured);
}

/** Open an external link in the browser, or a note the usual way. */
function openDestination(
    app: App,
    item: OutgoingLinkItem,
    event?: MouseEvent | KeyboardEvent,
): void {
    if (item.kind === 'external' && item.url) {
        // Mod+Enter means nothing here: the browser decides where a URL lands.
        window.open(item.url, '_blank');
        return;
    }

    if (item.file) {
        openFileFromSearch(app, item.file, event);
        return;
    }

    // An unresolved link has no file to open; following it would create a note,
    // which a search modal should not do behind the user's back.
    new Notice(`"${item.name}" does not exist yet`);
}

/**
 * Jump to the first place in the row's section where this destination is linked.
 *
 * A destination linked from the frontmatter has no line to go to, so the note
 * is simply revealed at the top.
 */
function openMention(
    app: App,
    source: TFile,
    item: OutgoingLinkItem,
    event: MouseEvent | KeyboardEvent,
): void {
    const line = item.line;
    if (line === undefined) {
        openFileFromSearch(app, source, event);
        return;
    }

    openFileFromSearch(app, source, event, {
        eState: { line, cursor: { from: { line, ch: 0 } } },
    });
}

/**
 * Search the destinations one note links to, grouped by the H2 heading they
 * are linked under, each listed once per heading with how many links point at
 * it. Enter follows the link, Mod+Enter follows it in a new tab, and Alt+Enter
 * jumps to the first place under that heading where it is written.
 *
 * Each heading's rows form one card under a title line with the heading, as
 * the notes do in the bullets search. The rows are a table: icon, name, folder
 * or address, link count and type line up in columns across all cards.
 */
export class OutgoingLinkSearchModal extends SuggestModal<OutgoingLinkItem> {
    private items: OutgoingLinkItem[];
    /** Whether the note has H2 headings, which says what to call the links above them. */
    private readonly hasHeadings: boolean;
    /** The rows in the current list that get their section's title above them. */
    private sectionOpeners: ReadonlySet<OutgoingLinkItem> = new Set();
    /** The rows in the current list that close their section's card. */
    private sectionClosers: ReadonlySet<OutgoingLinkItem> = new Set();
    private onChoose: (item: OutgoingLinkItem, event: MouseEvent | KeyboardEvent) => void;
    private readonly noteTypes: readonly NoteTypeSetting[];
    /** The type values with a chip of their own; the rest answer to "overige". */
    private readonly configured: ReadonlySet<string>;
    private readonly typeFilters: FilterBar;
    private readonly externalFilters: FilterBar;
    private readonly typeChips: FilterChip[];

    constructor(
        app: App,
        source: TFile,
        items: OutgoingLinkItem[],
        hasHeadings: boolean,
        noteTypes: readonly NoteTypeSetting[],
        onChoose: (item: OutgoingLinkItem, event: MouseEvent | KeyboardEvent) => void,
    ) {
        super(app);
        this.items = items;
        this.hasHeadings = hasHeadings;
        this.onChoose = onChoose;
        this.noteTypes = noteTypes;
        this.configured = configuredTypes(noteTypes);
        this.typeChips = noteTypeFilters(noteTypes);
        this.setPlaceholder(`Search links in ${source.basename}…`);
        this.emptyStateText = 'No matching links';
        this.modalEl.addClass('ronald-outgoing-search');
        registerNewTabEnter(this);
        registerAltEnter(this);

        this.typeFilters = new FilterBar({
            chips: this.typeChips,
            onChange: () => this.rerunSearch(),
        });
        this.externalFilters = new FilterBar({
            chips: EXTERNAL_FILTERS,
            onChange: () => this.rerunSearch(),
            // Its own modifier, so both rows can number their chips from 1.
            modifier: 'alt',
        });
        this.mountFilters();

        // `getSuggestions` keeps the counts current from the first keystroke
        // on, but the bars are on screen before that, so seed them here.
        this.typeFilters.setCounts(this.typeCounts(''));
        this.externalFilters.setCounts(this.externalCounts(''));
    }

    /**
     * Place both chip rows and give them their keyboard shortcuts.
     *
     * The bars sit between the search field and the results, so they stay
     * visible while typing rather than scrolling away with the matches.
     *
     * Shortcuts are listened for on the modal rather than the input so they
     * work wherever focus sits, in the capture phase so Obsidian's own Mod+digit
     * bindings never see a press meant for a chip.
     *
     * Each bar answers to its own modifier, so both number their chips from 1
     * without colliding: the types are Mod+1…, "extern" is Alt+1. A press is
     * offered to each in turn and at most one takes it.
     */
    private mountFilters(): void {
        const anchor = this.inputEl.parentElement;
        anchor?.insertAdjacentElement('afterend', this.typeFilters.el);
        this.typeFilters.el.insertAdjacentElement('afterend', this.externalFilters.el);

        this.modalEl.addEventListener(
            'keydown',
            (event) => {
                const handled =
                    this.typeFilters.handleKeyDown(event) ||
                    this.externalFilters.handleKeyDown(event);
                if (!handled) return;

                event.preventDefault();
                event.stopPropagation();
            },
            { capture: true },
        );
    }

    /**
     * Re-run the current query so the results reflect a changed filter.
     *
     * `onInput` is what Obsidian's own input listener calls; it replaces the
     * result list in place. Dispatching an `input` event instead appends a
     * second set of results on top of the old ones, so it is not an option.
     */
    private rerunSearch(): void {
        (this as unknown as { onInput(): void }).onInput();
    }

    /** True when the query appears in the row's name, its detail or its heading. */
    private matchesQuery(item: OutgoingLinkItem, q: string): boolean {
        // The detail is matched too, so a query can narrow to one folder or to
        // a host without having to name the note or the full URL, and so is the
        // heading, so a query can narrow to the links under one heading.
        return [item.name, item.detail, item.section.title].some((text) =>
            text.toLowerCase().includes(q),
        );
    }

    /** True when the row's type answers to one of the type chips that are on. */
    private matchesType(item: OutgoingLinkItem): boolean {
        const wanted = this.typeFilters.activeValues;
        return wanted.size === 0 || wanted.has(filterValue(item, this.configured));
    }

    /**
     * True unless the "extern" chip is filtering the row away.
     *
     * The chip narrows, like the type chips do, and starts off: the whole list
     * is shown until it is switched on, and switching it on cuts the list down
     * to the links that leave the vault — for when the question is which sites
     * a note points at and the notes are in the way.
     */
    private matchesExternal(item: OutgoingLinkItem): boolean {
        if (!this.externalFilters.activeValues.has(EXTERNAL_FILTER)) return true;
        return item.kind === 'external';
    }

    getSuggestions(query: string): OutgoingLinkItem[] {
        const q = query.toLowerCase();
        const matches = this.items.filter(
            (item) =>
                this.matchesType(item) &&
                this.matchesExternal(item) &&
                this.matchesQuery(item, q),
        );

        this.typeFilters.setCounts(this.typeCounts(q));
        this.externalFilters.setCounts(this.externalCounts(q));
        this.sectionOpeners = new Set(
            matches.filter((item, index) => !inSameSection(item, matches[index - 1])),
        );
        this.sectionClosers = new Set(
            matches.filter((item, index) => !inSameSection(item, matches[index + 1])),
        );
        return matches;
    }

    /**
     * How many rows each type chip stands for, given the query.
     *
     * The chips are OR'd together, so turning one on only ever adds its own
     * matches regardless of which others are active — the count for a chip is
     * how many rows answer to it and match the query.
     *
     * The "extern" chip is applied first, so the numbers add up to what the
     * list actually shows: with it on, "overige" counts only the websites,
     * which is all that chip could bring back while the list is narrowed.
     */
    private typeCounts(q: string): Map<string, number> {
        const counts = new Map<string, number>();

        for (const { value } of this.typeChips) {
            counts.set(
                value,
                this.items.filter(
                    (item) =>
                        filterValue(item, this.configured) === value &&
                        this.matchesExternal(item) &&
                        this.matchesQuery(item, q),
                ).length,
            );
        }

        return counts;
    }

    /**
     * How many websites the "extern" chip stands for, given the query.
     *
     * Counted against the type row as it stands, since that is what the list
     * would be cut down to were the chip pressed.
     */
    private externalCounts(q: string): Map<string, number> {
        return new Map([
            [
                EXTERNAL_FILTER,
                this.items.filter(
                    (item) =>
                        item.kind === 'external' &&
                        this.matchesType(item) &&
                        this.matchesQuery(item, q),
                ).length,
            ],
        ]);
    }

    /**
     * One row of the table: icon, name, folder or address, link count and
     * type, each in its column (see `styles.css`). Every cell is made, empty or
     * not, so the cells after it keep their column.
     *
     * A section's rows form one card: the first rounds its top, the last its
     * bottom. They stay rows of their own, as the list needs to select them.
     */
    renderSuggestion(item: OutgoingLinkItem, el: HTMLElement): void {
        el.addClass('ronald-outgoing-match');
        if (this.sectionOpeners.has(item)) {
            this.renderSectionTitle(item.section, el);
            el.addClass('is-first-of-note');
        }
        if (this.sectionClosers.has(item)) el.addClass('is-last-of-note');

        setIcon(el.createSpan({ cls: 'ronald-outgoing-icon' }), KIND_ICONS[item.kind]);
        el.createSpan({ cls: 'ronald-outgoing-name', text: item.name });
        el.createSpan({ cls: 'ronald-outgoing-path', text: item.detail });

        // A single link is left blank: linking once is the ordinary case and
        // needs no number.
        const links = el.createSpan({ cls: 'ronald-outgoing-count' });
        if (item.count > 1) {
            links.setAttr('aria-label', `linked ${item.count} times`);
            setIcon(links.createSpan(), 'link');
            links.createSpan({ text: String(item.count) });
        }

        // A website has no frontmatter to carry a type, so it is pilled by what
        // it is instead — otherwise the external rows would be the only ones
        // with nothing at the right edge, which reads as missing data.
        if (item.kind === 'external') {
            const pill = el.createSpan({
                cls: 'ronald-backlink-type ronald-backlink-type-extern',
            });
            setIcon(pill.createSpan(), 'globe');
            pill.createSpan({ text: 'extern' });
            return;
        }

        renderTypePill(el, item.type, this.noteTypes);
    }

    /**
     * Head a section's card with its H2 heading. It goes in front of the row
     * rather than in it, so it isn't part of what gets selected, as in the
     * bullets search.
     *
     * The links outside any H2 heading get a muted title saying where they
     * are instead: in the properties, above the first heading, or, in a note
     * without H2 headings, anywhere.
     */
    private renderSectionTitle(section: LinkSection, row: HTMLElement): void {
        const title = createDiv({ cls: 'ronald-outgoing-section' });
        if (section.kind === 'heading') {
            title.createSpan({ cls: 'ronald-outgoing-section-title', text: section.title });
        } else {
            title.addClass('is-unheaded');
            title.createSpan({
                cls: 'ronald-outgoing-section-title',
                text:
                    section.kind === 'properties'
                        ? 'Properties'
                        : this.hasHeadings
                          ? 'Before the first heading'
                          : 'No H2 headings',
            });
        }
        row.insertAdjacentElement('beforebegin', title);
    }

    onChooseSuggestion(item: OutgoingLinkItem, event: MouseEvent | KeyboardEvent): void {
        this.onChoose(item, event);
    }
}

/**
 * Search the links going out of the active note in a modal, grouped by H2
 * heading, each destination listed once per heading. Enter opens it — a note in the active tab, an external link in
 * the browser — Mod+Enter opens a note in a new tab, and Alt+Enter jumps to the
 * first place under that heading where the link is written.
 *
 * `noteTypes` comes from the settings and decides which types get a chip of
 * their own; everything else answers to the "overige" chip.
 */
export async function searchOutgoingLinks(
    app: App,
    noteTypes: readonly NoteTypeSetting[],
): Promise<void> {
    const source = app.workspace.getActiveFile();
    if (!source) {
        new Notice('No note is open');
        return;
    }

    const cache = app.metadataCache.getFileCache(source);
    const content = await app.vault.cachedRead(source);
    const items = collectOutgoingLinks(app, source, cache, content);

    if (items.length === 0) {
        new Notice(`"${source.basename}" has no links`);
        return;
    }

    const hasHeadings = headingSections(cache?.headings).length > 0;
    new OutgoingLinkSearchModal(app, source, items, hasHeadings, noteTypes, (item, event) => {
        if (wantsAltAction(event)) {
            openMention(app, source, item, event);
            return;
        }
        // Alt is checked first, so a plain or Mod-modified press lands here and
        // `openFileFromSearch` decides which tab the note goes in.
        openDestination(app, item, event);
    }).open();
}
