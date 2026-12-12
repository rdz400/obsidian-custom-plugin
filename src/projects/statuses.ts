/**
 * The project statuses: domain knowledge, fixed here and described in
 * docs/domain/project.md, in Dutch like the notes. A new status is a change
 * here and in the domain docs together.
 *
 * The order of the list is the order everywhere: the picker of "Set project
 * status in frontmatter", the chips and cards of the project search, the
 * milestone search and the project manager.
 */
export interface ProjectStatus {
    /** The `status` frontmatter value, such as "actief". */
    value: string;
    /** The project is no longer running: setting the status sets `eind`, and the link pickers leave the project out. */
    closed: boolean;
    /** Lucide icon on the status pill. */
    icon: string;
    /** The project manager's key: the letter toggles the status's chip, Shift+the letter sets it. */
    letter: string;
}

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
    { value: 'actief', closed: false, icon: 'play', letter: 'a' },
    { value: 'backlog', closed: false, icon: 'list', letter: 's' },
    { value: 'wachten', closed: false, icon: 'clock', letter: 'd' },
    { value: 'misschien', closed: false, icon: 'help-circle', letter: 'f' },
    { value: 'klaar', closed: true, icon: 'check', letter: 'g' },
    { value: 'geannuleerd', closed: true, icon: 'x', letter: 'h' },
];

/** The open statuses, in order. */
export const OPEN_STATUSES: readonly ProjectStatus[] = PROJECT_STATUSES.filter((status) => !status.closed);

/** The status a frontmatter `status` value stands for, if it is one of the list. */
export function findStatus(status: unknown): ProjectStatus | undefined {
    if (typeof status !== 'string' || status.length === 0) return undefined;
    return PROJECT_STATUSES.find((s) => s.value === status);
}

/**
 * Whether a frontmatter `status` value leaves the project running; no status,
 * or one that isn't in the list, does too.
 */
export function isOpenStatus(status: unknown): boolean {
    return !findStatus(status)?.closed;
}

/** Sort rank for a status: its place in the list; unknown or missing ones sort last. */
export function statusRank(status: unknown): number {
    const found = findStatus(status);
    return found ? PROJECT_STATUSES.indexOf(found) : PROJECT_STATUSES.length;
}

/** A project's `status` and `eind` as the frontmatter holds them. */
export interface StatusFields {
    status: unknown;
    eind: unknown;
}

/** What to write: `eind` null leaves the key empty, as the template has it. */
export interface StatusWrite {
    status: string;
    eind: string | null;
}

/** A frontmatter value as text: a list joined with commas, nothing as ''. */
export function fieldText(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (Array.isArray(value)) return value.map(fieldText).join(', ');
    if (typeof value === 'string') return value.trim();
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return JSON.stringify(value);
}

/** Whether a frontmatter `eind` holds a date, or anything else than empty. */
export function hasEind(eind: unknown): boolean {
    return fieldText(eind).length > 0;
}

/**
 * What giving a project the status `to` writes, by the rule for `eind`
 * (docs/domain/project.md): an open status removes it; a closed one sets it
 * to `today`, unless the project was already closed with a date, which it
 * keeps. Undefined when the note already holds that, so nothing needs writing.
 */
export function statusChange(current: StatusFields, to: ProjectStatus, today: string): StatusWrite | undefined {
    let eind: string | null = null;
    if (to.closed) {
        const keep = !isOpenStatus(current.status) && hasEind(current.eind);
        eind = keep ? fieldText(current.eind) : today;
    }
    const same = current.status === to.value && (eind === null ? !hasEind(current.eind) : fieldText(current.eind) === eind);
    return same ? undefined : { status: to.value, eind };
}
