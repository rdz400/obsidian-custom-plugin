import { App, ButtonComponent, Keymap, Modal, Notice, Platform, TFile } from 'obsidian';

import { FilterBar, type FilterChip } from '../../shared/ui/filterbar';
import { cancelDeadKey } from '../deadkey';
import { isLevel, type Level, LEVELS, withOneLevel } from '../levels';
import { GTD_NOTES, type GtdNote } from '../gtdnotes';
import type { TaskSettings } from '../settings';
import { addTaskLine } from './addtask';
import { findProject } from './findproject';
import { ProjectSuggest } from './projectsuggest';
import { parseEstimate, parseTags, taskLine } from './taskline';

/** What the modal starts with, from a link; every field is optional. */
export interface NewTaskPreset {
    text?: string;
    /** The GTD note to add to; inbox when not given. */
    note?: GtdNote['id'];
    /** Tags to switch on: a chip where there is one, the free field otherwise. */
    tags?: readonly string[];
    /** The project's name, as typed in the project field. */
    project?: string;
    /** The estimate in minutes, as typed in the estimate field. */
    estimate?: string;
}

/** The GTD note picked when the modal opens without one. */
const DEFAULT_NOTE: GtdNote['id'] = 'inbox';

/**
 * Open the "New task" modal, unless no GTD note is set to add to.
 *
 * `projects` lists the projects a task can link to; without it the modal has
 * no project field. It is read once, when the modal opens.
 */
export function newTask(
    app: App,
    settings: TaskSettings,
    projects?: () => TFile[],
    preset: NewTaskPreset = {},
): void {
    const notes = GTD_NOTES.filter((note) => app.vault.getFileByPath(settings[note.key]));
    if (notes.length === 0) {
        new Notice('Set the today, overview, inbox or someday note in settings first');
        return;
    }
    new NewTaskModal(app, settings, notes, projects?.(), preset).open();
}

/**
 * Add a task to the end of a GTD note.
 *
 * The task's text comes first, with the buttons on its row: on a phone the
 * keyboard covers the lower half of the screen, and the OS only keeps the
 * focused field in view (see the time record modal). Under it are the GTD
 * notes, the levels, the tag chips of the task search, and fields for other
 * tags, a project and an estimate.
 *
 * Enter adds the task and closes the modal; Mod+Enter, or the plus button,
 * adds it and clears the text for the next one, keeping the note, tags and
 * project. Alt+A/S/D/F picks the GTD note, the letters of "Switch to GTD
 * note"; Alt+Q/W/E picks a level, or takes it off again; Mod+1…9 toggles a
 * tag chip, as in the task search; Alt+P goes to the project field with the
 * projects listed.
 */
class NewTaskModal extends Modal {
    private note: GtdNote;
    private readonly noteEls = new Map<GtdNote['id'], HTMLElement>();
    /** The level picked, if any: at most one. */
    private level: Level | undefined;
    private readonly levelEls = new Map<Level, HTMLElement>();
    private readonly tagChips: FilterChip[];
    private readonly tagBar: FilterBar;
    private textInput!: HTMLInputElement;
    private tagsInput!: HTMLInputElement;
    private projectInput: HTMLInputElement | undefined;
    private projectSuggest: ProjectSuggest | undefined;
    /** A project was just picked with Enter, which adds the task already. */
    private justPicked = false;
    private estimateInput!: HTMLInputElement;
    /** Set while a task is being written, so a second Enter doesn't add it twice. */
    private busy = false;

    constructor(
        app: App,
        private readonly settings: TaskSettings,
        private readonly notes: readonly GtdNote[],
        private readonly projects: readonly TFile[] | undefined,
        private readonly preset: NewTaskPreset,
    ) {
        super(app);
        this.note =
            notes.find((note) => note.id === preset.note) ??
            notes.find((note) => note.id === DEFAULT_NOTE) ??
            notes[0]!;
        this.tagChips = settings.taskFilterTags.filter((chip) => chip.value.length > 0);
        this.tagBar = new FilterBar({ chips: this.tagChips, onChange: () => {} });
    }

