import type { Plugin } from 'obsidian';

import { parseValues } from '../../shared/uri';
import { splitLevels } from '../levels';
import type { ManagerState } from './header';

/** The protocol action that opens the task manager. */
export const TASK_MANAGER_URI_ACTION = 'ronald-task-manager';

/** Parameters read by the task manager action. */
interface TaskManagerUriParams extends Record<string, string> {
    /** Text to put in the search field. */
    query: string;
    /**
     * Comma-separated tag chips to switch on, e.g. `tags=thuis,p0`; a level
     * (`p0`, `p1`, `p2`) switches on its chip in the level row.
     */
    tags: string;
    /** Comma-separated GTD note chips to switch on, e.g. `notes=today,inbox`. */
    notes: string;
    /** The heading name to filter on, e.g. `heading=Werk`. */
    heading: string;
    /** The project to filter on by name, e.g. `project=2612-verbouwing`; `-` for the tasks without one. */
    project: string;
}

/**
 * The filters a link asks for, or undefined for a link without any, which
 * leaves the view's own. A link with one filter sets all of them, the others
 * to empty, so it shows the same list whatever the view showed before.
 */
export function linkState(params: Partial<TaskManagerUriParams>): ManagerState | undefined {
    const { query, tags, notes, heading, project } = params;
    if ([query, tags, notes, heading, project].every((value) => value === undefined)) return undefined;
    const chips = splitLevels(parseValues(tags));
    return {
        query: query ?? '',
        tags: chips.tags,
        notes: parseValues(notes),
        levels: chips.levels,
        heading: heading?.trim() ?? '',
        project: project?.trim() ?? '',
    };
}

/**
 * Register `obsidian://ronald-task-manager` for the lifetime of the plugin.
 *
 * Every parameter is optional: the bare URI does what the command does.
 * `registerObsidianProtocolHandler` unregisters on unload, so nothing extra
 * is needed in `onunload`.
 */
export function registerTaskManagerUriHandler(
    plugin: Plugin,
    open: (state: ManagerState | undefined) => void,
): void {
    plugin.registerObsidianProtocolHandler(TASK_MANAGER_URI_ACTION, (params) => {
        open(linkState(params));
    });
}
