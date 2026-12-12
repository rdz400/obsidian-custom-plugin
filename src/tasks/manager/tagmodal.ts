import { App, Modal } from 'obsidian';

import { isLevel } from '../levels';
import { normaliseTag } from '../taglines';
import { tasksCount } from './actions';
import { nextTagState, type TagChanges, tagChanges, type TagState, tagState, typedTag } from './tagedits';

/** A tag's checkbox: the state it started in on the targets, and the state now. */
interface TagBox {
    start: TagState;
    now: TagState;
}

/** A row of the list: a tag, or "Add #text" for a typed tag that isn't offered. */
interface Choice {
    tag: string;
    isNew: boolean;
}

/**
 * The tags of the targets, a checkbox each: ticked when every target has the
 * tag on its own line, mixed when some do, empty when none do. Space or a
 * click toggles the highlighted tag, and Enter or Apply writes every change
 * at once. When nothing is toggled yet, Enter toggles the highlighted tag
 * first, so `t`, a tag and Enter still tag in one go.
 *
 * A `Modal` with the look of a suggestion prompt rather than a
 * `SuggestModal`, which closes on a choice and keeps its highlight to itself.
 */
export class TagModal extends Modal {
    /** Every tag offered, in order; a tag added by typing goes first. */
    private readonly tags: string[];
    private readonly boxes = new Map<string, TagBox>();
    private readonly inputEl: HTMLInputElement;
    private readonly listEl: HTMLElement;
    private readonly countEl: HTMLElement;
    private readonly applyEl: HTMLButtonElement;
    private choices: Choice[] = [];
    private highlight = 0;
    private toggled = false;

    constructor(
        app: App,
        candidates: readonly string[],
        /** The targets' lines, to tell each tag's state from. */
        private readonly lines: readonly string[],
        count: number,
        private readonly onApply: (changes: TagChanges) => void,
    ) {
        super(app);
        this.tags = [...candidates];
        for (const tag of this.tags) this.addBox(tag);

        const { modalEl } = this;
        modalEl.empty();
        modalEl.addClasses(['prompt', 'ronald-task-manager-modal', 'ronald-task-manager-tag-modal']);
        const field = modalEl.createDiv({ cls: 'prompt-input-container' });
        this.inputEl = field.createEl('input', {
            cls: 'prompt-input',
            attr: { type: 'text', placeholder: `Tag ${tasksCount(count)}…`, enterkeyhint: 'done' },
        });
        this.inputEl.addEventListener('input', () => {
            this.highlight = 0;
            this.draw();
        });
        this.listEl = modalEl.createDiv({
            cls: 'prompt-results',
            attr: { role: 'listbox', 'aria-multiselectable': 'true' },
        });
        const footer = modalEl.createDiv({ cls: 'ronald-task-manager-tag-footer' });
        this.countEl = footer.createSpan({ cls: 'ronald-task-manager-tag-count' });
        this.applyEl = footer.createEl('button', { cls: 'mod-cta', text: 'Apply' });
        this.applyEl.addEventListener('click', () => this.apply());
        const instructions = modalEl.createDiv({ cls: 'prompt-instructions' });
        for (const [command, purpose] of [['␣', 'toggle'], ['↵', 'apply'], ['esc', 'cancel']]) {
            const el = instructions.createDiv({ cls: 'prompt-instruction' });
            el.createSpan({ cls: 'prompt-instruction-command', text: command });
            el.createSpan({ text: purpose });
        }

        this.scope.register([], 'ArrowDown', () => this.move(1));
        this.scope.register([], 'ArrowUp', () => this.move(-1));
        // A tag can't hold a space, so Space never needs to type. Listened
        // for on the modal, so it works after a click took the focus too.
        modalEl.addEventListener('keydown', (event) => {
            if (event.key !== ' ' || event.metaKey || event.ctrlKey || event.altKey) return;
            event.preventDefault();
            this.toggle(this.highlight);
        });
        this.scope.register([], 'Enter', () => {
            if (!this.toggled && this.choices.length > 0) this.toggle(this.highlight);
            this.apply();
            return false;
        });
    }