    onOpen(): void {
        const { contentEl } = this;
        this.modalEl.addClass('ronald-new-task-modal');
        // On mobile, centred above the keyboard rather than behind it.
        this.containerEl.addClass('ronald-above-keyboard');
        this.setTitle('New task');

        this.renderTextRow(contentEl.createDiv({ cls: 'ronald-new-task-row' }));
        this.renderNotes(contentEl.createDiv({ cls: 'ronald-task-filters ronald-new-task-notes' }));
        this.renderLevels(contentEl.createDiv({ cls: 'ronald-task-filters ronald-new-task-levels' }));
        contentEl.appendChild(this.tagBar.el);
        keepFocus(this.tagBar.el);
        this.renderFields(contentEl.createDiv({ cls: 'ronald-new-task-row' }));
        if (!Platform.isMobile) this.renderHint(contentEl);

        this.applyPreset();
        this.registerKeys();

        // Focus after the modal has painted, or the open animation steals it.
        window.setTimeout(() => {
            this.textInput.focus();
            const end = this.textInput.value.length;
            this.textInput.setSelectionRange(end, end);
        }, 0);
    }

    onClose(): void {
        this.contentEl.empty();
    }

    private renderTextRow(row: HTMLElement): void {
        this.textInput = row.createEl('input', {
            type: 'text',
            cls: 'ronald-new-task-text',
            attr: { placeholder: 'What needs doing?', enterkeyhint: 'done' },
        });
        this.submitOnEnter(this.textInput);

        const mod = Platform.isMacOS ? 'Cmd' : 'Ctrl';
        const again = new ButtonComponent(row)
            .setIcon('list-plus')
            .setTooltip(`Add and start the next one (${mod}+Enter)`)
            .onClick(() => void this.submit(true));
        keepFocus(again.buttonEl);

        const add = new ButtonComponent(row)
            .setButtonText('Add')
            .setCta()
            .onClick(() => void this.submit(false));
        keepFocus(add.buttonEl);
    }

    /**
     * One chip per GTD note that is set, styled like the GTD chips of the task
     * search; exactly one is on.
     */
    private renderNotes(row: HTMLElement): void {
        const alt = Platform.isMacOS ? 'Option' : 'Alt';
        for (const note of this.notes) {
            const chip = row.createSpan({
                cls: 'ronald-task-filter ronald-task-filter-type-gtd',
                text: note.name,
                attr: {
                    'data-value': note.id,
                    'aria-keyshortcuts': `${alt}+${note.letter.toUpperCase()}`,
                    title: `${alt}+${note.letter.toUpperCase()}`,
                },
            });
            chip.addEventListener('click', () => this.selectNote(note));
            this.noteEls.set(note.id, chip);
        }
        keepFocus(row);
        this.selectNote(this.note);
    }

    /**
     * One chip per level, styled as the tag it adds; at most one is on, and
     * picking the one that is on takes it off.
     */
    private renderLevels(row: HTMLElement): void {
        const alt = Platform.isMacOS ? 'Option' : 'Alt';
        for (const { tag, letter } of LEVELS) {
            const key = `${alt}+${letter.toUpperCase()}`;
            const chip = row.createSpan({
                cls: 'ronald-task-filter ronald-task-filter-type-level',
                attr: { 'data-value': tag, 'data-tag': tag, 'aria-keyshortcuts': key, title: key },
            });
            chip.createSpan({ cls: 'ronald-task-filter-label', text: `#${tag}` });
            chip.addEventListener('click', () => this.pickLevel(tag));
            this.levelEls.set(tag, chip);
        }
        keepFocus(row);
    }

    /** Pick `level`, or take it off when it is the one picked. */
    private pickLevel(level: Level): void {
        this.level = this.level === level ? undefined : level;
        for (const [tag, el] of this.levelEls) el.toggleClass('is-active', tag === this.level);
    }

