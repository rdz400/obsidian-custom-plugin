import { App, Component, SuggestModal, TFile, getLinkpath } from 'obsidian';

import { bulletMarkdown, matchesQuery } from '../../shared/bullets';
import { formatDatum, parseDatum } from '../../shared/date';
import { FilterBar } from '../../shared/ui/filterbar';
import {
    NoteTypeSetting,
    configuredTypes,
    matchesNoteType,
    noteTypeFilterValue,
    noteTypeFilters,
    renderTypePill,
} from '../../shared/ui/notetype';
import { openFileFromSearch, registerNewTabEnter } from '../../shared/ui/openfile';
import { renderBullet } from '../../shared/ui/renderedbullet';
import { templateMatcher } from '../../shared/vault';
import { linkResolvesTo } from '../backlinksearch';
import {
    NO_TASKS,
    PERIOD_AND_TASK_CHIPS,
    compareBullets,
    linkedBullets,
    matchesPeriod,
    type BulletRange,
} from './bullets';

/** How many bullets the list shows; typing or a chip narrows it to the rest. */
const MAX_RESULTS = 100;

/** A bullet linking to the target note, with the note it is in. */
export interface BacklinkBullet extends BulletRange {
    file: TFile;
    /** The bullet and its sub-bullets, as written but moved left. */
    markdown: string;
    /** The note's `datum` as `YYYYMMDD`; undefined when it has none. */
    datum: number | undefined;
    /** Frontmatter `type` of the note; '' when absent. */
    type: string;
    path: string;
}

/**
 * Every bullet linking to `target`, newest note first.
 *
 * `resolvedLinks` says which notes link here at all, so only those are looked
 * at and read. Their cache says on which lines the links are — embeds count,
 * frontmatter links have no line and drop out — and which list items hold
 * them. Templates are left out, as in the backlink search.
 */
export async function collectBacklinkBullets(app: App, target: TFile): Promise<BacklinkBullet[]> {
    const isTemplate = templateMatcher(app);
    const bullets: BacklinkBullet[] = [];

    for (const [path, destinations] of Object.entries(app.metadataCache.resolvedLinks)) {
        if (!destinations[target.path] || path === target.path) continue;
        const file = app.vault.getFileByPath(path);
        if (!file || isTemplate(file)) continue;

        const cache = app.metadataCache.getFileCache(file);
        if (!cache?.listItems) continue;
        const linkLines = [...(cache.links ?? []), ...(cache.embeds ?? [])]
            .filter((link) => linkResolvesTo(app, link, path, target))
            .map((link) => link.position.start.line);
        const ranges = linkedBullets(cache.listItems, linkLines);
        if (ranges.length === 0) continue;

        const lines = (await app.vault.cachedRead(file)).split('\n');
        const type: unknown = cache.frontmatter?.type;
        const datum = parseDatum(cache.frontmatter?.datum);
        for (const range of ranges) {
            bullets.push({
                ...range,
                file,
                path,
                markdown: bulletMarkdown(lines, range),
                datum,
                type: typeof type === 'string' ? type : '',
            });
        }
    }

    return bullets.sort(compareBullets);
}

/**
 * Search the bullets that link to one note, shown as they read in the note.
 *
 * Each note's bullets come under a heading with its name, `datum` and type.
 * The note type chips are on Mod+1…9, the period chips and "geen taken" on
 * Alt+1…4. Enter or a click opens the note at the bullet, Mod+Enter in a new
 * tab; a click on a link in a bullet follows that link instead.
 */