    onOpen(): void {
        this.draw();
        this.inputEl.focus();
    }

    private addBox(tag: string): void {
        const start = tagState(this.lines, tag);
        this.boxes.set(tag, { start, now: start });
    }

    /**
     * The rows for the query: the matching tags, then "Add #text" for a new
     * valid tag, last so that typing part of a tag highlights the tag.
     */
    private choicesFor(query: string): Choice[] {
        const q = normaliseTag(query);
        const choices = this.tags.filter((tag) => tag.includes(q)).map((tag) => ({ tag, isNew: false }));
        const typed = typedTag(query);
        if (typed !== undefined && !this.tags.includes(typed)) choices.push({ tag: typed, isNew: true });
        return choices;
    }

    private move(delta: number): boolean {
        if (this.choices.length === 0) return false;
        this.highlight = (this.highlight + delta + this.choices.length) % this.choices.length;
        this.draw();
        this.listEl.children[this.highlight]?.scrollIntoView({ block: 'nearest' });
        return false;
    }

    /** Toggle the tag of row `index`; a new tag joins the list, ticked. */
    private toggle(index: number): void {
        const choice = this.choices[index];
        if (!choice) return;
        if (choice.isNew) {
            this.tags.unshift(choice.tag);
            this.addBox(choice.tag);
        }
        const box = this.boxes.get(choice.tag)!;
        box.now = nextTagState(box.start, box.now);
        // A task has one level: ticking one empties the others.
        if (box.now === 'all' && isLevel(choice.tag)) {
            for (const [tag, other] of this.boxes) if (tag !== choice.tag && isLevel(tag)) other.now = 'none';
        }
        this.toggled = true;
        this.draw();
        // The next tag typed replaces the query.
        this.inputEl.select();
    }

    private changes(): TagChanges {
        return tagChanges(this.tags.map((tag) => [tag, this.boxes.get(tag)!]));
    }

    private apply(): void {
        const changes = this.changes();
        this.close();
        if (changes.size > 0) this.onApply(changes);
    }

    private draw(): void {
        this.choices = this.choicesFor(this.inputEl.value);
        this.highlight = Math.min(this.highlight, Math.max(0, this.choices.length - 1));
        this.listEl.empty();
        this.choices.forEach((choice, i) => this.drawRow(choice, i));
        if (this.choices.length === 0) {
            this.listEl.createDiv({ cls: 'suggestion-empty', text: 'No tags match' });
        }
        const count = this.changes().size;
        this.countEl.setText(count === 0 ? '' : `${count} change${count === 1 ? '' : 's'}`);
        this.applyEl.disabled = count === 0;
    }

    private drawRow(choice: Choice, index: number): void {
        const state = choice.isNew ? 'none' : this.boxes.get(choice.tag)!.now;
        const row = this.listEl.createDiv({
            cls: 'suggestion-item ronald-task-manager-tag-choice',
            attr: {
                role: 'option',
                'aria-checked': state === 'all' ? 'true' : state === 'some' ? 'mixed' : 'false',
            },
        });
        row.toggleClass('is-selected', index === this.highlight);
        const box = row.createEl('input', {
            cls: 'ronald-task-manager-tag-box',
            attr: { type: 'checkbox', tabindex: '-1', 'aria-hidden': 'true' },
        });
        box.checked = state === 'all';
        box.indeterminate = state === 'some';
        row.createSpan({ text: choice.isNew ? `Add #${choice.tag}` : `#${choice.tag}` });
        row.addEventListener('mousemove', () => {
            if (this.highlight === index) return;
            this.listEl.children[this.highlight]?.removeClass('is-selected');
            this.highlight = index;
            row.addClass('is-selected');
        });
        row.addEventListener('click', (event) => {
            event.preventDefault();
            this.highlight = index;
            this.toggle(index);
        });
    }
}
