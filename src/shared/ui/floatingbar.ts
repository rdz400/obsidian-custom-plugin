import { setIcon } from 'obsidian';

/** One button of the floating bar. */
export interface BarButton {
    /** Lucide icon: the bar shows icons only, so the whole bar fits on a phone. */
    icon: string;
    /** Its `aria-label`. */
    label: string;
    /** Called with the click, so a button can open a menu there. */
    run: (event: MouseEvent) => void;
    /** Shown only while exactly one row is selected. */
    single?: boolean;
    /** This button and the ones after it go to the right end of the bar. */
    end?: boolean;
}

/**
 * The bar that floats at the bottom of a list view on a touch screen while
 * rows are selected (the task manager, the project manager): the count, then
 * what can be done to the selection.
 */
export class FloatingBar {
    readonly el: HTMLElement;
    private readonly countEl: HTMLElement;
    private readonly singles: HTMLElement[] = [];

    constructor(parent: HTMLElement, buttons: readonly BarButton[]) {
        this.el = parent.createDiv({ cls: 'ronald-task-manager-bar' });
        this.countEl = this.el.createSpan({ cls: 'ronald-task-manager-bar-count' });
        for (const button of buttons) this.button(button);
        this.el.hide();
    }

    private button({ icon, label, run, single, end }: BarButton): void {
        const button = this.el.createEl('button', {
            cls: 'ronald-task-manager-bar-button',
            attr: { 'aria-label': label },
        });
        button.toggleClass('is-end', end === true);
        setIcon(button.createSpan({ cls: 'ronald-task-manager-bar-icon' }), icon);
        button.addEventListener('click', (event) => {
            event.preventDefault();
            run(event);
        });
        if (single) this.singles.push(button);
    }

    /** Show the bar with `count` selected, or hide it when nothing is. */
    update(count: number): void {
        this.el.toggle(count > 0);
        this.countEl.setText(String(count));
        for (const button of this.singles) button.toggle(count === 1);
    }
}
