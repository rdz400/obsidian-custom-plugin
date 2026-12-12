import { fieldText, hasEind, type ProjectStatus, statusChange, type StatusWrite } from '../statuses';

/**
 * A status change on a note's frontmatter, as a plain object, and taking it
 * back. `processFrontMatter` hands the object over; no Obsidian here, so it
 * is tested.
 */

/** `status` and `eind` as they were, and whether the keys were there at all. */
interface Before {
    status: unknown;
    eind: unknown;
    hadStatus: boolean;
    hadEind: boolean;
}

/** What a status change wrote, and what was there before, for undo. */
export interface StatusEdit {
    before: Before;
    after: StatusWrite;
}

/**
 * Give the frontmatter `fm` the status `to`, with `eind` by the domain rule
 * (`statusChange`). Undefined, and `fm` left alone, when it already holds that.
 */
export function applyStatus(fm: Record<string, unknown>, to: ProjectStatus, today: string): StatusEdit | undefined {
    const after = statusChange({ status: fm.status, eind: fm.eind }, to, today);
    if (!after) return undefined;
    const before: Before = { status: fm.status, eind: fm.eind, hadStatus: 'status' in fm, hadEind: 'eind' in fm };
    fm.status = after.status;
    fm.eind = after.eind;
    return { before, after };
}

/** Whether `fm` still holds what `edit` wrote. */
export function stillWritten(fm: Record<string, unknown>, edit: StatusEdit): boolean {
    if (fm.status !== edit.after.status) return false;
    return edit.after.eind === null ? !hasEind(fm.eind) : fieldText(fm.eind) === edit.after.eind;
}

/**
 * Put `status` and `eind` back as they were before `edit`, keys that weren't
 * there removed again. False, and `fm` left alone, when the note no longer
 * holds what the edit wrote: something else changed it since.
 */
export function revertStatus(fm: Record<string, unknown>, edit: StatusEdit): boolean {
    if (!stillWritten(fm, edit)) return false;
    const { before } = edit;
    if (before.hadStatus) fm.status = before.status;
    else delete fm.status;
    if (before.hadEind) fm.eind = before.eind;
    else delete fm.eind;
    return true;
}
