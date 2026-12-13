import type { TFile } from 'obsidian';

import type RonaldPlugin from '../../main';
import { taskManagerPlace } from '../manager';
import type { ProjectSource } from '../projectlinks';
import { newTask, type NewTaskPreset } from './modal';
import { registerNewTaskUriHandler } from './urihandler';

/**
 * "New task" (also a ribbon icon) and obsidian://ronald-new-task: a modal
 * that adds a task to the end of a GTD note, or under one of its headings,
 * with tags, a project link and an estimate. See the overview in
 * `tasks/index.ts`; docs/specs/newtask.md is the spec.
 *
 * Run from the task manager, the command and the ribbon icon start at the
 * place of the one task its commands would act on: its note, which gets a
 * chip of its own when it isn't a GTD note, and the heading above it. The
 * manager's `n` does the same.
 *
 * `projects` lists the projects a task can link to, and tells the project the
 * project manager is on, which the command and the ribbon icon fill in. The
 * tasks feature doesn't know what makes a project open, so main.ts passes it
 * in from projects/; without it the modal has no project field.
 *
 * The settings are read when the modal opens, so a tag or GTD note changed in
 * settings needs no reload.
 *
 * - modal.ts           the modal, and `newTask` that opens it
 * - taskline.ts        the task line it writes, and reading its fields
 * - places.ts          the notes it adds to, the heading a typed name stands
 *                      for, and which headings the heading field suggests
 * - headingfield.ts    the heading field
 * - findproject.ts     the project a typed name stands for
 * - fieldsuggest.ts    what the project and heading suggestions share
 * - projectsuggest.ts  the suggestions under the project field
 * - headingsuggest.ts  the suggestions under the heading field
 * - addtask.ts         writing the line to the note, at its end or under a heading
 * - urihandler.ts      obsidian://ronald-new-task
 */
export function registerNewTask(plugin: RonaldPlugin, projects?: ProjectSource): void {
    const open = (preset?: NewTaskPreset) =>
        newTask(plugin.app, plugin.settings, projects && (() => projects.open()), preset);
    // Run from the project manager, the project it is on is filled in; from
    // the task manager, the place of its task.
    const openHere = () => {
        const project = projects?.current();
        if (project) return open({ project: project.basename });
        const place = taskManagerPlace(plugin.app);
        open(place && { file: place.file, heading: place.heading });
    };

    plugin.addCommand({
        id: 'new-task',
        name: 'New task',
        icon: 'list-plus',
        callback: openHere,
    });

    plugin.addRibbonIcon('list-plus', 'New task', openHere);

    registerNewTaskUriHandler(plugin, open);
}

/**
 * Open "New task" with `project` already in its project field: what **New
 * task** on the project manager's floating bar does. main.ts passes it to
 * projects/.
 */
export function newTaskForProject(
    plugin: RonaldPlugin,
    projects?: () => TFile[],
): (project: TFile) => void {
    return (project) => newTask(plugin.app, plugin.settings, projects, { project: project.basename });
}
