import type { App, Component, TAbstractFile } from 'obsidian';

import { isTaskNote } from '../../shared/tasknotes';
import type { ProjectSource } from '../projectlinks';
import { NO_PROJECTS, type ProjectLookup, type ProjectRef } from './projects';

/**
 * Project notes as the task manager sees them: which link goes to a
 * project, and drawing again when a project note changes. Both rest on the
 * ProjectSource of the projects feature; without it, no link is a project.
 */

/**
 * Which project a link goes to: through the metadata cache, to a note the
 * projects feature calls a project. Each call starts a memo of its own,
 * so a note that becomes a project or stops being one counts at the next
 * draw.
 */
export function projectLookup(app: App, source: ProjectSource | undefined): ProjectLookup {
    if (!source) return NO_PROJECTS;
    const memo = new Map<string, ProjectRef | undefined>();
    return (link, from) => {
        const id = `${from}\n${link}`;
        if (memo.has(id)) return memo.get(id);
        const file = app.metadataCache.getFirstLinkpathDest(link, from);
        const ref = file && source.isProject(file) ? { path: file.path, name: file.basename } : undefined;
        memo.set(id, ref);
        return ref;
    };
}

/**
 * Call `redraw` when a note that is a project, or that `linked` (the
 * project paths of the last drawn list) holds, changes or goes: whether a
 * link is a project is read from it (§4.5 W11). Task notes are left to the
 * store, and a rename reloads the whole list already.
 */
export function watchProjects(
    owner: Component,
    app: App,
    source: ProjectSource | undefined,
    taskFolder: () => string,
    linked: () => ReadonlySet<string>,
    redraw: () => void,
): void {
    if (!source) return;
    owner.registerEvent(
        app.metadataCache.on('changed', (file) => {
            if (isTaskNote(app, file, taskFolder())) return;
            if (linked().has(file.path) || source.isProject(file)) redraw();
        }),
    );
    owner.registerEvent(
        app.vault.on('delete', (file: TAbstractFile) => {
            if (linked().has(file.path)) redraw();
        }),
    );
}
