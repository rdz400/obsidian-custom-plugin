/**
 * A wikilink: the target in group 1 (without heading or block part), the
 * display text, when given, in group 2.
 */
export const LINK_RE = /\[\[([^\]|#^]+?)(?:[#^][^\]|]*)?(?:\|([^\]]*))?\]\]/g;

/** An inline tag: the name, without `#`, in group 1. */
export const TAG_RE = /#([\w/-]+)/g;

/**
 * The wikilink targets on one line: the note each link goes to, not its
 * display text, so `[[260901-tuin|de tuin]]` gives "260901-tuin".
 */
export function linksOnLine(raw: string): string[] {
    return Array.from(raw.matchAll(LINK_RE)).map((m) => (m[1] ?? '').trim());
}

/** The inline "#tag"s written on one line, lowercased and without `#`. */
export function tagsOnLine(raw: string): string[] {
    return Array.from(raw.matchAll(TAG_RE)).map((m) => (m[1] as string).toLowerCase());
}

/** Append the entries of `extra` that `into` doesn't already have. */
export function addMissing(into: string[], extra: string[]): string[] {
    return [...into, ...extra.filter((entry) => !into.includes(entry))];
}

/** Whether `line` is an ATX heading: `## Werk`, or a bare `##`. */
export function isHeading(line: string): boolean {
    return /^ {0,3}#{1,6}(?:[ \t]|$)/.test(line);
}

/**
 * What to add to `content` to end it with `text` on lines of its own. A
 * heading that ends `content` gets a blank line between it and `text`, as
 * Markdown is usually written, rather than `text` right below it.
 */
export function textToAppend(content: string, text: string): string {
    const separator = content.length > 0 && !content.endsWith('\n') ? '\n' : '';
    const lines = (content + separator).split('\n');
    const last = lines[lines.length - 2];
    const gap = last !== undefined && isHeading(last) ? '\n' : '';
    return separator + gap + text + '\n';
}
