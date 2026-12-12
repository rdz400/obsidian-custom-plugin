import { SearchComponent, setIcon } from 'obsidian';

import { FilterBar, type FilterChip } from '../../shared/ui/filterbar';
import { GTD_NOTES } from '../gtdlist';
import { LEVEL_CHIPS, LEVELS, type Level } from '../levels';
import type { TaskSettings } from '../settings';
import { levelCounts, normaliseQuery, noteCounts, tagCounts, type TaskFilter } from '../taskfilter';
import type { TaskItem } from '../taskitems';
import { type ProjectFilter, projectFilterOf, projectFilterValue, sameProjectFilter } from './projects';

/** The filters, which a link sets (urihandler.ts): the query, the chips, the heading and the project filter. */
export interface ManagerState {
    query: string;
    tags: string[];
    notes: string[];
    /** The level chips that are on: `p0`, `p1`, `p2`. */
    levels: string[];
    /** The heading filtered on, as first written; empty for none. */
    heading: string;
    /** The project filtered on, by name; `-` for the tasks without one, empty for none. */
    project: string;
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
        levels: strings(s.levels),
        heading: typeof s.heading === 'string' ? s.heading : '',
        project: typeof s.project === 'string' ? s.project : '',
    };
}

/**
 * The top of the task manager: the search field and the three rows of chips
 * of "Search tasks", the tags in "Task filter tags" (1…9 in the list), the
 * levels (q, w, e) and the GTD notes (a, s, d, f in the list), so the rows
 * stack as the keys do. No Mod or Alt chord toggles a chip, so the
 * app keeps its own (Mod+1…9 goes to a tab). The chips are read from settings
 * when the view opens. Under them, only while one is set, the chips of the
 * heading filter and the project filter, each clearing its filter.
 */
export class FilterHeader {
    readonly search: SearchComponent;
    private readonly tagBar: FilterBar;
    private readonly noteBar: FilterBar;
    private readonly levelBar: FilterBar;
    private readonly tagChips: FilterChip[];
    private readonly noteChips: FilterChip[];
    private readonly header: HTMLElement;
    /** The heading filtered on, as first written. */
    private heading: string | undefined;
    private project: ProjectFilter | undefined;
    /** The row of the heading and project chips, there only while one is set. */
    private narrowingRow: HTMLElement | undefined;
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
        // The same, with its letters named on the chips by the bar itself.
        this.levelBar = new FilterBar({
            chips: LEVEL_CHIPS,
            onChange,
            modifier: 'none',
            letters: LEVELS.map((level) => level.letter),
        });
        header.append(this.tagBar.el, this.levelBar.el, this.noteBar.el);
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
        this.drawNarrowing();
        this.onChange();
    }

    /** The project filtered on, if any. */
    get projectFilter(): ProjectFilter | undefined {
        return this.project;
    }

    /** Filter on `project`, or on no project; its chip shows only while it is set. */
    setProject(project: ProjectFilter | undefined): void {
        if (sameProjectFilter(project, this.project)) return;
        this.project = project;
        this.drawNarrowing();
        this.onChange();
    }

    /**
     * The chips of the heading and the project filter, in a row of their
     * own. Taken out of the DOM rather than hidden when neither is set, so
     * the chip rows above keep their rule.
     */
    private drawNarrowing(): void {
        this.narrowingRow?.remove();
        this.narrowingRow = undefined;
        if (this.heading === undefined && this.project === undefined) return;
        const row = this.header.createDiv({ cls: 'ronald-task-filters ronald-task-manager-heading-filter' });
        if (this.heading !== undefined) {
            const chip = filterChip(row, 'h', `Heading ${this.heading}`, 'Clear heading filter', () =>
                this.setHeading(undefined),
            );
            chip.prepend(createSpan({ cls: 'ronald-task-filter-label', text: `› ${this.heading}` }));
        }
        if (this.project !== undefined) {
            const name = this.project.kind === 'none' ? 'Without project' : this.project.name;
            const chip = filterChip(row, 'P', `Project ${name}`, 'Clear project filter', () =>
                this.setProject(undefined),
            );
            chip.addClass('ronald-task-manager-project-filter');
            const label = createSpan({ cls: 'ronald-task-filter-label' });
            setIcon(label.createSpan({ cls: 'ronald-task-manager-project-icon' }), 'folder');
            label.appendText(name);
            chip.prepend(label);
        }
        this.narrowingRow = row;
    }

    /** Switch the chip of a GTD note on or off. */
    toggleNote(note: string): void {
        this.noteBar.toggle(note);
    }

    /** Switch the chip of a level on or off. */
    toggleLevel(level: Level): void {
        this.levelBar.toggle(level);
    }

    /** What the list is filtered on now. */
    filter(): TaskFilter {
        return {
            query: normaliseQuery(this.search.getValue()),
            tags: this.tagBar.activeValues,
            notes: this.noteBar.activeValues,
            levels: this.levelBar.activeValues,
        };
    }

    /** Show on each chip how many of `tasks`, the listed ones, it stands for. */
    setCounts(tasks: readonly TaskItem[]): void {
        const filter = this.filter();
        this.tagBar.setCounts(tagCounts(tasks, filter, this.tagChips));
        this.noteBar.setCounts(noteCounts(tasks, filter, this.noteChips));
        this.levelBar.setCounts(levelCounts(tasks, filter, LEVEL_CHIPS));
    }

    /** Whether any filter is set: a query, a chip, a heading or a project. */
    isFiltered(): boolean {
        const { query, tags, notes, levels } = this.filter();
        return (
            query.length > 0 ||
            tags.size > 0 ||
            notes.size > 0 ||
            levels.size > 0 ||
            this.heading !== undefined ||
            this.project !== undefined
        );
    }

    /** Clear the query, every chip, the heading and the project filter, as one change. */
    clearFilters(): void {
        if (!this.isFiltered()) return;
        this.setFilters({ query: '', tags: [], notes: [], levels: [], heading: '', project: '' });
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
            levels: [...this.levelBar.activeValues],
            heading: this.heading ?? '',
            project: projectFilterValue(this.project),
        };
    }

    /**
     * Set the query, the chips, the heading and the project filter to
     * `state`, as one change; values without a chip are left out.
     */
    setFilters(state: ManagerState): void {
        this.muted = true;
        try {
            this.search.setValue(state.query);
            const rows = [
                [this.tagBar, state.tags],
                [this.noteBar, state.notes],
                [this.levelBar, state.levels],
            ] as const;
            for (const [bar, wanted] of rows) {
                for (const value of [...bar.activeValues]) if (!wanted.includes(value)) bar.toggle(value);
                for (const value of wanted) if (!bar.activeValues.has(value)) bar.toggle(value);
            }
            this.setHeading(state.heading);
            this.setProject(projectFilterOf(state.project));
        } finally {
            this.muted = false;
        }
        this.onChange();
    }
}

/**
 * A chip that stands for a filter set apart from the chip rows, with an `x`
 * after it; a click anywhere on it clears the filter. Its label goes first.
 */
function filterChip(row: HTMLElement, key: string, label: string, clearLabel: string, clear: () => void): HTMLElement {
    const chip = row.createSpan({
        cls: 'ronald-task-filter is-active',
        attr: { title: key, 'aria-label': `${label} (${key})` },
    });
    const button = chip.createSpan({
        cls: 'ronald-task-manager-heading-clear',
        attr: { role: 'button', 'aria-label': clearLabel },
    });
    setIcon(button, 'x');
    chip.addEventListener('click', clear);
    return chip;
}
