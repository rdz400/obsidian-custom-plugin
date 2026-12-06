# Search results as cards

How a search modal lays out its results: rows that together draw a card, a title line per group, and cells that line up from row to row. "Search projects" and "Search links in this note" are the two examples here. "Search tasks", "Search bullets linking to this note", "Search project milestones", "Search time records" and "Search notes linking to this note" use the same cards.

The rules are in `styles.css`, in the block that starts with "Bullets linking to this note".

## The modal from top to bottom

```
┌──────────────────────────────────────────────┐
│ Search projects…                             │  search field
├──────────────────────────────────────────────┤
│ (actief 4) (wachten 2) (klaar 7)             │  filter chips, one or two rows
│ [met taken 5] [zonder taken 8]               │
├──────────────────────────────────────────────┤
│ ▸ actief                                     │  group title (sticky)
│ ╭──────────────────────────────────────────╮ │
│ │ Verbouwing zolder              ☑ 3       │ │  first row
│ │ ──────────────────────────────────────── │ │  line between rows
│ │ Nieuwe fiets                   ☑ 1       │ │  selected row: lighter
│ │ ──────────────────────────────────────── │ │
│ │ Belastingaangifte                        │ │  last row
│ ╰──────────────────────────────────────────╯ │  bottom border
│ ▸ wachten                                    │
│ ╭──────────────────────────────────────────╮ │
│ │ …                                        │ │
```

1. **Search field**: Obsidian's own.
2. **Filter chips**: `FilterBar` (`src/shared/ui/filterbar.ts`), placed between the field and the results so they stay in view. When there are two rows of chips, only the lower one has the line under it, so the two read as one block. Each row answers to its own modifier key (Mod+1…, Alt+1…).
3. **Results**: one card per group, or one card for the whole list.

## The card

No element wraps a card. Obsidian's suggestion list needs each row to be a direct child of the list so it can select it. The rows draw the card between them instead:

| Row | Adds |
|---|---|
| every row | left and right border, `--background-secondary`, no margin, padding 4px 12px, `--font-small` |
| first row (`is-first-of-note`) | top border, rounded top corners (`--radius-m`), 6px padding on top |
| last row (`is-last-of-note`) | bottom border, rounded bottom corners, 6px padding below |
| every row except the first | a line above it (`::before`, border-top) |
| selected row (`is-selected`) | `--background-modifier-hover` |

A row that is both first and last (a group of one) gets both, so it is a whole card on its own.

The line between rows is a `::before` with `margin: -4px 0 4px`. It sits in the row's top padding, so lines don't add height to a row.

`scroll-margin-top: 3em` keeps a selected row from scrolling under the sticky title when you use the arrow keys.

## Lines

All lines are solid, `--border-width`, in `--ronald-border` (the vault's `--ant-border`, or Obsidian's border colour without the snippets). Cards are flat: no shadow.

- **Card edge**: around the card.
- **Between rows**: the same line, at full strength: a weaker one disappears on the warm border colour.
- **Under the filter chips**: across the modal.

There is no line between a group title and its card. The space above the title (12px, 8px for the first group) is what separates one group from the next.

## Groups

Used when the results fall into groups: projects by status, tasks by task note, bullets by note, milestones by project, time records by day.

- **Sorted by group.** `getSuggestions` returns the results sorted so that each group is one run of rows. It then works out which rows open a group and which close it (`statusOpeners` and `statusClosers` in the project search) by comparing each row with its neighbours.
- **Title in front of the first row.** `renderSuggestion` puts the title element in front of the group's first row with `row.insertAdjacentElement('beforebegin', heading)`. It is a sibling of the rows, not part of one, so you can't select it and Enter never chooses it.
- **Sticky title.** `position: sticky; top: 0; z-index: 1` with the modal's background (`--modal-background`, or `--prompt-background` on mobile), so the rows scroll under it. Padding 12px 2px 6px, 8px on top for the first group. `--font-smallest`, `--text-muted`.
- **What goes in the title**: whatever names the group. For the project search that is the status pill, a step larger than in a row (`--font-ui-smaller`), or "zonder status" in italics for projects without a status. For the bullets and milestones it is the note's name in bold at `--font-ui-medium`. For the tasks it is the same, but a GTD note goes by its role ("today", "inbox") with its icon before it, in the text shade of its chip's colour (`data-gtd` on the title); the GTD notes come first, in the order of their chips.
- The list has 10px of padding on the sides and bottom and none on top, so the first title sits right under the chips.
- **Split inside a card.** Where a group falls into two parts, a band across the card marks the split rather than a second title. The time records split each day at noon: a `div` saying "ochtend", which heads the part below it, with the card's side borders and `--background-primary`, inserted in front of the first row before noon with `insertAdjacentElement('beforebegin', …)`, like a title, so it can't be selected. The row after it drops its faint line.

