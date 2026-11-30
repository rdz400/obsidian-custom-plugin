import { Component, MarkdownRenderer, Modal } from 'obsidian';

import { wantsNewTab } from './openfile';

/** A bullet rendered for a search, see `renderBullet`. */
export interface RenderedBullet {
    el: HTMLElement;
    /** Settles once the markdown is in `el`. */
    rendered: Promise<void>;
}

/**
 * Render a bullet's markdown, written in the note at `sourcePath`, for a row
 * in a search modal.
 *
 * A click on a link to a note follows it instead of choosing the row, closing
 * the modal; a web link opens in the browser, which Obsidian does for
 * `window.open`. A tag is no link worth following, so a click on one calls
 * `choose`, as a click elsewhere in the row would.
 *
 * Listened for in the capture phase, before Obsidian's own handler on a tag
 * swallows the click, which would otherwise never reach the row.
 *
 * The element gets `markdown-rendered`; `component` owns what the renderer
 * sets up, so the caller unloads it with the modal.
 */
export function renderBullet(
    modal: Modal,
    markdown: string,
    sourcePath: string,
    component: Component,
    cls: string,
    choose: (event: MouseEvent) => void,
): RenderedBullet {
    const el = createDiv({ cls: `${cls} markdown-rendered` });
    const rendered = MarkdownRenderer.render(modal.app, markdown, el, sourcePath, component);

    el.addEventListener(
        'click',
        (event) => {
            const link = (event.target as HTMLElement).closest('a');
            if (!link) return;
            event.preventDefault();
            event.stopPropagation();

            if (link.hasClass('external-link')) {
                window.open(link.href);
                return;
            }
            const href = link.getAttribute('data-href');
            if (!link.hasClass('internal-link') || href === null) {
                choose(event);
                return;
            }
            modal.close();
            void modal.app.workspace.openLinkText(href, sourcePath, wantsNewTab(event));
        },
        { capture: true },
    );

    return { el, rendered };
}
