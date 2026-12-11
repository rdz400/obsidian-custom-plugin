import { type App, Platform, type TFile } from 'obsidian';

import type { ProjectSource } from '../projectlinks';
import { headingName, type Narrowing, type NoteSnapshot, type TaskKey } from './cards';
import { headingChoices, projectChoices } from './choices';
import type { FilterHeader } from './header';
import { HeadingModal } from './headingmodal';
import { ProjectFilterModal } from './projectmodal';
import { projectName, type ProjectRef } from './projects';
import type { HeadingLine } from './render';

/** What the heading and project filters need of the view. */
export interface NarrowingView {
    readonly app: App;
    readonly header: FilterHeader;
    readonly list: { readonly el: HTMLElement };
    readonly projects: ProjectSource | undefined;
    /** Whether a task is being edited; clicks wait meanwhile. */
    editing(): boolean;
    snapshots(): NoteSnapshot[];
    tickedKeys(): Set<TaskKey>;
    narrowing(): Narrowing;
    openAt(file: TFile, line: number | undefined, newTab: boolean): void;
}

/**
 * Setting the heading and project filters: by picking one in a modal (`h`,
 * `P`), or by a click on a heading line or a project below a task. The
 * header holds the filters; these only set them.
 */

/** Ask which heading to filter on; "All headings" clears the filter. */
export function pickHeading(view: NarrowingView): void {
    const { header } = view;
    const choices = headingChoices(view.snapshots(), header.filter(), view.tickedKeys(), view.narrowing());
    const active = header.headingFilter !== undefined;
    new HeadingModal(view.app, choices, active, (heading) => header.setHeading(heading)).open();
}

/** Ask which project to filter on, or on the tasks without one; "All projects" clears the filter. */
export function pickProject(view: NarrowingView): void {
    const { header, projects } = view;
    if (!projects) return;
    const open = new Set(projects.active().map((file) => file.path));
    const choices = projectChoices(
        view.snapshots(),
        header.filter(),
        view.tickedKeys(),
        view.narrowing(),
        (ref) => open.has(ref.path),
    );
    const active = header.projectFilter !== undefined;
    new ProjectFilterModal(view.app, choices, active, (filter) => header.setProject(filter)).open();
}

/**
 * A click on a heading line filters on it, or clears the filter when it
 * is the heading filtered on; Mod+click opens the note there.
 */
export function headingClicked(view: NarrowingView, heading: HeadingLine, event: MouseEvent): void {
    if (view.editing()) return;
    if (!Platform.isMobile && (event.metaKey || event.ctrlKey)) {
        return view.openAt(heading.file, heading.line, false);
    }
    const active = view.header.headingFilter;
    const same = active !== undefined && headingName(active) === headingName(heading.text);
    view.header.setHeading(same ? undefined : heading.text);
    view.list.el.focus();
}

/**
 * A click on a project below a task filters on it, or clears the filter
 * when it is the project filtered on; Mod+click opens the project.
 */
export function projectClicked(view: NarrowingView, project: ProjectRef, event: MouseEvent): void {
    if (view.editing()) return;
    if (!Platform.isMobile && (event.metaKey || event.ctrlKey)) {
        const file = view.app.vault.getFileByPath(project.path);
        if (file) view.openAt(file, undefined, false);
        return;
    }
    const active = view.header.projectFilter;
    const same = active?.kind === 'project' && projectName(active.name) === projectName(project.name);
    view.header.setProject(same ? undefined : { kind: 'project', name: project.name });
    if (!Platform.isMobile) view.list.el.focus();
}
