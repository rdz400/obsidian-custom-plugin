import type { TFile } from 'obsidian';

import { matchesQuery } from '../../shared/bullets';
import { headingName, type NoteHeading } from '../manager/cards';

/**
 * The notes "New task" adds to, and the headings in them: which heading a
 * typed name stands for, and which headings the heading field suggests.
 */

/** A note the modal can add to: a GTD note, or the task note the task manager was on. */
export interface Place {
    /** The GTD note's id, or the note's path for another task note. */
    id: string;
    /** What the chip and the notice call it: "overview", or the note's name. */
    name: string;
    /** The Alt letter that picks it; a GTD note's only. */
    letter?: string;
    file: TFile;
    /** Its headings when the modal opened, in note order. */
    headings: readonly NoteHeading[];
}

/** A heading the heading field suggests, with the place it is in. */
export interface HeadingChoice {
    place: Place;
    heading: NoteHeading;
    /** How far it is set in: one step per level below the note's highest. */
    indent: number;
}

/** The headings of `place`, each with its indent. */
function choicesOf(place: Place): HeadingChoice[] {
    const top = Math.min(...place.headings.map((heading) => heading.level));
    return place.headings.map((heading) => ({ place, heading, indent: heading.level - top }));
}

/**
 * What the heading field suggests for `query`: with nothing typed, the
 * headings of `current`; else those of `current` that hold every word typed,
 * then those of the other places, whose words may name the note as well
 * ("overview werk").
 */
export function headingChoices(
    places: readonly Place[],
    current: Place,
    query: string,
): HeadingChoice[] {
    const q = query.trim();
    if (q.length === 0) return choicesOf(current);
    const others = places.filter((place) => place !== current);
    return [current, ...others]
        .flatMap(choicesOf)
        .filter(({ place, heading }) =>
            matchesQuery(place === current ? heading.text : `${place.name} ${heading.text}`, q),
        );
}

/** The heading `name` stands for in `headings`, or why there is none. */
export type FoundHeading = { heading: NoteHeading } | { problem: 'none' | 'several' };

/**
 * The heading called `name`, case and spaces around it ignored; failing that,
 * the one heading whose name holds it.
 */
export function findHeadingByName(headings: readonly NoteHeading[], name: string): FoundHeading {
    const wanted = headingName(name);
    const exact = headings.filter((heading) => headingName(heading.text) === wanted);
    if (exact.length === 1) return { heading: exact[0]! };
    if (exact.length > 1) return { problem: 'several' };
    const partial = headings.filter((heading) => headingName(heading.text).includes(wanted));
    if (partial.length === 1) return { heading: partial[0]! };
    return { problem: partial.length === 0 ? 'none' : 'several' };
}
