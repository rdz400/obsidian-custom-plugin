/**
 * Backlink bullets
 * ================
 *
 * The bullets in other notes that link to the active note, shown as they read
 * there, each with its sub-bullets. Where the backlink search says which notes
 * link here, this one shows what was written about it, such as everything the
 * daily notes say about a project or a person.
 *
 * Only links in bullets count: a link in a paragraph, a heading or the
 * frontmatter is left out. A bullet that links here brings its sub-bullets
 * along; a sub-bullet that links here comes on its own, without its parent.
 *
 * How to use it
 * -------------
 * - "Search bullets linking to this note" lists the bullets, newest note first
 *   by its `datum`, notes without one last; within a note in its own order.
 *   Typing narrows them by their text and the note's path.
 * - The note type chips from "Note types to filter links on" are on Mod+1…9,
 *   so "dagnotitie" shows only daily notes. "week", "maand" and "jaar" (the
 *   last 7, 31 or 365 days by `datum`) and "geen taken" are on Alt+1…4.
 * - The links to the active note are highlighted in each bullet, so it shows
 *   where in a long bullet the note comes up.
 * - Enter or a click opens the note at the bullet, Mod+Enter in a new tab. A
 *   click on a link inside a bullet follows that link.
 *
 * Where the code is
 * -----------------
 * - bullets.ts   finding the bullets in a note's cache, the chips, the order
 * - modal.ts     collecting them across the vault, and the search modal
 */

import { Notice } from 'obsidian';

import type RonaldPlugin from '../../main';
import { BacklinkBulletsModal, collectBacklinkBullets } from './modal';

/** Show the bullets linking to the active note. */
async function searchBacklinkBullets(plugin: RonaldPlugin): Promise<void> {
    const target = plugin.app.workspace.getActiveFile();
    if (!target) {
        new Notice('No note is open');
        return;
    }

    const bullets = await collectBacklinkBullets(plugin.app, target);
    if (bullets.length === 0) {
        new Notice(`No bullets link to "${target.basename}"`);
        return;
    }
    new BacklinkBulletsModal(plugin.app, target, bullets, plugin.settings.linkNoteTypes).open();
}

/** Register the search through the bullets linking to the active note. */
export function registerBacklinkBullets(plugin: RonaldPlugin): void {
    plugin.addCommand({
        id: 'search-backlink-bullets',
        name: 'Search bullets linking to this note',
        icon: 'list-tree',
        callback: () => void searchBacklinkBullets(plugin),
    });
}
