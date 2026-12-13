import { formatDate } from '../../shared/date';

/**
 * A new project's note: where it goes, its name and its frontmatter, as the
 * project template has it. No Obsidian here, so it is tested; creating the
 * note is in newprojectmodal.ts.
 */

/** Where new projects go (docs/domain/project.md: the folder carries no meaning). */
export const PROJECT_FOLDER = '1-projecten';

/** The status a new project starts with. */
export const NEW_PROJECT_STATUS = 'backlog';

/**
 * Characters a note's name can't hold: those file systems refuse (on the
 * phone too), and those that break a link to it (`#`, `^`, `[`, `]`, `|`).
 */
const NOT_IN_NAME = /[\\/:*?"<>|#^[\]]/g;

/**
 * The note's path for a project called `title`: the name as typed, without
 * the characters a note's name can't hold, spaces collapsed. Null when
 * nothing is left to name it by.
 */
export function newProjectPath(title: string): string | null {
    const name = title
        .replace(NOT_IN_NAME, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^\.+/, '');
    return name === '' ? null : `${PROJECT_FOLDER}/${name}.md`;
}

/** The note's content: the template's frontmatter, `datum` filled in, the rest empty. No body. */
export function newProjectContent(date: Date): string {
    return [
        '---',
        `datum: ${formatDate(date, 'YYYY-MM-DD')}`,
        'type: project',
        'links:',
        'gebieden:',
        `status: ${NEW_PROJECT_STATUS}`,
        'tags:',
        'eind:',
        'herinnering:',
        '---',
        '',
    ].join('\n');
}
