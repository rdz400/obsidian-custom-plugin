import { App, ButtonComponent, Keymap, Modal, Notice, Platform, TFile } from 'obsidian';

import { FilterBar, type FilterChip } from '../../shared/ui/filterbar';
import { cancelDeadKey } from '../deadkey';
import { isLevel, type Level, LEVELS, withOneLevel } from '../levels';
import { GTD_NOTES, type GtdNote } from '../gtdnotes';
import { headingsOf, type NoteHeading } from '../manager/cards';
import type { TaskSettings } from '../settings';
import { addTaskLine } from './addtask';
import type { Suggestions } from './fieldsuggest';
import { findProject } from './findproject';
import { HeadingField } from './headingfield';
import type { Place } from './places';
import { ProjectSuggest } from './projectsuggest';
import { parseEstimate, parseTags, taskLine } from './taskline';

/** What the modal starts with, from a link; every field is optional. */
export interface NewTaskPreset {
    text?: string;
    /** The GTD note to add to; inbox when not given. */
    note?: GtdNote['id'];
    /**
     * A task note to add to, over `note`: where the task manager's task is.
     * One that isn't a GTD note gets a chip of its own.
     */
    file?: TFile;
    /** The heading to add under: as picked, with its line, or a name as typed. */
    heading?: NoteHeading | string;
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
 * no project field. It is read once, when the modal opens, as are the notes'
 * headings.
 */
export function newTask(
    app: App,
    settings: TaskSettings,
    projects?: () => TFile[],
    preset: NewTaskPreset = {},
): void {
    const places = placesOf(app, settings, preset.file);
    if (!places.some((place) => place.letter !== undefined)) {
        new Notice('Set the today, overview, inbox or someday note in settings first');
        return;
    }
    new NewTaskModal(app, settings, places, projects?.(), preset).open();
}

/** The GTD notes that are set, then `file` when it is another note. */
function placesOf(app: App, settings: TaskSettings, file: TFile | undefined): Place[] {
    const headings = (note: TFile) => headingsOf(app.metadataCache.getFileCache(note) ?? {});
    const places: Place[] = GTD_NOTES.flatMap((note) => {
        const found = app.vault.getFileByPath(settings[note.key]);
        return found
            ? [{ id: note.id, name: note.name, letter: note.letter, file: found, headings: headings(found) }]
            : [];
    });
    if (file && !places.some((place) => place.file === file) && app.vault.getFileByPath(file.path) === file) {
        places.push({ id: file.path, name: file.basename, file, headings: headings(file) });
    }
    return places;
}

/**
 * Add a task to the end of a GTD note, or of a heading's section in it.
 *
 * The task's text comes first, with the buttons on its row: on a phone the
 * keyboard covers the lower half of the screen, and the OS only keeps the
 * focused field in view (see the time record modal). Under it are the GTD
 * notes with the heading field, the levels, the tag chips of the task search,
 * and fields for other tags, a project and an estimate. A note picked empties
 * the heading field; a heading picked in another note picks that note.
 *
 * Enter adds the task and closes the modal; Mod+Enter, or the plus button,
 * adds it and clears the text for the next one, keeping the note, tags and
 * project. Alt+A/S/D/F picks the GTD note, the letters of "Switch to GTD
 * note"; Alt+Q/W/E picks a level, or takes it off again; Mod+1…9 toggles a
 * tag chip, as in the task search; Alt+H and Alt+P go to the heading and the
 * project field with the suggestions listed.
 */
class NewTaskModal extends Modal {
    private place: Place;
    private readonly noteEls = new Map<string, HTMLElement>();
    private heading!: HeadingField;
    /** The level picked, if any: at most one. */
    private level: Level | undefined;
    private readonly levelEls = new Map<Level, HTMLElement>();
    private readonly tagChips: FilterChip[];
    private readonly tagBar: FilterBar;
    private textInput!: HTMLInputElement;
    private tagsInput!: HTMLInputElement;
    private projectInput: HTMLInputElement | undefined;
    private projectSuggest: ProjectSuggest | undefined;
    /** A heading or project was just picked with Enter, which adds the task already. */
    private justPicked = false;
    private estimateInput!: HTMLInputElement;
    /** Set while a task is being written, so a second Enter doesn't add it twice. */
    private busy = false;

    constructor(
        app: App,
        settings: TaskSettings,
        private readonly places: readonly Place[],
        private readonly projects: readonly TFile[] | undefined,
        private readonly preset: NewTaskPreset,
    ) {
        super(app);
        this.place =
            places.find((place) => preset.file !== undefined && place.file === preset.file) ??
            places.find((place) => place.id === preset.note) ??
            places.find((place) => place.id === DEFAULT_NOTE) ??
            places[0]!;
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
        this.renderPlace(contentEl.createDiv({ cls: 'ronald-new-task-place' }));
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
     * search, and one for another task note the modal was opened on; exactly
     * one is on. After them, the heading field.
     */
    private renderPlace(row: HTMLElement): void {
        const chips = row.createDiv({ cls: 'ronald-task-filters ronald-new-task-notes' });
        const alt = Platform.isMacOS ? 'Option' : 'Alt';
        for (const place of this.places) {
            const key = place.letter && `${alt}+${place.letter.toUpperCase()}`;
            const chip = chips.createSpan({
                cls: 'ronald-task-filter ronald-task-filter-type-gtd',
                text: place.name,
                attr: key
                    ? { 'data-value': place.id, 'aria-keyshortcuts': key, title: key }
                    : { 'data-value': place.id, title: place.file.path },
            });
            chip.addEventListener('click', () => this.selectPlace(place));
            this.noteEls.set(place.id, chip);
        }
        keepFocus(chips);
        this.markPlace();

        this.heading = new HeadingField(
            this.app,
            row,
            this.places,
            () => this.place,
            (place) => {
                if (place !== this.place) this.selectPlace(place);
            },
            (event) => this.suggestionPicked(event),
            () => void this.submit(true),
        );
        this.submitOnEnter(this.heading.inputEl, this.heading.suggest);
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
                (event) => this.suggestionPicked(event),
                () => void this.submit(true),
            );
            this.submitOnEnter(this.projectInput, this.projectSuggest);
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
        const letters = this.places.flatMap((place) => place.letter?.toUpperCase() ?? []).join('/');
        contentEl.createDiv({
            cls: 'ronald-new-task-hint',
            text: `${alt}+${letters} note · ${alt}+H heading · ${alt}+Q/W/E level · ${mod}+1–9 tag${this.projectInput ? ` · ${alt}+P project` : ''} · ${mod}+Enter add another`,
        });
    }

