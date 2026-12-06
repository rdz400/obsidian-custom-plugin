import { Component, SearchComponent } from 'obsidian';

import { FilterBar, type FilterChip } from '../../shared/ui/filterbar';
import { GTD_NOTES } from '../gtdlist';
import type { TaskSettings } from '../settings';
import { normaliseQuery, noteCounts, tagCounts, type TaskFilter } from '../taskfilter';
import type { TaskItem } from '../taskitems';

/** What survives closing and reopening Obsidian: the query and the chips. */
export interface ManagerState {
    query: string;
    tags: string[];
    notes: string[];
}

/** `state` as the view's own, with whatever it lacks left empty. */
export function managerState(state: unknown): ManagerState {
    const s = (state ?? {}) as Partial<Record<keyof ManagerState, unknown>>;
    const strings = (v: unknown) =>
        Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    return {
        query: typeof s.query === 'string' ? s.query : '',
        tags: strings(s.tags),
        notes: strings(s.notes),
    };
}

/**
 * The top of the task manager: the search field and the two rows of chips of
 * "Search tasks", the tags in "Task filter tags" (Mod+1…9) and the GTD notes
 * (a, s, d, f in the list, or Alt+1…4). The chips are read from settings when
 * the view opens.
 */
export class FilterHeader {
    readonly search: SearchComponent;
    private readonly tagBar: FilterBar;
    private readonly noteBar: FilterBar;
    private readonly tagChips: FilterChip[];
    private readonly noteChips: FilterChip[];

    constructor(parent: HTMLElement, settings: TaskSettings, onChange: () => void) {
        const header = parent.createDiv({ cls: 'ronald-task-manager-header' });
        this.search = new SearchComponent(header).setPlaceholder('Search tasks…');
        this.search.onChange(onChange);
        this.tagChips = settings.taskFilterTags.filter((chip) => chip.value.length > 0);
        this.noteChips = GTD_NOTES.filter((note) => settings[note.key].length > 0).map(
            (note): FilterChip => ({ value: note.id, type: 'gtd', label: note.name }),
        );
        this.tagBar = new FilterBar({ chips: this.tagChips, onChange });
        // Its own modifier, so both rows can number their chips from 1.
        this.noteBar = new FilterBar({ chips: this.noteChips, onChange, modifier: 'alt' });
        header.append(this.tagBar.el, this.noteBar.el);
        this.labelNoteKeys();
    }

    /**
     * Name each GTD note chip's letter (a, s, d, f) in its tooltip: Alt+digit,
     * which the bar names, may be taken by an app hotkey in a view.
     */
    private labelNoteKeys(): void {
        const chips = Array.from(this.noteBar.el.children) as HTMLElement[];
        this.noteChips.forEach((chip, i) => {
            const letter = GTD_NOTES.find((note) => note.id === chip.value)?.letter.toUpperCase();
            const el = chips[i];
            if (!letter || !el) return;
            const alt = el.getAttribute('aria-keyshortcuts');
            el.setAttribute('aria-keyshortcuts', alt ? `${letter} ${alt}` : letter);
            el.setAttribute('title', alt ? `${letter} or ${alt}` : letter);
            el.setAttribute('aria-label', `${chip.label ?? chip.value} (${letter})`);
        });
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

    /**
     * Toggle chips with their keys anywhere in `el`, the view. In the capture
     * phase, so Obsidian's own Mod+digit doesn't see a chip's press; a press
     * the view's keys took already is left alone.
     */
    listen(owner: Component, el: HTMLElement): void {
        owner.registerDomEvent(
            el,
            'keydown',
            (event) => {
                if (event.defaultPrevented || !this.chipKey(event)) return;
                event.preventDefault();
                event.stopPropagation();
            },
            { capture: true },
        );
    }

    /** Toggle the chip a Mod+digit or Alt+digit press is for; true when there is one. */
    chipKey(event: KeyboardEvent): boolean {
        return this.tagBar.handleKeyDown(event) || this.noteBar.handleKeyDown(event);
    }

    state(): ManagerState {
        return {
            query: this.search.getValue(),
            tags: [...this.tagBar.activeValues],
            notes: [...this.noteBar.activeValues],
        };
    }

    /** Set the query and the chips to `state`; values without a chip are left out. */
    setState(state: ManagerState): void {
        this.search.setValue(state.query);
        for (const [bar, wanted] of [[this.tagBar, state.tags], [this.noteBar, state.notes]] as const) {
            for (const value of [...bar.activeValues]) if (!wanted.includes(value)) bar.toggle(value);
            for (const value of wanted) if (!bar.activeValues.has(value)) bar.toggle(value);
        }
    }
}
