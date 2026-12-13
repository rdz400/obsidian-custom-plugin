import type { ListItemCache } from 'obsidian';

import { subtreeEnd } from '../../shared/bullets';
import { bodyStart, removeLinks } from '../../shared/linkspans';
import { isClosedMarker, listLines } from '../../shared/taskline';
import { openTaskMarkdown } from '../projecttasks';

/** A hierarchy of open tasks in a task note that belong to a project. */
export interface OpenTaskHierarchy {
    /** Where its highest task is. */
    line: number;
    /** The hierarchy without its finished tasks and the project's links, moved left. */
    markdown: string;
}

/**
 * The open tasks in one task note that belong to a project, as the
 * project manager's Shift+T shows them: each highest one, an open task that
 * belongs to the project with no such task above it, with what hangs under
 * it. A task belongs through a link on its own line or on a list item above
 * it, as the open-task count has it (`listLines`). `isProject` tells whether
 * a link target goes to the project.
 *
 * Finished tasks are left out with all that hangs under them, and so are the
 * links to the project, which the modal needn't repeat; a line that is
 * nothing but such links keeps them, so no task is left empty.
 */
export function openTaskHierarchies(
    lines: string[],
    listItems: ListItemCache[],
    isProject: (target: string) => boolean,
): OpenTaskHierarchy[] {
    const belongs = new Set(
        listLines(listItems, lines)
            .filter(({ marker, links }) => marker !== undefined && !isClosedMarker(marker) && links.some(isProject))
            .map(({ line }) => line),
    );

    const hierarchies: OpenTaskHierarchy[] = [];
    // What hangs under a hierarchy follows it directly, so a task up to its
    // last line is already in it.
    let shownUntil = -1;
    listItems.forEach((item, index) => {
        const line = item.position.start.line;
        if (line <= shownUntil || !belongs.has(line)) return;
        const range = { line, endLine: subtreeEnd(listItems, index) };
        shownUntil = range.endLine;
        const stripped = lines.map((text, at) => (at < range.line || at > range.endLine ? text : withoutLinks(text, isProject)));
        hierarchies.push({ line, markdown: openTaskMarkdown(stripped, listItems, range, isClosedMarker) });
    });
    return hierarchies;
}

/** `text` without its links to the project, unless nothing else would be left. */
function withoutLinks(text: string, isProject: (target: string) => boolean): string {
    const stripped = removeLinks(text, isProject);
    return stripped.slice(bodyStart(stripped)).trim() === '' ? text : stripped;
}
