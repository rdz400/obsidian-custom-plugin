import { SearchComponent, setIcon } from 'obsidian';

import { FilterBar, type FilterChip } from '../../shared/ui/filterbar';
import { GTD_NOTES } from '../gtdlist';
import type { TaskSettings } from '../settings';
import { normaliseQuery, noteCounts, tagCounts, type TaskFilter } from '../taskfilter';
import type { TaskItem } from '../taskitems';

/** The filters, which a link sets (urihandler.ts): the query, the chips and the heading filter. */
export interface ManagerState {
    query: string;
    tags: string[];
    notes: string[];
    /** The heading filtered on, as first written; empty for none. */
    heading: string;
}

/** What survives closing and reopening Obsidian: the filters, and whether empty headings show. */
export interface ViewState extends ManagerState {
    emptyHeadings: boolean;
}

/** `state` as the view's own, with whatever it lacks left empty, and empty headings on. */
export function viewState(state: unknown): ViewState {
    const s = (state ?? {}) as { emptyHeadings?: unknown };
    return { ...managerState(state), emptyHeadings: s.emptyHeadings !== false };
}

/** `state` as the view's filters, with whatever it lacks left empty. */
export function managerState(state: unknown): ManagerState {
    const s = (state ?? {}) as Partial<Record<keyof ManagerState, unknown>>;
    const strings = (v: unknown) =>
        Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    return {
        query: typeof s.query === 'string' ? s.query : '',
        tags: strings(s.tags),
        notes: strings(s.notes),
        heading: typeof s.heading === 'string' ? s.heading : '',
    };
}

/**
 * The top of the task manager: the search field and the two rows of chips of
 * "Search tasks", the tags in "Task filter tags" (1…9 in the list) and the GTD
 * notes (a, s, d, f in the list). No Mod or Alt chord toggles a chip, so the
 * app keeps its own (Mod+1…9 goes to a tab). The chips are read from settings
 * when the view opens. Under them, only while one is set, the chip of the
 * heading filter, with a button that clears it.
 */
export class FilterHeader {
    readonly search: SearchComponent;
    private readonly tagBar: FilterBar;
    private readonly noteBar: FilterBar;
    private readonly tagChips: FilterChip[];
    private readonly noteChips: FilterChip[];
    private readonly header: HTMLElement;
    /** The heading filtered on, as first written. */
    private heading: string | undefined;
    private headingRow: HTMLElement | undefined;
    /** Set while several filters change as one, so the list is drawn once. */
    private muted = false;
    private readonly onChange: () => void;

    constructor(parent: HTMLElement, settings: TaskSettings, changed: () => void) {
        const onChange = () => {
            if (!this.muted) changed();
        };
        this.onChange = onChange;
        const header = parent.createDiv({ cls: 'ronald-task-manager-header' });
        this.header = header;
        this.search = new SearchComponent(header).setPlaceholder('Search tasks…');
        this.search.onChange(onChange);
        this.tagChips = settings.taskFilterTags.filter((chip) => chip.value.length > 0);
        this.noteChips = GTD_NOTES.filter((note) => settings[note.key].length > 0).map(
            (note): FilterChip => ({ value: note.id, type: 'gtd', label: note.name }),
        );
        // Plain digits, which the view hands over only while the list has the
        // focus; in the search field a digit is typed.
        this.tagBar = new FilterBar({ chips: this.tagChips, onChange, modifier: 'none' });
        // Its keys are letters; the view never hands this bar a press.
        this.noteBar = new FilterBar({ chips: this.noteChips, onChange });
        header.append(this.tagBar.el, this.noteBar.el);
        this.labelNoteKeys();
    }

