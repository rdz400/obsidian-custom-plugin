import type { App } from 'obsidian';

import { FieldSuggest } from './fieldsuggest';
import { headingChoices, type HeadingChoice, type Place } from './places';

/**
 * Suggests headings under the heading field of the "New task" modal: the
 * chosen note's while nothing is typed, else the matching ones of every note
 * in the modal, the chosen note's first (see `headingChoices`). A heading of
 * another note is named with its note in front.
 */
export class HeadingSuggest extends FieldSuggest<HeadingChoice> {
    constructor(
        app: App,
        inputEl: HTMLInputElement,
        private readonly places: readonly Place[],
        private readonly current: () => Place,
        picked: (choice: HeadingChoice, event: MouseEvent | KeyboardEvent) => void,
        modEnter: () => void,
    ) {
        super(app, inputEl, picked, modEnter);
    }

    protected getSuggestions(query: string): HeadingChoice[] {
        return headingChoices(this.places, this.current(), query);
    }

    renderSuggestion(choice: HeadingChoice, el: HTMLElement): void {
        el.addClass('ronald-new-task-heading-choice');
        el.style.setProperty('--ronald-heading-indent', String(choice.indent));
        if (choice.place !== this.current()) {
            el.createSpan({ cls: 'ronald-new-task-heading-note', text: `${choice.place.name} ›` });
        }
        el.createSpan({ text: choice.heading.text });
    }

    protected textOf(choice: HeadingChoice): string {
        return choice.heading.text;
    }
}
