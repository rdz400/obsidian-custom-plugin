import { App, SuggestModal } from 'obsidian';

import { normaliseTag } from '../taglines';
import { tasksCount } from './actions';
import { type TagState, tagState, typedTag } from './tagedits';

/** A tag to offer, with its state on the targets. */
interface TagChoice {
    tag: string;
    state: TagState;
    /** A tag typed that isn't offered yet: "Add #text". */
    isNew: boolean;
}

/** The mark of each state: every target has it on its own line, some do, none. */
const STATE_MARK: Record<TagState, string> = { all: '✓', some: '–', none: '' };

/**
 * Which tag to toggle on the targets. Each candidate shows whether all,
 * some or none of the targets have it on their own line; typing narrows the
 * list, and a valid tag that isn't offered can be added.
 */
export class TagModal extends SuggestModal<TagChoice> {
    constructor(
        app: App,
        private readonly candidates: readonly string[],
        /** The targets' lines, to tell each tag's state from. */
        private readonly lines: readonly string[],
        count: number,
        private readonly onPick: (tag: string) => void,
    ) {
        super(app);
        this.setPlaceholder(`Tag ${tasksCount(count)}…`);
        this.modalEl.addClass('ronald-task-manager-modal');
        this.setInstructions([
            { command: '↵', purpose: 'toggle' },
            { command: 'esc', purpose: 'cancel' },
        ]);
    }

    getSuggestions(query: string): TagChoice[] {
        const q = normaliseTag(query);
        const choices = this.candidates
            .filter((tag) => tag.includes(q))
            .map((tag) => ({ tag, state: tagState(this.lines, tag), isNew: false }));
        const typed = typedTag(query);
        if (typed !== undefined && !this.candidates.includes(typed)) {
            choices.unshift({ tag: typed, state: 'none', isNew: true });
        }
        return choices;
    }

    renderSuggestion(choice: TagChoice, el: HTMLElement): void {
        el.addClass('ronald-task-manager-tag-choice');
        el.createSpan({ text: choice.isNew ? `Add #${choice.tag}` : `#${choice.tag}` });
        const mark = STATE_MARK[choice.state];
        el.createSpan({
            cls: 'ronald-task-manager-tag-state',
            text: mark,
            attr: mark ? { 'aria-label': choice.state === 'all' ? 'All have it' : 'Some have it' } : {},
        });
    }

    onChooseSuggestion(choice: TagChoice): void {
        this.onPick(choice.tag);
    }
}