    /** Name each GTD note chip's letter (a, s, d, f) in its tooltip, in place of the bar's digit. */
    private labelNoteKeys(): void {
        const chips = Array.from(this.noteBar.el.children) as HTMLElement[];
        this.noteChips.forEach((chip, i) => {
            const letter = GTD_NOTES.find((note) => note.id === chip.value)?.letter.toUpperCase();
            const el = chips[i];
            if (!letter || !el) return;
            el.setAttribute('aria-keyshortcuts', letter);
            el.setAttribute('title', letter);
            el.setAttribute('aria-label', `${chip.label ?? chip.value} (${letter})`);
        });
    }

    /** The heading filtered on, if any. */
    get headingFilter(): string | undefined {
        return this.heading;
    }

    /** Filter on `heading`, or on no heading; its chip shows only while it is set. */
    setHeading(heading: string | undefined): void {
        const next = heading?.trim() || undefined;
        if (next === this.heading) return;
        this.heading = next;
        this.drawHeading();
        this.onChange();
    }

    /**
     * The chip of the heading filter, a row of its own. Taken out of the DOM
     * rather than hidden when no heading is set, so the chip rows above keep
     * their rule.
     */
    private drawHeading(): void {
        this.headingRow?.remove();
        this.headingRow = undefined;
        if (this.heading === undefined) return;
        const row = this.header.createDiv({ cls: 'ronald-task-filters ronald-task-manager-heading-filter' });
        const chip = row.createSpan({
            cls: 'ronald-task-filter is-active',
            attr: { title: 'h', 'aria-label': `Heading ${this.heading} (h)` },
        });
        chip.createSpan({ cls: 'ronald-task-filter-label', text: `› ${this.heading}` });
        const clear = chip.createSpan({
            cls: 'ronald-task-manager-heading-clear',
            attr: { role: 'button', 'aria-label': 'Clear heading filter' },
        });
        setIcon(clear, 'x');
        chip.addEventListener('click', () => this.setHeading(undefined));
        this.headingRow = row;
    }

    /** Switch the chip of a GTD note on or off. */
    toggleNote(note: string): void {
        this.noteBar.toggle(note);
    }

    /** What the list is filtered on now. */
    filter(): TaskFilter {
        return {
            query: normaliseQuery(this.search.getValue()),
            tags: this.tagBar.activeValues,
            notes: this.noteBar.activeValues,
        };
    }

    /** Show on each chip how many of `tasks`, the listed ones, it stands for. */
    setCounts(tasks: readonly TaskItem[]): void {
        const filter = this.filter();
        this.tagBar.setCounts(tagCounts(tasks, filter, this.tagChips));
        this.noteBar.setCounts(noteCounts(tasks, filter, this.noteChips));
    }

    /** Whether any filter is set: a query, a chip or a heading. */
    isFiltered(): boolean {
        const { query, tags, notes } = this.filter();
        return query.length > 0 || tags.size > 0 || notes.size > 0 || this.heading !== undefined;
    }

    /** Clear the query, every chip and the heading filter, as one change. */
    clearFilters(): void {
        if (!this.isFiltered()) return;
        this.setFilters({ query: '', tags: [], notes: [], heading: '' });
    }

    /** Toggle the tag chip a digit press is for; true when there is one. */
    chipKey(event: KeyboardEvent): boolean {
        return this.tagBar.handleKeyDown(event);
    }

    state(): ManagerState {
        return {
            query: this.search.getValue(),
            tags: [...this.tagBar.activeValues],
            notes: [...this.noteBar.activeValues],
            heading: this.heading ?? '',
        };
    }

    /**
     * Set the query, the chips and the heading filter to `state`, as one
     * change; values without a chip are left out.
     */
    setFilters(state: ManagerState): void {
        this.muted = true;
        try {
            this.search.setValue(state.query);
            for (const [bar, wanted] of [[this.tagBar, state.tags], [this.noteBar, state.notes]] as const) {
                for (const value of [...bar.activeValues]) if (!wanted.includes(value)) bar.toggle(value);
                for (const value of wanted) if (!bar.activeValues.has(value)) bar.toggle(value);
            }
            this.setHeading(state.heading);
        } finally {
            this.muted = false;
        }
        this.onChange();
    }
}
