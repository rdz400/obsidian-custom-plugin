import type { TFile } from 'obsidian';

import type { TaskSettings } from './settings';

/**
 * The GTD notes and their roles, without anything that needs Obsidian, so
 * tested code can use them; the commands that send lines there are in
 * gtdnotes.ts.
 */

/**
 * The GTD notes lines can be sent to, each with its own command. `key` holds
 * the note's path in settings, `tagKey` the tag of the tasks that belong there,
 * `icon` the Lucide icon of its command, `letter` the key that picks it in
 * "Switch to GTD note" and, with Alt, in "New task"; all on the home row.
 */
export const GTD_NOTES = [
    { id: 'today', name: 'today', key: 'todayNote', tagKey: 'todayTag', icon: 'sun', letter: 'a' },
    { id: 'overview', name: 'overview', key: 'overviewNote', tagKey: 'overviewTag', icon: 'list-tree', letter: 's' },
    { id: 'inbox', name: 'inbox', key: 'inboxNote', tagKey: 'inboxTag', icon: 'inbox', letter: 'd' },
    { id: 'someday', name: 'someday', key: 'somedayNote', tagKey: 'somedayTag', icon: 'hourglass', letter: 'f' },
] as const satisfies readonly {
    id: string;
    name: string;
    key: keyof TaskSettings;
    tagKey: keyof TaskSettings;
    icon: string;
    letter: string;
}[];

/** One of the GTD notes: today, overview, inbox or someday. */
export type GtdNote = (typeof GTD_NOTES)[number];

/** The GTD note `file` is set as in settings, if any. */
export function gtdNoteOf(file: TFile, settings: TaskSettings): GtdNote | undefined {
    return GTD_NOTES.find((note) => settings[note.key] === file.path);
}
