import { App, prepareFuzzySearch, TFile } from 'obsidian';

import { FieldSuggest } from './fieldsuggest';

/**
 * Suggests projects under the project field of the "New task" modal, best
 * fuzzy match first; with nothing typed, every open project. The field's
 * text is what counts when the task is added (see `findproject.ts`).
 */
export class ProjectSuggest extends FieldSuggest<TFile> {
    constructor(
        app: App,
        inputEl: HTMLInputElement,
        private readonly projects: readonly TFile[],
        picked: (event: MouseEvent | KeyboardEvent) => void,
        modEnter: () => void,
    ) {
        super(app, inputEl, (_file, event) => picked(event), modEnter);
    }

    protected getSuggestions(query: string): TFile[] {
        if (query.trim() === '') return [...this.projects];
        const search = prepareFuzzySearch(query.trim());
        return this.projects
            .flatMap((file) => {
                const match = search(file.basename);
                return match ? [{ file, score: match.score }] : [];
            })
            .sort((a, b) => b.score - a.score)
            .map(({ file }) => file);
    }

    renderSuggestion(file: TFile, el: HTMLElement): void {
        el.setText(file.basename);
    }

    protected textOf(file: TFile): string {
        return file.basename;
    }
}
