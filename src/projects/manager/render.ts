import { setIcon, setTooltip } from 'obsidian';

import type { DrawnRows } from '../../shared/ui/rowlist';
import { renderStatusPill } from '../search';
import type { ProjectCard, ProjectRow } from './rows';

/**
 * The DOM of the project manager's list: a sticky title and a card per
 * status, a line per project. It uses the task manager's layout classes, so
 * both views look alike; `.ronald-project-manager-…` only for what differs.
 */

/** A project line of the list: what clicks, taps and the long press go to. */
export const PROJECT_ROW = '.ronald-project-manager-row';

/** Draw `cards` into `list`, which is empty. */
export function renderCards(list: HTMLElement, cards: readonly ProjectCard[]): DrawnRows {
    const drawn: DrawnRows = { rows: new Map(), keys: new WeakMap() };
    let id = 0;
    for (const card of cards) {
        renderTitle(list, card);
        const cardEl = list.createDiv({ cls: 'ronald-task-manager-card' });
        for (const row of card.rows) {
            const el = renderRow(cardEl, row);
            el.id = `ronald-project-manager-row-${id++}`;
            drawn.rows.set(row.path, el);
            drawn.keys.set(el, row.path);
        }
    }
    return drawn;
}

/** An empty list with `message`. */
export function renderEmpty(list: HTMLElement, message: string): DrawnRows {
    list.createDiv({ cls: 'ronald-task-manager-empty', text: message });
    return { rows: new Map(), keys: new WeakMap() };
}

/** The status's pill, as in "Search projects"; "geen status" for the projects without one. */
function renderTitle(list: HTMLElement, card: ProjectCard): void {
    const title = list.createDiv({
        cls: 'ronald-task-manager-group ronald-project-manager-group',
        attr: { role: 'heading', 'aria-level': '2' },
    });
    if (card.status) renderStatusPill(title, card.status);
    else title.createSpan({ cls: 'ronald-project-group-title', text: 'geen status' });
}

/**
 * A project line: its name, then on the right, small and muted, a cue when
 * it is out of step, its milestones reached/total and its open tasks.
 */
function renderRow(card: HTMLElement, row: ProjectRow): HTMLElement {
    const el = card.createDiv({
        cls: 'ronald-task-manager-task ronald-project-manager-row',
        attr: { role: 'option', 'aria-selected': 'false' },
    });
    el.createSpan({ cls: 'ronald-project-manager-name', text: row.name });
    const meta = el.createSpan({ cls: 'ronald-project-manager-meta' });
    if (row.drift !== undefined) {
        const cue = meta.createSpan({ cls: 'ronald-project-manager-drift' });
        setIcon(cue, 'alert-triangle');
        setTooltip(cue, row.drift);
    }
    const { reached, total } = row.milestones;
    if (total > 0) {
        const milestones = meta.createSpan({
            cls: 'ronald-project-manager-milestones',
            attr: { 'aria-label': `${reached} of ${total} milestones reached` },
        });
        setIcon(milestones.createSpan({ cls: 'ronald-project-manager-icon' }), 'flag');
        milestones.createSpan({ text: `${reached}/${total}` });
    }
    if (row.openTasks > 0) {
        const tasks = meta.createSpan({
            cls: 'ronald-project-manager-tasks',
            attr: { 'aria-label': `${row.openTasks} open ${row.openTasks === 1 ? 'task' : 'tasks'}` },
        });
        setIcon(tasks.createSpan({ cls: 'ronald-project-manager-icon' }), 'list-checks');
        tasks.createSpan({ text: String(row.openTasks) });
    }
    return el;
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
        text: 'x select · ⇧A–H status · n new project · t new task · m milestones · o open · 0 no filters',
    });
}