## Ungrouped results: one card

Used when grouping adds nothing, as in "Search links in this note" and "Search notes linking to this note".

- `getSuggestions` remembers the first and last match (`firstRow` and `lastRow`). `renderSuggestion` gives those two rows `is-first-of-note` and `is-last-of-note`. Everything else is the same card as above, without a title.
- The list has 10px of padding all round.

## Cells in a row

A row lays out its cells in one of two ways. Which one depends on whether the cells should line up in columns across the rows.

### Columns: CSS grid with subgrid ("Search links in this note", "Search notes linking to this note")

The rows form a table: icon, name, folder or address, link count, type.

```
│ ◇  Verbouwing zolder   1-projecten          🔗 2  (project) │
│ ◇  Jan                 2-personen                 (persoon) │
│ ⊕  example.com         example.com/pad/naar       (extern)  │
   ↑   ↑                   ↑                     ↑     ↑
  auto max-content≤24em   1fr                  auto  auto
```

- The list (`.prompt-results`) defines the columns: `grid-template-columns: auto minmax(0, max-content) minmax(0, 1fr) auto auto`.
- Each row spans all of them (`grid-column: 1 / -1`) and takes them over with `grid-template-columns: subgrid`. So a column is as wide as its widest cell in any row, and every row's cells line up. `column-gap: 8px`.
- The `::before` line spans all the columns too, or it would take up the first cell.
- **Always create every cell**, even an empty one (a link count of 1 is left blank). A missing cell would shift the cells after it into the wrong column.
- **Name column**: as wide as the longest name, capped at `max-width: 24em` with an ellipsis, so a long URL can't push the other columns off the edge. The folders then start in one line to the right of the names.
- **Folder column**: takes what is left (`1fr`), faint (`--text-faint`, `--font-smallest`), cut off with an ellipsis. `margin-left: 16px` on top of the column gap keeps it clear of the longest name.
- **Count**: right-aligned, tabular figures, an icon before the number.
- **Type pill**: `justify-self: start`, so it is only as wide as its text instead of stretching to the widest pill in the column. 1px of vertical padding, so it doesn't make the row taller.
- `min-width: 0` on the cells that can be cut off. Without it a grid cell won't shrink below its content.

### Flex with a fixed slot ("Search projects")

The row is a flex line: name on the left, the rest pushed to the right edge.

```
│ Verbouwing zolder                ☑ 3 │
│ Nieuwe fiets                     ☑ 1 │
│ Belastingaangifte                    │  ← empty slot keeps its width
```

- `.ronald-project-title`: `display: flex; align-items: center; gap: 8px`.
- The first cell on the right has `margin-left: auto`, which pushes it and everything after it to the right edge.
- **Fixed-width slot**: the open-task count is always rendered, empty when there are no open tasks, and has a fixed width (`3.5em`, right-aligned). If it were left out, whatever sits to its right would move over and stop lining up with the rows above and below. The backlink count (`3em`) and the recent notes date use the same trick.

Use flex when there is one variable cell (the name) and the rest is fixed-width. Use the grid when more than one cell varies in width and should still line up.

## Pills and counts

- **Pill**: the label pill at the top of `styles.css` (`.ronald-project-status`, `.ronald-backlink-type`): `--font-smallest`, medium weight, small caps, lowercase, padding `0.05em 0.5em`, `--radius-l`, a 1px `--ronald-border` edge. Optional 12px icon. Colour: a value sets `--ronald-pill-color`; the pill is that colour at 12%, with its text shade as the text. With no colour of its own, a pill is an outline in `--text-muted`.
- **Tag**: `renderTag` (`src/shared/ui/tag.ts`) draws a `.ronald-tag` with `data-tag`, built from Obsidian's `--tag-*` variables, so it looks and is coloured as the tag in a note.
- **Count**: `--font-smallest`, medium weight, 12px icon before the number, tabular figures. Don't show a count when it carries no information (0 open tasks, a link used once).

## Making a new one

1. Add the modal's selectors to the shared rules in the "Bullets linking to this note" block of `styles.css`: the row, first row, last row, selected row and `::before` line. Don't copy the rules.
2. In `getSuggestions`, sort by group and record the first and last row of each group (or of the whole list).
3. In `renderSuggestion`, add `is-first-of-note` and `is-last-of-note`, and for groups insert the title with `insertAdjacentElement('beforebegin', …)`.
4. Pick flex with a fixed slot or a grid with subgrid for the cells, and create every cell in every row.
5. Check it on the phone too: the sticky title needs `--prompt-background` there.
