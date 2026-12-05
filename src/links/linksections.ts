import type { HeadingCache } from 'obsidian';

/**
 * The part of a note a link is written in, which the outgoing link search
 * groups its rows by: the frontmatter, the text above the first H2 heading, or
 * the text under one H2 heading up to the next. Other levels don't start a
 * section: an H3 belongs to the H2 above it, and an H1 to what comes before it.
 */
export interface LinkSection {
    kind: 'properties' | 'top' | 'heading';
    /** The heading's text, with its links read as plain text; '' for the other kinds. */
    title: string;
    /** The line the section starts on, so sections sort in note order; -1 for the properties. */
    start: number;
}

/** Where the links in the frontmatter go: first, as they are at the top of the note. */
export const PROPERTIES_SECTION: LinkSection = { kind: 'properties', title: '', start: -1 };

/** Where the links above the first H2 go, and all links of a note without one. */
export const TOP_SECTION: LinkSection = { kind: 'top', title: '', start: 0 };

/** Heading level that starts a section. */
const SECTION_LEVEL = 2;

/**
 * A heading as it reads: `[[Note|alias]]` becomes "alias", `[[Note]]` "Note"
 * and `[text](url)` "text", so a heading that links reads like one that doesn't.
 */
export function headingText(heading: string): string {
    return heading
        .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
        .replace(/\[\[([^\]]*)\]\]/g, '$1')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .trim();
}

/** The sections a note's H2 headings start, in note order. */
export function headingSections(headings: readonly HeadingCache[] | undefined): LinkSection[] {
    return (headings ?? [])
        .filter((heading) => heading.level === SECTION_LEVEL)
        .map((heading) => ({
            kind: 'heading' as const,
            title: headingText(heading.heading),
            start: heading.position.start.line,
        }))
        .sort((a, b) => a.start - b.start);
}

/**
 * The section `line` is in: the last heading at or above it, or the top of
 * the note when there is none. A link without a line also goes to the top.
 */
export function sectionAt(sections: readonly LinkSection[], line: number | undefined): LinkSection {
    if (line === undefined) return TOP_SECTION;
    let found = TOP_SECTION;
    for (const section of sections) {
        if (section.start > line) break;
        found = section;
    }
    return found;
}

/** True when `a` and `b` are the same part of the note. */
export function sameSection(a: LinkSection, b: LinkSection): boolean {
    return a.kind === b.kind && a.start === b.start;
}