export class BacklinkBulletsModal extends SuggestModal<BacklinkBullet> {
    private readonly target: TFile;
    private readonly bullets: readonly BacklinkBullet[];
    private readonly noteTypes: readonly NoteTypeSetting[];
    private readonly configured: ReadonlySet<string>;
    private readonly typeBar: FilterBar;
    private readonly periodBar: FilterBar;
    /** Owns what the markdown renderer sets up; unloaded with the modal. */
    private readonly component = new Component();
    /** Each bullet's rendered markdown, rendered once and moved into its row. */
    private readonly rendered = new Map<BacklinkBullet, HTMLElement>();
    /** The bullets in the current list that get their note's heading above them. */
    private noteOpeners: ReadonlySet<BacklinkBullet> = new Set();
    /** The bullets in the current list that close their note's card. */
    private noteClosers: ReadonlySet<BacklinkBullet> = new Set();

    constructor(
        app: App,
        target: TFile,
        bullets: readonly BacklinkBullet[],
        noteTypes: readonly NoteTypeSetting[],
    ) {
        super(app);
        this.target = target;
        this.bullets = bullets;
        this.noteTypes = noteTypes;
        this.configured = configuredTypes(noteTypes);
        this.limit = MAX_RESULTS;
        this.emptyStateText = 'No matching bullets';
        this.setPlaceholder(`Search bullets linking to ${target.basename}…`);
        this.modalEl.addClass('ronald-bullet-backlinks');
        registerNewTabEnter(this);

        this.typeBar = new FilterBar({
            chips: noteTypeFilters(noteTypes),
            onChange: () => this.rerunSearch(),
        });
        this.periodBar = new FilterBar({
            chips: PERIOD_AND_TASK_CHIPS,
            onChange: () => this.rerunSearch(),
            // Its own modifier, so both rows can number their chips from 1.
            modifier: 'alt',
        });
        this.mountFilters();
        this.setCounts('');
    }

    /**
     * Place both chip rows below the search field and listen for their
     * shortcuts: on the modal so they work wherever focus sits, in the capture
     * phase so Obsidian's own Mod+digit bindings never see a press meant for a
     * chip.
     */
    private mountFilters(): void {
        const bars = [this.typeBar, this.periodBar];
        this.inputEl.parentElement?.after(...bars.map((bar) => bar.el));

        this.modalEl.addEventListener(
            'keydown',
            (event) => {
                if (!bars.some((bar) => bar.handleKeyDown(event))) return;
                event.preventDefault();
                event.stopPropagation();
            },
            { capture: true },
        );
    }

    /** Re-run the query after a chip changed; see the backlink search. */
    private rerunSearch(): void {
        (this as unknown as { onInput(): void }).onInput();
    }

    onOpen(): void {
        this.component.load();
        void super.onOpen();
    }

    onClose(): void {
        super.onClose();
        this.component.unload();
    }

    private matchesText(bullet: BacklinkBullet, query: string): boolean {
        return matchesQuery(`${bullet.path}\n${bullet.markdown}`, query);
    }

    private matchesType(bullet: BacklinkBullet): boolean {
        return matchesNoteType(bullet.type, this.typeBar.activeValues, this.configured);
    }

    /** The period chips and "geen taken", which are all in the second row. */
    private matchesPeriodAndTasks(bullet: BacklinkBullet, active: ReadonlySet<string>): boolean {
        if (active.has(NO_TASKS) && bullet.task) return false;
        return matchesPeriod(bullet.datum, active, new Date());
    }

    getSuggestions(query: string): BacklinkBullet[] {
        const periods = this.periodBar.activeValues;
        const results = this.bullets
            .filter(
                (bullet) =>
                    this.matchesType(bullet) &&
                    this.matchesPeriodAndTasks(bullet, periods) &&
                    this.matchesText(bullet, query),
            )
            .slice(0, MAX_RESULTS);

        this.setCounts(query);
        this.noteOpeners = new Set(
            results.filter((bullet, index) => results[index - 1]?.file !== bullet.file),
        );
        this.noteClosers = new Set(
            results.filter((bullet, index) => results[index + 1]?.file !== bullet.file),
        );
        return results;
    }

