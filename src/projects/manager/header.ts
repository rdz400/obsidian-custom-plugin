import { SearchComponent } from 'obsidian';

import { FilterBar, type FilterChip } from '../../shared/ui/filterbar';
import { OPEN_STATUSES } from '../statuses';
import type { ProjectFilter } from './rows';

/** What survives closing and reopening Obsidian: the query and the status chips that are on. */
export interface ProjectManagerState {
    query: string;
    statuses: string[];
}

/** The chips a project manager opened for the first time has on. */
export const DEFAULT_STATE: ProjectManagerState = { query: '', statuses: ['actief', 'backlog'] };

/** `state` as the view's own; the default when it holds nothing of it, as for a new view. */
export function managerState(state: unknown): ProjectManagerState {
    const s = (state ?? {}) as Partial<Record<keyof ProjectManagerState, unknown>>;
    if (s.query === undefined && s.statuses === undefined) return { ...DEFAULT_STATE, statuses: [...DEFAULT_STATE.statuses] };
    return {
        query: typeof s.query === 'string' ? s.query : '',
        statuses: Array.isArray(s.statuses) ? s.statuses.filter((v): v is string => typeof v === 'string') : [],
    };
}

/** The status chips: the open statuses, coloured as the status pills. */
const STATUS_CHIPS: FilterChip[] = OPEN_STATUSES.map((status) => ({
    value: status.value,
    type: 'status',
    label: status.value,
}));

/**
 * The top of the project manager: the search field and a chip per open
 * status, `a` `s` `d` `f` in the list (the view binds the letters; the bar
 * only names them).
 */
export class ProjectHeader {
    readonly search: SearchComponent;
    private readonly bar: FilterBar;
    /** Set while the filters change as one, so the list is drawn once. */
    private muted = false;
    private readonly onChange: () => void;

    constructor(parent: HTMLElement, changed: () => void) {
        this.onChange = () => {
            if (!this.muted) changed();
        };
        const header = parent.createDiv({ cls: 'ronald-task-manager-header' });
        this.search = new SearchComponent(header).setPlaceholder('Search projects…');
        this.search.onChange(this.onChange);
        this.bar = new FilterBar({
            chips: STATUS_CHIPS,
            onChange: this.onChange,
            modifier: 'none',
            letters: OPEN_STATUSES.map((status) => status.letter),
        });
        header.append(this.bar.el);
    }

    /** What the list is filtered on now. */
    filter(): ProjectFilter {
        return { query: this.search.getValue().trim().toLowerCase(), statuses: this.bar.activeValues };
    }

    /** Switch the chip of a status on or off. */
    toggle(status: string): void {
        this.bar.toggle(status);
    }

    setCounts(counts: ReadonlyMap<string, number>): void {
        this.bar.setCounts(counts);
    }

    /** Whether a query or a chip is set. */
    isFiltered(): boolean {
        const { query, statuses } = this.filter();
        return query.length > 0 || statuses.size > 0;
    }

    /** Clear the query and every chip, as one change. */
    clearFilters(): void {
        if (this.isFiltered()) this.setState({ query: '', statuses: [] });
    }

    state(): ProjectManagerState {
        return { query: this.search.getValue(), statuses: [...this.bar.activeValues] };
    }

    /** Set the query and the chips to `state`, as one change. */
    setState(state: ProjectManagerState): void {
        this.muted = true;
        try {
            this.search.setValue(state.query);
            for (const value of [...this.bar.activeValues]) if (!state.statuses.includes(value)) this.bar.toggle(value);
            for (const value of state.statuses) if (!this.bar.activeValues.has(value)) this.bar.toggle(value);
        } finally {
            this.muted = false;
        }
        this.onChange();
    }
}
