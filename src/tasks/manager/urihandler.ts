import type { Plugin } from 'obsidian';

import { parseValues } from '../../shared/uri';
import type { ManagerState } from './header';

/** The protocol action that opens the task manager. */
export const TASK_MANAGER_URI_ACTION = 'ronald-task-manager';

/** Parameters read by the task manager action. */
interface TaskManagerUriParams extends Record<string, string> {
    /** Text to put in the search field. */
    query: string;
    /** Comma-separated tag chips to switch on, e.g. `tags=prio,vandaag`. */
    tags: string;
    /** Comma-separated GTD note chips to switch on, e.g. `notes=today,inbox`. */
    notes: string;
    /** The heading name to filter on, e.g. `heading=Werk`. */
    heading: string;
}

/**
 * The filters a link asks for, or undefined for a link without any, which
 * leaves the view's own. A link with one filter sets all of them, the others
 * to empty, so it shows the same list whatever the view showed before.
 */
export function linkState(params: Partial<TaskManagerUriParams>): ManagerState | undefined {
    const { query, tags, notes, heading } = params;
    if ([query, tags, notes, heading].every((value) => value === undefined)) return undefined;
    return {
        query: query ?? '',
        tags: parseValues(tags),
        notes: parseValues(notes),
        heading: heading?.trim() ?? '',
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
