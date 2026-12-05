import { App, Platform, setIcon, SuggestModal, TFile } from 'obsidian';

import { matchesQuery } from '../../shared/bullets';
import { GTD_NOTES, type GtdNote } from '../gtdlist';
import { tasksCount } from './actions';
import type { NoteHeading, NoteSnapshot } from './cards';
import type { MoveTarget } from './moves';

/** One place tasks can be moved to: a task note, or a heading in one. */
interface Target {
    file: TFile;
    gtd: GtdNote | undefined;
    heading: NoteHeading | undefined;
    /** How far a heading is set in: one step per level below the note's highest, plus one. */
    indent: number;
    /** What the notice calls it: "overview", "overview › Werk". */
    name: string;
    /** What typing is matched against. */
    haystack: string;
}

/** Called with the file, the target in it and its name for the notice. */
export type PickTarget = (file: TFile, target: MoveTarget, name: string) => void;

/** The targets of `notes`, in card order: each note, followed by its headings. */
function targetsOf(notes: readonly NoteSnapshot[]): Target[] {
    return notes.flatMap((note) => {
        const gtd = GTD_NOTES.find((g) => g.id === note.gtd);
        const noteName = gtd?.name ?? note.file.basename;
        const top = Math.min(...note.headings.map((h) => h.level));
        const base = `${noteName} ${note.file.basename}`;
        return [
            { file: note.file, gtd, heading: undefined, indent: 0, name: noteName, haystack: base },
            ...note.headings.map((heading) => ({
                file: note.file,
                gtd: undefined,
                heading,
                indent: heading.level - top + 1,
                name: `${noteName} › ${heading.text}`,
                haystack: `${base} ${heading.text}`,
            })),
        ];
    });
}

/**
 * Where to move tasks to: every task note (to its end) and every heading in
 * one (to the end of its section), in card order and indented by level.
 * Typing narrows the list: every word must be in the note's name or the
 * heading. Alt+A/S/D/F moves to the end of today, someday, overview or inbox
 * straight away.
 */
export class MoveModal extends SuggestModal<Target> {
    private readonly targets: Target[];

    constructor(
        app: App,
        notes: readonly NoteSnapshot[],
        count: number,
        private readonly onPick: PickTarget,
    ) {
        super(app);
        this.targets = targetsOf(notes);
        this.setPlaceholder(`Move ${tasksCount(count)} to…`);
        this.modalEl.addClass('ronald-task-manager-modal');
        const alt = Platform.isMacOS ? '⌥' : 'Alt+';
        this.setInstructions([
            { command: '↵', purpose: 'move' },
            { command: `${alt}A/S/D/F`, purpose: 'GTD note' },
            { command: 'esc', purpose: 'cancel' },
        ]);
        this.registerGtdKeys();
    }

    /**
     * Listened for in the capture phase, before the search field takes the
     * key. The letter is read off `code`: on macOS Option+A arrives as "å".
     */
    private registerGtdKeys(): void {
        this.modalEl.addEventListener(
            'keydown',
            (event) => {
                if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
                const gtd = GTD_NOTES.find((g) => event.code === `Key${g.letter.toUpperCase()}`);
                const target = this.targets.find((t) => t.heading === undefined && t.gtd === gtd);
                if (!gtd || !target) return;
                event.preventDefault();
                event.stopPropagation();
                this.close();
                this.choose(target);
            },
            { capture: true },
        );
    }

    getSuggestions(query: string): Target[] {
        const q = query.trim();
        if (q.length === 0) return this.targets;
        return this.targets.filter((target) => matchesQuery(target.haystack, q));
    }

    renderSuggestion(target: Target, el: HTMLElement): void {
        el.addClass('ronald-task-manager-target');
        el.style.setProperty('--ronald-heading-indent', String(target.indent));
        if (target.heading) {
            el.addClass('is-heading');
            el.createSpan({ text: target.heading.text });
            return;
        }
        el.addClass('is-note');
        if (target.gtd) setIcon(el.createSpan({ cls: 'ronald-task-group-icon' }), target.gtd.icon);
        el.createSpan({ cls: 'ronald-task-manager-target-name', text: target.name });
        if (target.gtd) {
            const alt = Platform.isMacOS ? '⌥' : 'Alt+';
            el.createEl('kbd', { cls: 'ronald-heading-key', text: `${alt}${target.gtd.letter.toUpperCase()}` });
        }
    }

    onChooseSuggestion(target: Target): void {
        this.choose(target);
    }

    private choose(target: Target): void {
        const { heading } = target;
        this.onPick(
            target.file,
            heading ? { kind: 'heading', level: heading.level, text: heading.text, line: heading.line } : { kind: 'note' },
            target.name,
        );
    }
}