    private applyPreset(): void {
        const { text, heading, tags, project, estimate } = this.preset;
        if (text) this.textInput.value = text;
        if (heading) this.heading.set(heading);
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
     * for the levels, Alt+H for the heading field and Alt+P for the project
     * field, wherever focus is. Listened for in the capture phase so
     * Obsidian's own Mod+digit (switch tab, off macOS) never sees them.
     *
     * The letter is read off `code`: on macOS Option+A arrives as "å".
     */
    private registerKeys(): void {
        this.modalEl.addEventListener(
            'keydown',
            (event) => {
                const place = this.placeForKey(event);
                const level = this.levelForKey(event);
                const field = this.fieldForKey(event);
                if (place) this.selectPlace(place);
                else if (level) this.pickLevel(level);
                else if (field) goTo(field.input, field.suggest);
                else if (!this.tagBar.handleKeyDown(event)) return;
                event.preventDefault();
                event.stopPropagation();
                // Option+E on macOS would leave an accent in the field.
                cancelDeadKey(event);
            },
            { capture: true },
        );
    }

    private placeForKey(event: KeyboardEvent): Place | undefined {
        if (!onlyAlt(event)) return undefined;
        return this.places.find((place) => place.letter && event.code === `Key${place.letter.toUpperCase()}`);
    }

    private levelForKey(event: KeyboardEvent): Level | undefined {
        if (!onlyAlt(event)) return undefined;
        return LEVELS.find((level) => event.code === `Key${level.letter.toUpperCase()}`)?.tag;
    }

    /** The field with suggestions Alt+H or Alt+P goes to. */
    private fieldForKey(event: KeyboardEvent): { input: HTMLInputElement; suggest: Suggestions } | undefined {
        if (!onlyAlt(event)) return undefined;
        if (event.code === 'KeyH') return { input: this.heading.inputEl, suggest: this.heading.suggest };
        if (event.code === 'KeyP' && this.projectInput && this.projectSuggest) {
            return { input: this.projectInput, suggest: this.projectSuggest };
        }
        return undefined;
    }

    /** Pick the note to add to; the heading field empties, as its heading was of the note before. */
    private selectPlace(place: Place): void {
        if (place === this.place) return;
        this.place = place;
        this.heading.clear();
        this.markPlace();
    }

    private markPlace(): void {
        for (const [id, el] of this.noteEls) el.toggleClass('is-active', id === this.place.id);
    }

    /**
     * Enter adds the task and closes; Mod+Enter adds it and starts the next.
     * In a field with suggestions, while they are open the press is theirs:
     * Enter picks one, and `suggestionPicked` adds the task then, so one
     * Enter does both; Mod+Enter closes them and adds the task with the
     * field as typed, which is looked up by part of a name too.
     */
    private submitOnEnter(input: HTMLInputElement, suggest?: Suggestions): void {
        input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' || event.isComposing) return;
            // Obsidian may have let the suggestions pick, and close, first.
            if (suggest && (suggest.isShown || this.justPicked)) return;
            event.preventDefault();
            void this.submit(Keymap.isModifier(event, 'Mod'));
        });
    }

    /**
     * A heading or project was picked: with Enter (Mod+Enter) the task is
     * added at once, as Enter does in the other fields; with a click or tap
     * the cursor goes back to the text.
     */
    private suggestionPicked(event: MouseEvent | KeyboardEvent): void {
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

        const { file, name } = this.place;
        if (this.app.vault.getFileByPath(file.path) !== file) {
            new Notice(`The ${name} note is gone or was moved; open New task again`);
            return;
        }

        const target = this.heading.target(this.place);
        if ('problem' in target) {
            new Notice(target.problem);
            this.heading.inputEl.focus();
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
        const added = await addTaskLine(this.app, file, name, line, target.heading);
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

/** Whether Alt is the only modifier held, as for the modal's letter keys. */
function onlyAlt(event: KeyboardEvent): boolean {
    return event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

/**
 * To a field with suggestions, its text selected so typing replaces it, with
 * the suggestions open: all of them, or those matching what is there.
 */
function goTo(input: HTMLInputElement, suggest: Suggestions): void {
    input.focus();
    input.select();
    suggest.show();
}

/**
 * Keep the focused field focused when `el` is pressed. Otherwise the press
 * blurs it first; on a phone the keyboard then slides away and the layout
 * shifts under the finger before the click lands.
 */
function keepFocus(el: HTMLElement): void {
    el.addEventListener('mousedown', (event) => event.preventDefault());
}