    /**
     * How many bullets each chip would show, given the query and the chips of
     * the other row. Within a row a chip counts its own bullets alone.
     */
    private setCounts(query: string): void {
        const matching = this.bullets.filter((bullet) => this.matchesText(bullet, query));

        const typeCounts = new Map<string, number>();
        for (const bullet of matching) {
            if (!this.matchesPeriodAndTasks(bullet, this.periodBar.activeValues)) continue;
            const value = noteTypeFilterValue(bullet.type, this.configured);
            typeCounts.set(value, (typeCounts.get(value) ?? 0) + 1);
        }
        this.typeBar.setCounts(typeCounts);

        const ofType = matching.filter((bullet) => this.matchesType(bullet));
        this.periodBar.setCounts(
            new Map(
                PERIOD_AND_TASK_CHIPS.map(({ value }) => [
                    value,
                    ofType.filter((bullet) => this.matchesPeriodAndTasks(bullet, new Set([value])))
                        .length,
                ]),
            ),
        );
    }

    renderSuggestion(bullet: BacklinkBullet, el: HTMLElement): void {
        // A note's bullets form one card: the first rounds its top, the last
        // its bottom. They stay rows of their own, as the list needs to select them.
        el.addClass('ronald-bullet-backlink');
        if (this.noteOpeners.has(bullet)) {
            this.renderNoteHeading(bullet, el);
            el.addClass('is-first-of-note');
        }
        if (this.noteClosers.has(bullet)) el.addClass('is-last-of-note');
        el.appendChild(this.renderedMarkdown(bullet));
    }

    /**
     * Head a note's bullets with its name, date and type. It goes in front of
     * the row rather than in it, so it isn't part of what gets selected, as with
     * the days in the time record search.
     */
    private renderNoteHeading(bullet: BacklinkBullet, row: HTMLElement): void {
        const heading = createDiv({ cls: 'ronald-bullet-backlinks-note' });
        heading.createSpan({ cls: 'ronald-bullet-backlinks-name', text: bullet.file.basename });
        if (bullet.datum !== undefined) {
            heading.createSpan({ cls: 'ronald-bullet-backlinks-date', text: formatDatum(bullet.datum) });
        }
        renderTypePill(heading, bullet.type, this.noteTypes);
        row.insertAdjacentElement('beforebegin', heading);
    }

    /**
     * The bullet's markdown, rendered the first time it is shown. Rendering is
     * the slow part, so the result is kept and moved into the row whenever the
     * list is drawn again.
     */
    private renderedMarkdown(bullet: BacklinkBullet): HTMLElement {
        const existing = this.rendered.get(bullet);
        if (existing) return existing;

        // A click on a link in the bullet follows it; on a tag, it chooses the bullet.
        const { el, rendered } = renderBullet(
            this,
            bullet.markdown,
            bullet.path,
            this.component,
            'ronald-bullet-backlink-content',
            (event) => this.selectSuggestion(bullet, event),
        );
        void rendered.then(() => this.markTargetLinks(el, bullet.path));
        this.rendered.set(bullet, el);
        return el;
    }

    /**
     * Mark the links in a rendered bullet that point to the target note, so it
     * shows where in the bullet the note comes up. A link is resolved as
     * Obsidian would from the bullet's note, as in the backlink search; an
     * embed counts as a link there too.
     */
    private markTargetLinks(el: HTMLElement, sourcePath: string): void {
        for (const link of Array.from(el.querySelectorAll('a.internal-link, .internal-embed'))) {
            const href = link.getAttribute('data-href') ?? link.getAttribute('src');
            if (href === null) continue;
            const dest = this.app.metadataCache.getFirstLinkpathDest(getLinkpath(href), sourcePath);
            if (dest === this.target) link.addClass('ronald-bullet-backlink-target');
        }
    }

    onChooseSuggestion(bullet: BacklinkBullet, event: MouseEvent | KeyboardEvent): void {
        const { line } = bullet;
        openFileFromSearch(this.app, bullet.file, event, {
            eState: { line, cursor: { from: { line, ch: 0 } } },
        });
    }
}
