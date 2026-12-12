import type { App, TFile } from 'obsidian';

import { templateMatcher } from '../shared/vault';

/** The frontmatter `type` of a project note. */
export const PROJECT_TYPE = 'project';

/**
 * A test for whether a note is a project: `type: project` in its frontmatter,
 * in whatever folder, except the project template (docs/domain/project.md).
 * Open or closed alike; `openProjects` narrows to the open ones.
 *
 * Returns the test rather than taking a file, so a pass over the whole vault
 * looks the templates folder up once.
 */
export function projectNoteMatcher(app: App): (file: TFile) => boolean {
    const isTemplate = templateMatcher(app);
    return (file) =>
        !isTemplate(file) && app.metadataCache.getFileCache(file)?.frontmatter?.type === PROJECT_TYPE;
}
