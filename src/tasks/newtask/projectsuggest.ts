import { AbstractInputSuggest, App, prepareFuzzySearch, TFile } from 'obsidian';

/**
 * Suggests projects under the project field of the "New task" modal, best
 * fuzzy match first; with nothing typed, every open project. Choosing one
 * writes its name into the field and calls `picked` with the key press or
 * click that chose it; the field's text is what counts when the task is
 * added (see `findproject.ts`). Mod+Enter, which the list's own keys would
 * swallow, closes it and calls `modEnter`.
 */
export class ProjectSuggest extends AbstractInputSuggest<TFile> {
    /** The suggestions are on screen, so Enter picks one. */
    private shown = false;

    constructor(
        app: App,
        private readonly inputEl: HTMLInputElement,
        private readonly projects: readonly TFile[],
        private readonly picked: (event: MouseEvent | KeyboardEvent) => void,
        modEnter: () => void,
    ) {
        super(app, inputEl);
        this.scope.register(['Mod'], 'Enter', () => {
            this.close();
            modEnter();
            return false;
        });
    }

    get isShown(): boolean {
        return this.shown;
    }

    open(): void {
        super.open();
        this.shown = true;
    }

    close(): void {
        super.close();
        this.shown = false;
    }

    /** Show the suggestions for what the field holds now, as typing would. */
    show(): void {
        this.inputEl.dispatchEvent(new Event('input'));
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

    selectSuggestion(file: TFile, event: MouseEvent | KeyboardEvent): void {
        this.setValue(file.basename);
        this.close();
        this.picked(event);
    }
}
