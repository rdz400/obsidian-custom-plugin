import type { App } from 'obsidian';

import type { NoteHeading } from '../manager/cards';
import { HeadingSuggest } from './headingsuggest';
import { findHeadingByName, type Place } from './places';

/** The heading a task goes under: none for the note's end, or why the field names none. */
export type HeadingTarget = { heading: NoteHeading | undefined } | { problem: string };

/**
 * The heading field of "New task": empty, the task goes to the end of the
 * chosen note; else to the end of a heading's section there. A heading picked
 * from the suggestions is known by its line too, so one of two headings with
 * the same name is still the one picked; typed, the field's text is looked up
 * when the task is added (`findHeadingByName`).
 */
export class HeadingField {
    readonly inputEl: HTMLInputElement;
    readonly suggest: HeadingSuggest;
    /** The heading picked, which counts while the field still reads as its name. */
    private picked: NoteHeading | undefined;

    /**
     * `onPlace` is called with the note of a heading picked, before the
     * heading is set: the modal picks that note when it is another one,
     * which empties the field. `onPicked` gets the press that picked it.
     */
    constructor(
        app: App,
        parent: HTMLElement,
        places: readonly Place[],
        current: () => Place,
        onPlace: (place: Place) => void,
        onPicked: (event: MouseEvent | KeyboardEvent) => void,
        modEnter: () => void,
    ) {
        this.inputEl = parent.createEl('input', {
            type: 'text',
            cls: 'ronald-new-task-heading',
            attr: { placeholder: 'Heading', enterkeyhint: 'done' },
        });
        this.suggest = new HeadingSuggest(
            app,
            this.inputEl,
            places,
            current,
            ({ place, heading }, event) => {
                onPlace(place);
                this.set(heading);
                onPicked(event);
            },
            modEnter,
        );
    }

    /** Empty the field: the task goes to the end of the note. */
    clear(): void {
        this.inputEl.value = '';
        this.picked = undefined;
    }

    /** Fill in a heading: picked, with its line, or a name as typed. */
    set(heading: NoteHeading | string): void {
        this.picked = typeof heading === 'string' ? undefined : heading;
        this.inputEl.value = typeof heading === 'string' ? heading : heading.text;
    }

    /** The heading in `place` the task goes under, or why there is none. */
    target(place: Place): HeadingTarget {
        const name = this.inputEl.value.trim();
        if (name.length === 0) return { heading: undefined };
        if (this.picked && this.picked.text.trim() === name) return { heading: this.picked };
        const found = findHeadingByName(place.headings, name);
        if ('heading' in found) return found;
        return {
            problem:
                found.problem === 'none'
                    ? `No heading "${name}" in ${place.name}`
                    : `More than one heading "${name}" in ${place.name}; pick one`,
        };
    }
}
