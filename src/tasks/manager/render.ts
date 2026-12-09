import { setIcon, setTooltip, TFile } from 'obsidian';

import { renderTag } from '../../shared/ui/tag';
import { GTD_NOTES } from '../gtdlist';
import { textParts } from '../taskitems';
import type { Card, Row, TaskKey } from './cards';
import type { ProjectRef } from './projects';

/**
 * The DOM of the task manager's list: a sticky title and a card per note,
 * task lines and heading lines in it, a task's projects below its text, and
 * the hint line under the list. The
 * view draws the cursor and the selection on the rows (`paintRows`), so
 * moving them needs no redraw.
 */

/** How deep a subtask's arrow is set in at most; deeper ones share the last step. */
const MAX_DEPTH = 4;

/** What the drawn list gives the view. */
export interface DrawnList {
    /** Each visible task's row, in list order. */
    rows: Map<TaskKey, HTMLElement>;
    /** The task each row stands for. */
    keys: WeakMap<HTMLElement, TaskKey>;
    /** The note and heading each heading line stands for. */
    headings: WeakMap<HTMLElement, HeadingLine>;
}

/** A heading line's note and heading. */
export interface HeadingLine {
    file: TFile;
    line: number;
    text: string;
}

/** What a click on a card title does: open the note, at a line. */
export type OpenNote = (file: TFile, line: number | undefined, event: MouseEvent) => void;

/** What a click on a heading line does; the view filters on it or opens the note. */
export type HeadingClick = (heading: HeadingLine, event: MouseEvent) => void;

/** What a click on a project below a task does; the view filters on it or opens the project. */
export type ProjectClick = (project: ProjectRef, event: MouseEvent) => void;

/** Draw `cards` into `list`, replacing what was there. */
export function renderCards(
    list: HTMLElement,
    cards: readonly Card[],
    open: OpenNote,
    onHeading: HeadingClick,
    onProject: ProjectClick,
): DrawnList {
    list.empty();
    const drawn: DrawnList = { rows: new Map(), keys: new WeakMap(), headings: new WeakMap() };
    let id = 0;
    for (const card of cards) {
        renderTitle(list, card, open);
        const cardEl = list.createDiv({ cls: 'ronald-task-manager-card' });
        for (const row of card.rows) {
            if (row.kind === 'heading') {
                const heading: HeadingLine = { file: card.file, line: row.line, text: row.text };
                drawn.headings.set(renderHeading(cardEl, row, (event) => onHeading(heading, event)), heading);
                continue;
            }
            const el = renderTask(cardEl, row, onProject);
            el.id = `ronald-task-manager-row-${id++}`;
            drawn.rows.set(row.key, el);
            drawn.keys.set(el, row.key);
        }
    }
    return drawn;
}

/** An empty list with `message`; parts in `strong` are literal labels. */
export function renderEmpty(list: HTMLElement, message: (string | { strong: string })[]): void {
    list.empty();
    const el = list.createDiv({ cls: 'ronald-task-manager-empty' });
    for (const part of message) {
        if (typeof part === 'string') el.appendText(part);
        else el.createEl('strong', { text: part.strong });
    }
}

/** The note's GTD role with its icon ("today"), or its name. Opens the note. */
function renderTitle(list: HTMLElement, card: Card, open: OpenNote): void {
    const title = list.createDiv({
        cls: 'ronald-task-manager-group',
        attr: { role: 'heading', 'aria-level': '2' },
    });
    const note = GTD_NOTES.find((gtd) => gtd.id === card.gtd);
    if (note) title.dataset.gtd = note.id;
    if (note) setIcon(title.createSpan({ cls: 'ronald-task-group-icon' }), note.icon);
    title.createSpan({ cls: 'ronald-task-group-name', text: note?.name ?? card.file.basename });
    title.addEventListener('click', (event) => open(card.file, undefined, event));
}

/**
 * A heading of the note, as a line of the card that can't be selected. A
 * click filters on it, or opens the note there; the heading filtered on is
 * marked.
 */
function renderHeading(
    card: HTMLElement,
    row: Extract<Row, { kind: 'heading' }>,
    click: (event: MouseEvent) => void,
): HTMLElement {
    const el = card.createDiv({ cls: 'ronald-task-manager-heading', attr: { role: 'presentation' } });
    el.style.setProperty('--ronald-heading-indent', String(row.indent));
    el.toggleClass('is-active', row.active);
    el.createSpan({ cls: 'ronald-task-manager-heading-text', text: row.text });
    el.addEventListener('click', click);
    return el;
}

