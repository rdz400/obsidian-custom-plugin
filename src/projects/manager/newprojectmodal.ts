import { type App, Modal, Notice, Setting, type TFile } from 'obsidian';

import { newProjectContent, newProjectPath, PROJECT_FOLDER } from './newproject';

/**
 * Make a project called `title`: a note in 1-projecten, named by the naming
 * convention, with the template's frontmatter. Nothing is made, and a notice
 * says why, when the title has nothing to name it by or the note exists.
 */
export async function createProject(app: App, title: string): Promise<TFile | undefined> {
    const now = new Date();
    const path = newProjectPath(title, now);
    if (path === null) {
        new Notice('Give the project a name');
        return undefined;
    }
    if (app.vault.getAbstractFileByPath(path)) {
        new Notice(`${path} already exists`);
        return undefined;
    }
    if (!app.vault.getFolderByPath(PROJECT_FOLDER)) await app.vault.createFolder(PROJECT_FOLDER);
    const file = await app.vault.create(path, newProjectContent(now));
    new Notice(`Created ${file.basename}`);
    return file;
}

/**
 * Ask for a new project's name; Enter or **Create** makes it, Escape
 * cancels. Under the field, the note's name as it will be.
 */
export class NewProjectModal extends Modal {
    private title = '';

    constructor(
        app: App,
        private readonly created: (file: TFile) => void,
    ) {
        super(app);
    }

    onOpen(): void {
        this.titleEl.setText('New project');
        this.modalEl.addClass('ronald-new-project-modal');
        // On mobile, centred above the keyboard rather than behind it.
        this.containerEl.addClass('ronald-above-keyboard');
        const preview = createDiv({ cls: 'ronald-new-project-path' });
        const showPath = () => {
            const path = newProjectPath(this.title, new Date());
            preview.setText(path ?? '');
        };
        new Setting(this.contentEl).setName('Name').addText((text) => {
            text.setPlaceholder('Tuin opknappen').onChange((value) => {
                this.title = value;
                showPath();
            });
            text.inputEl.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' || event.isComposing) return;
                event.preventDefault();
                void this.create();
            });
            window.setTimeout(() => text.inputEl.focus());
        });
        this.contentEl.append(preview);
        new Setting(this.contentEl).addButton((button) =>
            button
                .setButtonText('Create')
                .setCta()
                .onClick(() => void this.create()),
        );
    }

    onClose(): void {
        this.contentEl.empty();
    }

    private async create(): Promise<void> {
        const file = await createProject(this.app, this.title);
        if (!file) return;
        this.close();
        this.created(file);
    }
}
