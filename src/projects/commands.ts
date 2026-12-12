import { App, MarkdownView, Notice, TFile, WorkspaceLeaf } from 'obsidian';

import { formatDate } from '../shared/date';
import { NoteSuggestModal, StringSuggestModal } from '../shared/ui/modals';
import { projectNoteMatcher } from './projectnote';
import { isOpenStatus, PROJECT_STATUSES, statusChange } from './statuses';

/** The base listing the projects, opened by "Open projecten". */
const PROJECTS_BASE = '0-werkruimte/bases/projecten.base';

/**
 * Open the projects base: reveal the tab already showing it, or open it in the
 * most recent tab of the main area.
 */
export async function openProjectsBase(app: App): Promise<void> {
    const projecten = app.vault.getFileByPath(PROJECTS_BASE);
    if (!projecten) {
        new Notice('Note "projecten" not found');
        return;
    }

    let existing: WorkspaceLeaf | null = null;
    app.workspace.iterateAllLeaves((leaf) => {
        const file = (leaf.view as { file?: TFile }).file;
        if (file?.path === projecten.path) {
            existing = leaf;
        }
    });
    if (existing) {
        await app.workspace.revealLeaf(existing);
        return;
    }

    const leaf =
        app.workspace.getMostRecentLeaf(app.workspace.rootSplit) ?? app.workspace.getLeaf(false);
    await leaf.openFile(projecten);
}

/** Move every note in "0-inbox" whose frontmatter `type` is "project" into "1-projecten". */
export async function moveProjectNotesToFolder(app: App): Promise<void> {
    const sourceFolder = '0-inbox';
    const targetFolder = '1-projecten';

    if (!app.vault.getFolderByPath(targetFolder)) {
        await app.vault.createFolder(targetFolder);
    }

    const isProject = projectNoteMatcher(app);
    const files = app.vault
        .getMarkdownFiles()
        .filter((file) => file.path.startsWith(`${sourceFolder}/`) && isProject(file));

    let moved = 0;
    for (const file of files) {
        const dest = `${targetFolder}/${file.name}`;
        if (app.vault.getAbstractFileByPath(dest)) {
            new Notice(`Skipped "${file.name}": already exists in ${targetFolder}`);
            continue;
        }
        await app.fileManager.renameFile(file, dest);
        moved++;
    }

    new Notice(`Moved ${moved} note(s) to ${targetFolder}`);
}

/**
 * The notes of the projects that are still running: `type: project` with a
 * status that doesn't close them, leaving out the project template. These are
 * what "Add project to frontmatter" and the tasks' "New task" modal offer.
 */
export function openProjects(app: App): TFile[] {
    const isProject = projectNoteMatcher(app);
    return app.vault
        .getMarkdownFiles()
        .filter(
            (file) =>
                isProject(file) &&
                isOpenStatus(app.metadataCache.getFileCache(file)?.frontmatter?.status),
        );
}

/**
 * Pick an open project via a fuzzy-search modal and append a link to it to the
 * active note's `project` frontmatter list.
 */
export function addProjectToFrontmatter(app: App): void {
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file) {
        new Notice('No active note');
        return;
    }
    const file = view.file;

    const projects = openProjects(app);

    new NoteSuggestModal(
        app,
        (project: TFile) => {
            const link = app.fileManager.generateMarkdownLink(project, file.path);
            app.fileManager.processFrontMatter(file, (fm) => {
                const current = fm.project;
                const list = Array.isArray(current)
                    ? current
                    : current != null
                        ? [current]
                        : [];
                if (!list.includes(link)) list.push(link);
                fm.project = list;
            });
            new Notice(`Added project ${project.basename}`);
        },
        projects,
    ).open();
}

/**
 * Pick a project status via a modal and set it as the active note's `status`
 * frontmatter field, with `eind` by the domain rule (`statusChange`).
 */
export function setStatusInFrontmatter(app: App): void {
    const view = app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file) {
        new Notice('No active note');
        return;
    }
    const file = view.file;

    new StringSuggestModal(app, PROJECT_STATUSES.map((s) => s.value), (value: string) => {
        const status = PROJECT_STATUSES.find((s) => s.value === value);
        if (!status) return;
        const today = formatDate(new Date(), 'YYYY-MM-DD');
        void app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
            const write = statusChange({ status: fm.status, eind: fm.eind }, status, today);
            if (!write) return;
            fm.status = write.status;
            fm.eind = write.eind;
        });
        new Notice(`Set status to ${value}`);
    }).open();
}
