import { App, SuggestModal } from 'obsidian';

import { matchesQuery } from '../../shared/bullets';
import type { HeadingChoice } from './choices';

/** A row: a heading name to filter on, or "All headings" to clear the filter. */
type Row = HeadingChoice | { clear: true };

/**
 * Which heading the task manager filters on: every heading name in the task
 * notes once, in card order, with how many tasks it would show. "All
 * headings", first while a filter is on, clears it.
 */
export class HeadingModal extends SuggestModal<Row> {
    constructor(
        app: App,
        private readonly choices: readonly HeadingChoice[],
        private readonly active: boolean,
        /** Called with the heading picked, or undefined to clear the filter. */
        private readonly onPick: (heading: string | undefined) => void,
    ) {
        super(app);
        this.setPlaceholder('Filter on heading…');
        this.modalEl.addClass('ronald-task-manager-modal');
        this.emptyStateText = 'No headings with tasks';
        this.setInstructions([
            { command: '↵', purpose: 'filter' },
            { command: 'esc', purpose: 'cancel' },
        ]);
    }

    getSuggestions(query: string): Row[] {
        const q = query.trim();
        const choices = q.length === 0 ? this.choices : this.choices.filter((c) => matchesQuery(c.text, q));
        return this.active && q.length === 0 ? [{ clear: true }, ...choices] : [...choices];
    }

    renderSuggestion(row: Row, el: HTMLElement): void {
        el.addClass('ronald-task-manager-heading-choice');
        if ('clear' in row) {
            el.addClass('is-clear');
            el.createSpan({ text: 'All headings' });
            return;
        }
        el.createSpan({ text: row.text });
        el.createSpan({ cls: 'ronald-task-manager-heading-count', text: String(row.count) });
    }

    onChooseSuggestion(row: Row): void {
        this.onPick('clear' in row ? undefined : row.text);
    }
}