/** A task line, drawn as a row of "Search tasks" is, with its projects on a line below. */
function renderTask(card: HTMLElement, row: Extract<Row, { kind: 'task' }>, onProject: ProjectClick): HTMLElement {
    const { task } = row;
    const el = card.createDiv({
        cls: 'ronald-task-manager-task ronald-task-match',
        attr: { role: 'option', 'aria-selected': 'false' },
    });
    el.dataset.depth = String(Math.min(task.depth, MAX_DEPTH));

    const body = el.createDiv({ cls: 'ronald-task-body' });
    if (task.depth > 1) {
        const nest = body.createSpan({
            cls: 'ronald-task-nest',
            attr: { 'aria-label': `Subtask, level ${task.depth}` },
        });
        setIcon(nest, 'corner-down-right');
    }

    const text = body.createDiv({ cls: 'ronald-task-text' });
    for (const part of textParts(row.text)) {
        if (part.link) text.createSpan({ cls: 'ronald-task-inline-link', text: part.text });
        else text.appendText(part.text);
    }

    // Own tags as pills; inherited ones faint, since `t` can't take them off.
    // Then a faint mark for a block id, which links can point to.
    if (row.ownTags.length + row.inheritedTags.length > 0 || row.blockId !== undefined) {
        const meta = body.createDiv({ cls: 'ronald-task-meta' });
        for (const tag of row.ownTags) renderTag(meta, tag);
        for (const tag of row.inheritedTags) renderTag(meta, tag).addClass('is-inherited');
        if (row.blockId !== undefined) renderBlockId(meta, row.blockId);
    }
    if (row.projects.length > 0) renderProjects(el, row.projects, onProject);
    return el;
}

/**
 * A task's projects, on a line of their own below its text: a folder icon
 * and the name each, an inherited one faint. A click on one filters on it;
 * it never reaches the row, so the cursor and the selection stay.
 */
function renderProjects(
    row: HTMLElement,
    projects: Extract<Row, { kind: 'task' }>['projects'],
    onProject: ProjectClick,
): void {
    const line = row.createDiv({ cls: 'ronald-task-manager-projects' });
    for (const { ref, inherited, active } of projects) {
        const el = line.createSpan({ cls: 'ronald-task-manager-project' });
        el.toggleClass('is-inherited', inherited);
        el.toggleClass('is-active', active);
        setIcon(el.createSpan({ cls: 'ronald-task-manager-project-icon' }), 'folder');
        el.createSpan({ cls: 'ronald-task-manager-project-name', text: ref.name });
        el.addEventListener('click', (event) => {
            event.stopPropagation();
            onProject(ref, event);
        });
        el.addEventListener('dblclick', (event) => event.stopPropagation());
    }
}

/** The mark of a block id: a faint icon, the id in its tooltip. */
function renderBlockId(meta: HTMLElement, id: string): void {
    const label = `Block ^${id}`;
    const mark = meta.createSpan({ cls: 'ronald-task-manager-block' });
    setIcon(mark, 'link-2');
    // Sets the aria-label too.
    setTooltip(mark, label);
}

/** Mark the cursor row and the selected rows; one cue each. */
export function paintRows(
    list: HTMLElement,
    rows: ReadonlyMap<TaskKey, HTMLElement>,
    cursor: TaskKey | undefined,
    selected: ReadonlySet<TaskKey>,
): void {
    for (const [key, el] of rows) {
        const isSelected = selected.has(key);
        el.toggleClass('is-cursor', key === cursor);
        el.toggleClass('is-selected', isSelected);
        el.setAttribute('aria-selected', String(isSelected));
    }
    const cursorEl = cursor === undefined ? undefined : rows.get(cursor);
    if (cursorEl) list.setAttribute('aria-activedescendant', cursorEl.id);
    else list.removeAttribute('aria-activedescendant');
}

/** The hint line: the selection count and the main keys. */
export function renderHint(hint: HTMLElement, selected: number, hidden: number): void {
    hint.empty();
    if (selected > 0) {
        const count = hidden > 0 ? `${selected} selected (${hidden} hidden)` : `${selected} selected`;
        hint.createSpan({ cls: 'ronald-task-manager-count', text: count });
    }
    hint.createSpan({
        cls: 'ronald-task-manager-keys',
        text: 'x select · v move · t tag · p project · # delete · c clear · b later · h heading · P by project · ↵ edit · mod+L done · o open · e headings · 0 no filters',
    });
}