    private renderFields(row: HTMLElement): void {
        this.tagsInput = row.createEl('input', {
            type: 'text',
            cls: 'ronald-new-task-tags',
            attr: { placeholder: 'Other tags', autocapitalize: 'off', enterkeyhint: 'done' },
        });
        this.submitOnEnter(this.tagsInput);

        if (this.projects) {
            this.projectInput = row.createEl('input', {
                type: 'text',
                cls: 'ronald-new-task-project',
                attr: { placeholder: 'Project', enterkeyhint: 'done' },
            });
            this.projectSuggest = new ProjectSuggest(
                this.app,
                this.projectInput,
                this.projects,
                (event) => this.projectPicked(event),
                () => void this.submit(true),
            );
            this.submitProjectOnEnter(this.projectInput, this.projectSuggest);
        }

        this.estimateInput = row.createEl('input', {
            type: 'text',
            cls: 'ronald-new-task-estimate',
            attr: { placeholder: 'Min', inputmode: 'numeric', enterkeyhint: 'done' },
        });
        this.submitOnEnter(this.estimateInput);
    }

    private renderHint(contentEl: HTMLElement): void {
        const mod = Platform.isMacOS ? 'Cmd' : 'Ctrl';
        const alt = Platform.isMacOS ? 'Option' : 'Alt';
        const letters = this.notes.map((note) => note.letter.toUpperCase()).join('/');
        contentEl.createDiv({
            cls: 'ronald-new-task-hint',
            text: `${alt}+${letters} note · ${alt}+Q/W/E level · ${mod}+1–9 tag${this.projectInput ? ` · ${alt}+P project` : ''} · ${mod}+Enter add another`,
        });
    }

    private applyPreset(): void {
        const { text, tags, project, estimate } = this.preset;
        if (text) this.textInput.value = text;
        const others: string[] = [];
        for (const tag of tags ?? []) {
            if (isLevel(tag)) {
                if (this.level === undefined) this.pickLevel(tag);
            } else if (this.tagChips.some((chip) => chip.value === tag)) {
                if (!this.tagBar.activeValues.has(tag)) this.tagBar.toggle(tag);
            } else {
                others.push(tag);
            }
        }
        this.tagsInput.value = others.join(' ');
        if (project && this.projectInput) this.projectInput.value = project;
        if (estimate) this.estimateInput.value = estimate;
    }

    /**
     * Mod+digit for the tag chips, Alt+A/S/D/F for the GTD notes, Alt+Q/W/E
     * for the levels and Alt+P for the project field, wherever focus is. Listened for in the capture phase so Obsidian's own Mod+digit
     * (switch tab, off macOS) never sees them.
     *
     * The letter is read off `code`: on macOS Option+A arrives as "å".
     */
    private registerKeys(): void {
        this.modalEl.addEventListener(
            'keydown',
            (event) => {
                const note = this.noteForKey(event);
                const level = this.levelForKey(event);
                if (note) this.selectNote(note);
                else if (level) this.pickLevel(level);
                else if (this.isProjectKey(event)) this.goToProject();
                else if (!this.tagBar.handleKeyDown(event)) return;
                event.preventDefault();
                event.stopPropagation();
                // Option+E on macOS would leave an accent in the field.
                cancelDeadKey(event);
            },
            { capture: true },
        );
    }

    private noteForKey(event: KeyboardEvent): GtdNote | undefined {
        if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return undefined;
        return this.notes.find((note) => event.code === `Key${note.letter.toUpperCase()}`);
    }

    private levelForKey(event: KeyboardEvent): Level | undefined {
        if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return undefined;
        return LEVELS.find((level) => event.code === `Key${level.letter.toUpperCase()}`)?.tag;
    }

    private isProjectKey(event: KeyboardEvent): boolean {
        if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
        return this.projectInput !== undefined && event.code === 'KeyP';
    }

    /**
     * To the project field, its text selected so typing replaces it, with the
     * suggestions open: every open project, or those matching what is there.
     */
    private goToProject(): void {
        if (!this.projectInput) return;
        this.projectInput.focus();
        this.projectInput.select();
        this.projectSuggest?.show();
    }

    private selectNote(note: GtdNote): void {
        this.note = note;
        for (const [id, el] of this.noteEls) el.toggleClass('is-active', id === note.id);
    }

