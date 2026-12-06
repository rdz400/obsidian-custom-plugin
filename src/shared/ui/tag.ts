/**
 * Draw `tag` (its name, without "#") as a tag pill at the end of `parent`.
 *
 * `.ronald-tag` builds the pill from Obsidian's `--tag-*` variables, as a tag
 * in a note is built, and `data-tag` lets the vault's snippets give it the
 * colour that tag has in a note. Tags are matched without regard to case, as
 * Obsidian does, so the name is lowercased there.
 */
export function renderTag(parent: HTMLElement, tag: string): HTMLElement {
    return parent.createSpan({ cls: 'ronald-tag', text: tag, attr: { 'data-tag': tag.toLowerCase() } });
}
