import { AbstractInputSuggest, App } from 'obsidian';

/** What the modal needs of a field's suggestions, whatever they suggest. */
export interface Suggestions {
    /** The suggestions are on screen, so Enter picks one. */
    readonly isShown: boolean;
    /** Show the suggestions for what the field holds now, as typing would. */
    show(): void;
}

/**
 * What the suggestions under the project and heading fields of "New task"
 * share. Choosing one writes it into the field and calls `picked` with the
 * key press or click that chose it, so the modal can add the task on Enter.
 * Mod+Enter, which the list's own keys would swallow, closes it and calls
 * `modEnter`.
 */
export abstract class FieldSuggest<T> extends AbstractInputSuggest<T> implements Suggestions {
    /** The suggestions are on screen, so Enter picks one. */
    private shown = false;

    constructor(
        app: App,
        protected readonly inputEl: HTMLInputElement,
        private readonly picked: (item: T, event: MouseEvent | KeyboardEvent) => void,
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

    /** The text the field gets when `item` is chosen. */
    protected abstract textOf(item: T): string;

    selectSuggestion(item: T, event: MouseEvent | KeyboardEvent): void {
        this.setValue(this.textOf(item));
        this.close();
        this.picked(item, event);
    }
}