    /** Enter adds the task and closes; Mod+Enter adds it and starts the next. */
    private submitOnEnter(input: HTMLInputElement): void {
        input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' || event.isComposing) return;
            event.preventDefault();
            void this.submit(Keymap.isModifier(event, 'Mod'));
        });
    }

    /**
     * Enter in the project field adds the task, as in the other fields. While
     * the suggestions are open the press is theirs: Enter picks one, and
     * `projectPicked` adds the task then, so one Enter does both; Mod+Enter
     * closes them and adds the task with the name as typed, which
     * `findProject` also finds by part of it.
     */
    private submitProjectOnEnter(input: HTMLInputElement, suggest: ProjectSuggest): void {
        input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' || event.isComposing) return;
            // Obsidian may have let the suggestions pick, and close, first.
            if (suggest.isShown || this.justPicked) return;
            event.preventDefault();
            void this.submit(Keymap.isModifier(event, 'Mod'));
        });
    }

    /**
     * A project was picked: with Enter (Mod+Enter) the task is added at once,
     * as Enter does in the other fields; with a click or tap the cursor goes
     * back to the text.
     */
    private projectPicked(event: MouseEvent | KeyboardEvent): void {
        if (!(event instanceof KeyboardEvent) || event.key !== 'Enter') {
            this.textInput.focus();
            return;
        }
        // The same key press can still reach the field's own listener.
        this.justPicked = true;
        window.setTimeout(() => (this.justPicked = false));
        void this.submit(Keymap.isModifier(event, 'Mod'));
    }

    /**
     * Add the task to the chosen GTD note. With `again`, the modal stays open
     * with the text and estimate cleared; the note, tags and project stay, as
     * the next task often shares them.
     */
    private async submit(again: boolean): Promise<void> {
        if (this.busy) return;
        const text = this.textInput.value.trim();
        if (text.length === 0) {
            this.textInput.focus();
            return;
        }

        const estimate = parseEstimate(this.estimateInput.value);
        if (estimate === null) {
            new Notice('Give the estimate in whole minutes, such as 20');
            this.estimateInput.focus();
            return;
        }

        const file = this.app.vault.getFileByPath(this.settings[this.note.key]);
        if (!file) {
            new Notice(`The ${this.note.name} note is gone; set it in settings`);
            return;
        }

        let projectLink: string | undefined;
        const projectName = this.projectInput?.value.trim() ?? '';
        if (projectName.length > 0) {
            const project = findProject(this.projects ?? [], projectName);
            if (!project) {
                new Notice(`No open project "${projectName}"`);
                this.projectInput?.focus();
                return;
            }
            projectLink = this.app.fileManager.generateMarkdownLink(project, file.path);
        }

        // The level first, then the chips in their own order, so the tags read
        // the same way every time; a level typed as well gives way to it.
        const active = this.tagBar.activeValues;
        const tags = withOneLevel([
            ...(this.level ? [this.level] : []),
            ...this.tagChips.filter((chip) => active.has(chip.value)).map((chip) => chip.value),
            ...parseTags(this.tagsInput.value),
        ]);

        // Cleared before writing rather than after, so the next task can be
        // typed straight away without the write wiping it; put back if the
        // write fails and nothing new was typed meanwhile.
        const typedEstimate = this.estimateInput.value;
        if (again) {
            this.textInput.value = '';
            this.estimateInput.value = '';
            this.textInput.focus();
        }

        this.busy = true;
        const line = taskLine({ text, tags, projectLink, estimate });
        const added = await addTaskLine(this.app, file, this.note.name, line);
        this.busy = false;

        if (!added) {
            if (again && this.textInput.value.length === 0) {
                this.textInput.value = text;
                this.estimateInput.value = typedEstimate;
            }
            return;
        }
        if (!again) this.close();
    }
}

/**
 * Keep the focused field focused when `el` is pressed. Otherwise the press
 * blurs it first; on a phone the keyboard then slides away and the layout
 * shifts under the finger before the click lands.
 */
function keepFocus(el: HTMLElement): void {
    el.addEventListener('mousedown', (event) => event.preventDefault());
}
