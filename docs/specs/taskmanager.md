# Task manager

| | |
|---|---|
| Project | Plugin van Ronald: task manager view |
| Version | 0.2 |
| Status | 0.1 agreed on 2026-12-05 and implemented. 0.2 agreed and implemented on 2026-12-06: deleting (`#`), paging (←/→), the heading filter (`h`), chip keys without Mod, and the tag modal with checkboxes. Phone behaviour of 0.2 (criteria 44, 47) not checked on a phone yet |
| Platform | Obsidian desktop and mobile (`isDesktopOnly: false`, `minAppVersion` 1.13.0 is enough) |
| Technology | TypeScript, Obsidian plugin API (`ItemView`, `Scope`, `MetadataCache`, `Vault.process`), esbuild, `node:test` |
| Code | `src/tasks/manager/`, a sub-feature of `tasks/` |

---

## 1. Overview

### 1.1 What it is

The task manager is a view that stays open in a tab. It lists the tasks of the task notes (the notes directly in **Task notes folder**) in cards, one per note, and lets you change their metadata from the keyboard: move them to another note or heading, tag them, edit their text and tick them off. It is a place to work with tasks for a while, not a search you open, use once and close.

### 1.2 Problem it solves

**Search tasks** finds a task quickly, but it is a modal: it closes on Enter, it can do only one thing to a task (tick it off), and it doesn't see changes made while it is open. Today, sorting the inbox means opening each note, selecting lines and running **Move line(s) to …** or **Toggle #tag** one note at a time. The task manager does that work across all task notes from one screen.

### 1.3 Main concept

- It looks like **Search tasks**: the same search field, the same chips and the same cards in the same order. Inside each card the note's headings are shown as lines too.
- Single keys act on the task under the cursor, or on the selected tasks: `x` selects, `v` moves, `t` tags, `#` deletes, Enter edits.
- The Markdown is the only data. The view keeps no state of its own about tasks. It reads the notes, shows them, writes changes back to the lines, and redraws when a note changes, whoever changed it.

### 1.4 Principles

1. **The note is the source of truth.** The view holds a copy of what it last read and nothing more. Every write finds its line again in the note as it is now. When that line isn't there, it writes nothing.
2. **Always in step.** A change to a task note (from the view, an editor, Sync, another command) shows in the view without a manual refresh.
3. **Straightforward.** A handful of keys, three small modals (move, tag, heading), no new settings.
4. **Separate but not duplicated.** The view is its own sub-feature with its own files. It reuses the task model, list block logic, tag line logic, GTD notes and filter bar of `tasks/` and `shared/` instead of copying them.
5. **Nothing gets lost.** A move writes to the target before it removes from the source. A delete can be undone. Undo is all-or-nothing.
6. **The app's keys stay the app's.** The view binds no Mod+digit or Alt+digit, so Mod+1…9 switches tabs here as it does everywhere else.

---

## 2. User experience

### 2.1 Opening it

- Command **Open task manager** (`plugin-van-ronald:open-task-manager`, icon `clipboard-list`) and a ribbon icon with the same icon and name.
- There is at most one task manager. When one is open, the command shows it (`workspace.revealLeaf`) and focuses its list. Otherwise it opens in a new tab in the main area (`getLeaf('tab')`). You can drag it to a sidebar. It works there too, with the narrow layout (§7.3).
- The tab title is "Tasks" and its icon is `clipboard-list`.
- The query, the active chips and the heading filter are part of the view state. They survive closing and reopening Obsidian. The selection and the cursor don't.

### 2.2 Layout

```
┌─ Tasks ───────────────────────────────────────── ↶ ┐   tab header; ↶ = undo action
│ Search tasks…                                      │   search field
├────────────────────────────────────────────────────┤
│ (#prio 4) (#vandaag 6) (#week 2) (#thuis 3)        │   tag chips, 1…9
│ [today 6] [someday 9] [overview 14] [inbox 5]      │   GTD note chips, a/s/d/f
│ › Werk ✕                                           │   heading chip, h (only while active)
├────────────────────────────────────────────────────┤
│ ☀ today                                            │   sticky group title
│ ╭────────────────────────────────────────────────╮ │
│ │ Bel Jan over de tuin                      prio │ │   task
│ │ ↳ Nummer opzoeken                         prio │ │   subtask; "prio" faint = inherited
│ │ Werk                                           │ │   heading line, not selectable
│ │▌Offerte sturen [[Tuin]]          werk vandaag  │ │   selected (accent bar + tint)
│ │ Factuur nakijken \20                      werk │ │   cursor row (neutral ring)
│ ╰────────────────────────────────────────────────╯ │
│ ▤ inbox                                            │
│ ╭────────────────────────────────────────────────╮ │
│ │ Fiets naar de maker                            │ │
│ ╰────────────────────────────────────────────────╯ │
│ …                                                  │
├────────────────────────────────────────────────────┤
│ 1 selected   x select · v move · t tag · # delete  │   hint line (desktop only)
└────────────────────────────────────────────────────┘
```

From top to bottom:

1. **Search field.** Narrows the list as you type, with the same matching as **Search tasks** (§4.2).
2. **Chips.** The `FilterBar` rows of **Search tasks**: the tags in **Task filter tags** (`1`…`9` in the list; a task needs all active tags) and the GTD notes (`a`, `s`, `d`, `f` in the list; a task may be in any active one). Each chip has a count. Unlike **Search tasks**, the chips have no Mod or Alt keys (§2.5).
3. **Heading chip.** Only while a heading filter is active (§2.10): "› Werk" with a ✕ that clears it. It takes no space otherwise.
4. **Cards.** One per task note with visible tasks. Each card has a sticky title above it: the GTD role with its icon ("today"), or the note's name. The order is the order of **Search tasks**: GTD notes in chip order, then the other task notes by name. Inside a card, the rows are in note order and are either **task lines** or **heading lines**.
5. **Hint line** (desktop only): the selection count and the main keys.

### 2.3 Rows

**Task line.** Rendered like a row of **Search tasks** (`renderSuggestion` in `search.ts`):

- Subtasks start with the `corner-down-right` arrow, indented by depth (capped at 4).
- The text comes from `taskText`. Wikilinks stay in place, styled as links (`textParts`).
- Tags appear as pills after the text. **Own tags** (on the task's own line) are normal pills. **Inherited tags** (from a parent item) are faint. This difference matters here because `t` can remove only own tags.
- A finished task is tinted green, as in the search.

**Heading line.** A heading of the note, shown in the card as a line of its own:

- It shows the heading's text in bold, in the normal text colour, on a band of its own background, so it stands out from the task lines. It is indented one step per level below the note's highest heading level. Notes don't use `#`, so in a note with `##` and `###`, the `##` headings sit flush and the `###` headings get one step. Nothing depends on a heading being level 1.
- It isn't selectable. The cursor skips it and `x` never lands on it.
- A click (a tap on the phone) filters the list on that heading (§2.10). A click on the heading of the active filter clears it. Mod+click, or a long press on the phone, opens the note at that heading. The card title still opens the note at its top.
- It is shown when its section has at least one visible task. The section runs to the next heading of the same or a higher level, so a `##` whose tasks all sit under its `###` is shown too, which keeps the structure readable. Headings whose sections have no visible tasks aren't shown.

### 2.4 Cursor and selection

- The **cursor** is one task line, marked with a neutral ring (and a hover background when it isn't selected). Opening the view puts it on the first task.
- The **selection** is any set of tasks, marked with an accent bar on the left and a light accent tint. Following the compact-UI preference, there is one cue per state and no checkboxes.
- The two cues are drawn separately, so a selected cursor row shows both: the tint and bar of the selection, and the ring of the cursor. The ring is neutral, not the accent, so it stays visible on top of the accent tint.
- A command (`v`, `t`, `#`, Mod+L) acts on **the selection, or the cursor task when nothing is selected**. Enter always acts on the cursor task.
- The selection survives filtering. A selected task that is filtered out stays selected, and the hint line says so: "3 selected (1 hidden)". A command acts on hidden selected tasks too. The modal title says how many tasks it will change ("Move 3 tasks to…"), so nothing happens unseen. `#` has no modal: its notice says how many it deleted, hidden ones included, and Mod+Z puts them back.

### 2.5 Keyboard (desktop)

The keys work while the list has focus. The view binds no Mod+digit or Alt+digit and doesn't listen for them, so the app's own hotkeys keep working while it has focus: Mod+1…9 goes to a tab, as everywhere else.

| Key | Does |
|---|---|
| ↓ / `j`, ↑ / `k` | Moves the cursor to the next or previous task line, skipping heading lines and moving across cards. |
| → / ←, PageDown / PageUp | Moves the cursor a page down or up (below). |
| `x` | Selects or deselects the cursor task. The cursor stays put. |
| Mod+A | Selects every visible task. |
| Escape | Clears the selection. With nothing selected, it does nothing. |
| `v` | Opens the move modal (§2.7). |
| `t` | Opens the tag modal (§2.8). |
| `#` | Deletes the targets, without asking (§2.11). |
| `h` | Opens the heading filter (§2.10). |
| Enter | Edits the cursor task's text (§2.9). |
| Mod+L | Ticks the targets off, or back on (§3.7). |
| `o` | Opens the cursor task's note at its line, in the tab used last other than the view's own (`openNoteAt` in `opennote.ts`). |
| Mod+Enter | The same, in a new tab. |
| `/` | Focuses the search field. |
| Mod+Z | Undoes the view's last action (§3.9). |
| `1`…`9` | Toggles a tag chip: the digit is the chip's place in the row. |
| `a`, `s`, `d`, `f` | Toggles the GTD note chip of today, someday, overview or inbox: the `letter`s in `GTD_NOTES`, as in **Switch to GTD note**. |

In the search field, ↓, Enter and Escape move focus to the list. Every other key types into the field, digits included. Single keys never act while a text field has focus. So typing "prio 2" searches, and ↓ then `2` toggles the second tag chip.

**`#`** is matched on the character typed, with or without Shift, so it is Shift+3 on a US or Dutch keyboard and whatever gives `#` on another layout.

**Paging.** A page is the list's visible height less one row. → puts the cursor on the task line nearest one page below it (heading lines are skipped), and scrolls the list by as much, so the cursor keeps its place on screen. ← does the same upwards. Past the end of the list the cursor goes to the last task, past the top to the first; where the list can't scroll that far, the cursor still moves the whole page. The selection doesn't change. PageDown and PageUp do the same, so they move the cursor instead of only scrolling under it.

**Mouse.** A click on a task line puts the cursor there and focuses the list. Mod+click toggles the task in the selection. A double click edits the task. A click on a card title opens that note. A click on a heading line filters on it; Mod+click opens the note there (§2.3).

### 2.6 Mobile

- **Tap** a task line: selects or deselects it. Selecting is what the view is for, so it gets the quick gesture.
- **Long press** (500 ms, 10 px slop, the constants from `search.ts`): opens the task's note at its line. This is the other way round from **Search tasks**, where a tap opens.
- **Heading lines** work the same way: a tap filters on the heading, a long press opens the note there.
- The floating bar shows while anything is selected. Deselecting the last task hides it.
- **Floating bar.** While something is selected, a bar floats at the bottom of the view, above the mobile toolbar:

  ```
  ╭───────────────────────────────────────────╮
  │ 3   ⇥ Move   # Tag   ✎ Edit   ✓   🗑   ✕   │
  ╰───────────────────────────────────────────╯
  ```

  The count, then **Move** (`v`), **Tag** (`t`), **Edit** (only shown when exactly one task is selected), **Done** (Mod+L), **Delete** (`#`, icon `trash-2`) and **Clear** (Escape). Move, Tag and Edit have icons with a short label. Done, Delete and Clear have icons only, with `aria-label`s.
- **Undo** is the `undo-2` action in the view header. It is visible on every platform and enabled only while there is something to undo.
- The hint line is hidden on mobile. The bar replaces it.

### 2.7 Move modal (`v`)

A `SuggestModal` that lists where the tasks can go. It is the only place a move target is picked.

```
┌──────────────────────────────────────────┐
│ Move 3 tasks to…                         │
├──────────────────────────────────────────┤
│ ☀ today                        ⌥A        │  end of note
│     Werk                                 │  end of section
│     Thuis                                │
│ ⌛ someday                      ⌥S        │
│ ▤ overview                      ⌥D        │
│     Uit vandaag                          │
│       [[20261204]]                       │  deeper heading, further in
│ ▤ inbox                         ⌥F        │
│ 2612-verbouwing                          │  other task note, by name
│     Offertes                             │
└──────────────────────────────────────────┘
↵ move · ⌥A/S/D/F GTD note · esc cancel
```

- **Targets.** Every task note (it goes to the end of the note) and every heading in a task note (it goes to the end of that heading's section). The notes come in card order, each followed by its headings, indented by level as in **Move line(s) to heading**.
- **Typing narrows the list.** Every word must appear in "note name + heading text" (`matchesQuery` in `shared/bullets.ts`). So "ov uit" finds "overview › Uit vandaag", and "tod" finds today and its headings.
- **Alt+A/S/D/F** moves the tasks to the end of today, someday, overview or inbox straight away. These are the `letter`s in `GTD_NOTES`, shared with **New task** and **Switch to GTD note**.
- Enter or a tap moves the tasks to the highlighted target. Escape cancels.
- When it is done, a notice says "Moved 3 tasks to overview › Werk". The selection is cleared, and the cursor goes to the task that followed the first moved one.

### 2.8 Tag modal (`t`)

A list of tags with a checkbox each. You tick several on or off, then apply them all at once:

```
┌──────────────────────────────────────────┐
│ Tag 3 tasks…                             │  search field
├──────────────────────────────────────────┤
│ [✓] #prio                                │  all 3 have it on their own line
│ [–] #vandaag                             │  some have it
│ [ ] #week                                │  none
│ [✓] #thuis                               │  ticked on just now
│ [ ] #computer                            │
├──────────────────────────────────────────┤
│                       1 change   [Apply] │
└──────────────────────────────────────────┘
␣ toggle · ↵ apply · esc cancel
```

- **Candidates**, deduplicated, in this order: **Task filter tags**, **Tags to insert at end of line**, the GTD tags (**Tag for today** and the others), then every other tag that is on a task in the task notes, most used first.
- **Checkbox.** Each tag starts in its state on the targets, counting own tags only (§3.5): ticked when every target has it, mixed (`[–]`) when some do, empty when none do. With one target there is no mixed state.
- **Toggling.** Space, or a click or tap on the row, toggles the highlighted tag. A tag that started ticked or empty flips between ticked and empty. A tag that started mixed cycles mixed → ticked → empty → mixed, as Gmail's label menu does. Back at mixed means "leave it as it is".
- **Typing** narrows the list; ↑/↓ move the highlight. Space never types, since a tag can't hold a space. After a toggle the query is selected, so typing the next tag replaces it: `t`, "pri", Space, "thu", Space, Enter.
- **A new tag.** When the typed text, normalised (`normaliseTag`: trimmed, no `#`, lower case), is a valid tag (`[\w/-]+`, not only digits) that isn't in the list, the last row is "Add #text". It comes after the tags that match, so typing part of a tag ("thu") highlights that tag (`#thuis`), not a new one. Toggling it ticks it, and from then on it is an ordinary row at the top of the list.
- **Enter**, or **Apply**, writes every change as one action and closes the modal: a ticked tag is added to the targets that lack it, an empty one is removed from the targets that have it, a mixed one is left alone. When nothing has been toggled yet, Enter first toggles the highlighted tag, so `t`, a tag name and Enter still tags in one go. The footer counts the tags that will change; **Apply** is disabled while that is 0.
- **Escape** closes without writing.
- The selection stays, so you can tag again right away with `t`.
- A notice says what changed: "Tagged 3 tasks: +#thuis −#week".

### 2.9 Edit mode (Enter)

- The cursor task's row turns into a one-line text field. It holds the line as written after the checkbox, with tags, links and estimate exactly as they are: for `  - [ ] Bel [[Jan]] \20 #prio` it holds `Bel [[Jan]] \20 #prio`. The cursor goes to the end of the text.
- **Enter** or leaving the field (blur) saves. **Escape** cancels and puts the row back. Focus then returns to the list on the same task.
- The indentation, list marker and checkbox are never edited.
- Saving text that is empty after trimming changes nothing, and a notice says "A task needs text; delete it instead". Line breaks in pasted text become spaces.
- Unchanged text writes nothing.

### 2.10 Heading filter (`h`)

Narrows the list to the tasks under one heading name, in every task note at once. So "Werk" shows today's Werk section and overview's Werk section together. The GTD chips narrow it to one note when you want that.

```
┌──────────────────────────────────────────┐
│ Filter on heading…                       │
├──────────────────────────────────────────┤
│ All headings                             │  only while a filter is active
│ Werk                                  8  │
│ Thuis                                 3  │
│ Uit vandaag                           5  │
│ Offertes                              2  │
└──────────────────────────────────────────┘
↵ filter · esc cancel
```

- **`h`** opens a `SuggestModal` of the heading names in the task notes. Each name is listed once, matched with case ignored, in the order it first appears in the cards. Each has the number of tasks it would show with the current query and chips. Names that would show none aren't offered.
- **Typing** narrows the list (`matchesQuery`). Enter, or a click, sets the filter and closes. **All headings**, the first row while a filter is active, clears it.
- **One at a time.** Picking another heading replaces the filter.
- **What matches.** A task passes when one of the headings it sits under has that name: its nearest heading above it, and every heading above that at a higher level. So "Werk" includes the tasks under a `### Klant` in a `## Werk` section. Tasks above a note's first heading never match.
- **It combines** with the query and the chips: a task has to pass all of them. The tag and GTD chip counts take the heading filter into account.
- **The heading chip** "› Werk ✕" sits under the chip rows while the filter is active. A click on the ✕ clears it. A click on a heading line sets the filter to that heading's name, or clears it when it is the active one (§2.3).
- The filter is part of the view state (§2.1). The selection survives it, as it survives the other filters (§2.4).
- When no task note has the heading any more, the chip stays and the list says "No tasks match", so the filter is never cleared behind your back.

### 2.11 Deleting (`#`)

- `#` deletes the targets at once, without a confirmation, as Gmail does. Mod+Z, or the header's undo action, puts them back (§3.9).
- A task goes with its whole subtree, as in a move (§3.4, §3.8).
- A notice says what went: "Deleted 3 tasks", "Deleted 2 tasks with 3 subtasks", or "Deleted 3 tasks (1 hidden)" when hidden selected tasks were among them.
- The selection is cleared, and the cursor goes to the task that followed the first deleted one.
- On the phone, the floating bar's **Delete** button does the same (§2.6).

---

## 3. Functional requirements

### 3.1 What is listed

| Rule | Detail |
|---|---|
| Notes | The task notes: `.md` files directly in **Task notes folder** (`collectTaskNotes`). Subfolders are left out, as everywhere else. |
| Tasks | Checkbox list items (`noteTaskItems`). Plain bullets aren't rows, but they pass their tags and links on and count for depth (`listLines`). |
| Finished tasks | Hidden, as in **Search tasks**. A task ticked off in this view stays visible (tinted) until the query, a chip or the heading filter changes, or the view is reopened. This is the same rule as in the modal, so a row doesn't vanish under the cursor. |
| Headings | From the note's metadata cache (`headings`). Shown by the rule in §2.3. |
| Order | Cards in the order of `groupedTasks`, rows in note order. |
| Empty states | When the folder isn't set or doesn't exist: "Set **Task notes folder** in settings". With no open tasks: "No open tasks". When the filters hide every task: "No tasks match". |

### 3.2 Filtering

The query and chips filter exactly as **Search tasks** does. A task is visible when:

- its text, any of its tags (inherited included) or any of its links contains the query (lower case, with a leading `#` dropped);
- it carries every active tag chip (a nested tag counts: `#prio/x` matches `prio`);
- it is in one of the active GTD notes, or no GTD chip is active;
- it sits under a heading with the filtered name, or no heading filter is active (§2.10). This test is the view's own: **Search tasks** has no heading filter.

The chip counts follow the same "what happens if I press this" rule as the modal (`tagCounts`, `noteCounts`), counted over the tasks that pass the heading filter. This logic moves to a module that the modal and the view share (§6.4).

### 3.3 Targets of a command

- **Targets** = the selection, or the cursor task when the selection is empty.
- With no cursor task and an empty selection (an empty list), `v`, `t`, `#`, Enter and Mod+L do nothing.

### 3.4 Moving

**Input:** the targets and one move target (note, or note + heading).

**What moves.** The unit is each target task with its whole subtree: subtasks, plain sub-bullets and their continuation lines, the same lines `listItemLines` takes. The rules:

- A target whose ancestor is also a target moves with that ancestor, only once.
- Subtasks hidden by the filter move with their parent. They are part of the parent's block in the note.
- A subtask that moves without its parent is outdented to the top level (`outdent` in `listblocks.ts`), as **Move line(s) to …** does.
- The blocks land in view order, one source note after another.
- Lines between blocks (blank lines, paragraphs) stay in the source. A run taken out from between two blank lines takes one of them along (`withoutLines`).

**Where it lands.**

- **A note:** at the end, with `textToAppend` (a newline is added first when the note doesn't end with one).
- **A heading:** after the last non-blank line of its section, which ends at the next heading of any level. When the section is empty, right below the heading. This is the rule `moveUnderHeading` already follows, so blank lines before the next heading stay where they are.

**Order of writes.** Nothing is ever only in neither note:

1. For each source note, read its current text and a cache made from that text (§5.4). Find every target with `findTaskLine`. Targets that can't be found are dropped and reported. Work out the blocks; write nothing yet.
2. If no target was found, stop: "Nothing moved: the tasks changed; try again".
3. Write the target note: insert all blocks. If the target heading is gone, stop before writing anything: "Heading 'Werk' is no longer in overview".
4. Write each source note: take the blocks out. The write is guarded by "the text is still what step 1 read". When the guard fails, the tasks are now in both notes and a notice says "Copied to overview but left in inbox too: inbox changed".
5. When the target note is also a source (the tasks move to a heading in their own note, or from today and inbox to today › Werk), steps 3 and 4 are one write to that note: insert, then take out, as `moveUnderHeading` does.

**Edge cases.**

- If a move changes no text (the tasks are already the last ones in that section), nothing is written and there is no notice.
- A move to a note's end within that same note puts the tasks at the end, which reorders them. That is allowed.
- The notice names the problems: "Moved 2 tasks to today; 1 not found (changed meanwhile)".

### 3.5 Tagging

**Input:** the targets and a set of changes: for each tag the modal changed, **add** (ticked) or **remove** (empty). Tags left at their starting state, or cycled back to mixed, aren't in it.

- **State per tag** (the checkbox it starts with): **all** when every target has it on its own line (`hasOwnTag`), **some** when at least one does, **none** otherwise. Inherited tags don't count.
- **Applying:** on each target line, `removeTag` for every tag to remove, then `addTag` for every tag to add, in the modal's order. `addTag` puts the tag at the end of the line, before a block id (`^abc`), and never adds a tag twice; `removeTag` on a line without the tag changes nothing. A line that comes out unchanged isn't written.
- All the changes are one action on the undo stack, however many tags and notes they touch.
- Only the target lines change; subtasks don't. A tag on a parent is inherited by its subtasks anyway.
- **Writes:** one write per note. All of that note's target lines are changed in one go, each found by `findTaskLine`. Targets that can't be found are skipped and reported.
- **GTD tags** are ordinary tags here. Tagging with `#vandaag` doesn't move anything. **Move tagged tasks to their GTD notes** still does that.

### 3.6 Editing

- **Input:** the cursor task and the new text.
- **Output:** the line becomes `prefix + newText`, where `prefix` is the original line up to and including the checkbox and the one space after it (`/^(\s*[-*+]\s+\[[^\]]\]\s?)/`).
- The line is found with `findTaskLine` against the note as it is when saving. If it is gone, nothing is written, the text you typed is put on the clipboard, and a notice says "Task changed in inbox; your text is on the clipboard". Your typing is never silently lost.

### 3.7 Ticking off (Mod+L)

- If every target is finished, they are all reopened (`[ ]`). Otherwise every open target is ticked (`[x]`). The marker is set with `setTaskMarker`.
- This is the only status change. The advanced cycle (`[o]`, `[-]`) stays an editor command.
- One write per note, as for tags.

### 3.8 Deleting (`#`)

- **What goes** is what a move would take (§3.4): each target with its subtree (subtasks, plain sub-bullets, continuation lines, filtered-out subtasks included), once when an ancestor is a target too. `takeTasks` works it out. The blank-line tidying of `withoutLines` applies.
- **Writes:** one guarded write per note, each found again with `findTaskLine` (§5.4). Targets that can't be found are skipped and reported: "Deleted 2 tasks; 1 not found (changed meanwhile)". When a note's guard fails, nothing is deleted from that note.
- Tasks inside a callout or blockquote are skipped with a notice, as for a move (§8).
- All notes it wrote are one action on the undo stack.
- The subtask count in the notice (§2.11) counts the task lines that went along without being targets.

### 3.9 Undo

- Every action of the view that wrote something (move, tag, edit, tick, delete) is pushed on an undo stack. The stack holds at most 20 actions, lives only in memory, and is cleared when the view closes.
- An action records, per note it wrote, the full text **before** and **after** its write.
- **Mod+Z**, or the header action, undoes the newest action **all-or-nothing**:
  - If every note in it still has its "after" text, each is set back to its "before" text, the action is popped, and a notice says "Undid: moved 3 tasks to overview".
  - If any note differs, nothing is written and the action stays on the stack. A notice says "Can't undo: inbox changed since". It never puts back half a move, which could leave tasks in no note at all.
- Redo isn't part of the first version.
- A view write to a note open in an editor goes through that editor (§5.5), so the editor's own undo works there too. If you undo in the editor first, the view's undo then sees the note changed and refuses. That is safe.

---

## 4. Synchronisation

Staying in step is a key requirement, so it has its own section.

### 4.1 Sources of change and how each is seen

| Change | Event | View does |
|---|---|---|
| A task note is edited anywhere (editor, view, Sync, another command) | `metadataCache.on('changed', (file, data, cache))`, fired once the new text is indexed | If `file` is a task note: rebuild that note's snapshot from `data` and `cache`, then schedule a render. |
| A note is created in the task folder | `changed`, once indexed | Same as above (a new note usually has no tasks yet). |
| A task note is deleted | `vault.on('delete')` | Drop its snapshot and schedule a render. |
| A note is renamed or moved into, out of or within the task folder, or the folder itself is renamed | `vault.on('rename')` (`changed` doesn't fire on rename) | Schedule a **full reload** (§4.2). |
| Settings change (task folder, GTD notes, chip tags) | none | GTD roles and card order are read from settings at every render. The chips and the folder list are built when the view opens, so changing those in settings takes effect when the view is reopened. Renames need no reopening: `registerTaskNoteRenames` updates the settings, and the full reload after a rename picks them up. |

All events are registered with `this.registerEvent` on the view, so they are dropped when the view closes or the plugin unloads.

### 4.2 Loading

- **Full load** (on open and after a rename): for each task note, `metadataCache.getFileCache` plus `vault.cachedRead`, which is what `readTaskNoteLines` does today. A note whose cache isn't ready yet is skipped; its `changed` event fills it in.
- **Incremental update** (on `changed`): only that note is rebuilt, from the `data` and `cache` that the event passes. The event delivers both from the same parse, so the snapshot is always consistent.
- The snapshot is for **display only**. Writes never trust its line numbers (§5.4).

### 4.3 Rendering

- A render is debounced to 50 ms after the last event, so a move that touches three notes draws once.
- The whole list is redrawn (no virtual list). The scroll position is kept: the view remembers the cursor task's offset from the top of the list and restores it after the redraw.
- **During edit mode** a render is held back until the field closes, so your typing never jumps. Saving checks the line again anyway (§3.6).
- **While the move or tag modal is open**, the view goes on rendering behind it. The modal acts on the targets it was opened with, by key, and every write checks its lines.

### 4.4 Task identity across redraws

The line number changes whenever something above a task changes, so a task is known by a **key**:

```
key = path + "\n" + raw line + "\n" + occurrence
```

`occurrence` is the index of the line among the lines with exactly the same text in that note (0 for nearly every task). After a redraw:

- The selection keeps the keys that still exist. Others drop out silently, because the task is gone or changed outside the view.
- The cursor keeps its key if it still exists. Otherwise it goes to the task now at the cursor's old position in the visible list, or the last one.
- **Changes made by the view rekey right away.** A tag, edit or tick knows the new raw line, so the view replaces the old key with the new one in the selection and the cursor before the `changed` event arrives. A tagged task stays selected.

The `line` of a `TaskItem` stays what it is today: a hint for `findTaskLine`, which trusts it only when the raw text still matches there.

---

## 5. Data model and processing

### 5.1 Source of truth

The task notes' Markdown. There is no database, no cache file, and nothing in `data.json`. The view state holds only the query and active chips (§2.1). The undo stack is in memory.

### 5.2 Snapshot

```ts
/** One task note as the view last read it. Display only. */
interface NoteSnapshot {
    file: TFile;
    gtd: GtdNote['id'] | undefined;
    /** `noteTaskItems(file, gtd, listLines(cache.listItems, lines))`. */
    tasks: TaskItem[];
    /** From `cache.headings`. */
    headings: { line: number; level: number; text: string }[];
}
```

`TaskItem` (`tasks/taskitems.ts`) is reused unchanged. Own tags are `tagsOnLine(task.raw)` (`shared/markdown.ts`). The inherited ones are the rest of `task.tags`.

### 5.3 Rows

The pure function that turns snapshots into what is drawn:

```ts
type TaskKey = string;

type Row =
    | { kind: 'heading'; line: number; level: number; text: string; indent: number }
    | { kind: 'task'; key: TaskKey; task: TaskItem; ownTags: string[]; inheritedTags: string[] };

interface Card {
    file: TFile;
    gtd: GtdNote['id'] | undefined;
    rows: Row[];
}

/** The cards to draw: filtered tasks, their headings, in card and note order. */
function buildCards(
    notes: readonly NoteSnapshot[],
    filter: TaskFilter,               // query + active chips, see §6.4
    heading: string | undefined,      // the heading filter, §2.10
    keepVisible: ReadonlySet<TaskKey>, // ticked off in this view, §3.1
): Card[];

/** The names of the headings `line` sits under in `note`: its nearest heading and those above it at a higher level. */
function headingsAbove(note: NoteSnapshot, line: number): string[];

/** The heading names to offer in the heading filter, in card order, each with the tasks it would show. */
function headingChoices(notes: readonly NoteSnapshot[], filter: TaskFilter): { name: string; count: number }[];
```

Heading names are compared with case ignored and surrounding spaces trimmed.

### 5.4 Reading a note to write it

Every write starts from the note as it is now, not from the snapshot:

1. **Text:** the editor's text when the note is open in a `MarkdownView`, otherwise `vault.read`.
2. **Cache:** `freshCache(app, file, text)` (`shared/editor/freshcache.ts`). When the editor is ahead of the disk it saves first and waits for the parse, so `listItems` and `headings` line numbers match the text.
3. **Lines:** each target is found with `findTaskLine(lines, task)`.

If `freshCache` returns `null` (the parse didn't catch up within 3 s), the action stops for that note: "inbox is still being saved; try again".

### 5.5 Writing a note

```ts
interface NoteChange { file: TFile; before: string; after: string }

/**
 * Replace the text of `file` with `next`, but only while it is still
 * `expected`. Through its editor when it is open in one, so the change is part
 * of that editor's history and doesn't conflict with unsaved typing; with
 * `vault.process` otherwise, checking inside the callback.
 */
async function writeNote(app: App, file: TFile, expected: string, next: string): Promise<boolean>;
```

- The editor path uses `replaceChanged(editor, next)` (`shared/editor/lines.ts`), which replaces only the changed range.
- `undomove.ts` explains why an open note is edited through its editor: a write to the file would reach the editor as an edit of its own.
- Every successful write gives back a `NoteChange` for the undo stack.

### 5.6 Moves (pure)

```ts
/** The blocks to take out of one note: lines, outdented text, and which targets weren't found. */
interface Taken {
    lines: Set<number>;
    text: string[];
    missing: TaskItem[];
}

function takeTasks(text: string, cache: SectionCache, tasks: readonly TaskItem[]): Taken;

type MoveTarget = { kind: 'note' } | { kind: 'heading'; level: number; text: string; line: number };

/** `text` with `taken` inserted at `target`; undefined when the heading isn't there. */
function insertTasks(text: string, cache: SectionCache, target: MoveTarget, taken: readonly string[]): string | undefined;
```

- `takeTasks` builds on `listblocks.ts`. `listItemLines` takes a contiguous line range today; it gets a sibling that takes a set of start lines, and both share the one pass over `listItems`.
- The heading target is found again by level and text. When the same heading occurs more than once, the one nearest the line where it was seen wins.
- The "after the last line with text in the section" rule moves out of `moveUnderHeading` into a function that both use, so **Move line(s) to heading** keeps working exactly as now.
- A delete is `takeTasks` alone: the note's text without `taken.lines`.

### 5.7 Tag changes (pure)

```ts
/** What the modal asks for: each changed tag, added or removed. Unchanged tags aren't in it. */
type TagChanges = ReadonlyMap<string, 'add' | 'remove'>;

/** The checkbox state after a toggle, given the state the tag started in (§2.8). */
function nextTagState(start: TagState, now: TagState): TagState;

/** `line` with `changes` applied: removals first, then additions in order. */
function applyTagChanges(line: string, changes: TagChanges): string;
```

---

## 6. Technical architecture

### 6.1 Components

```
                 ┌──────────────────────────────────────────┐
 metadataCache ─▶│ store.ts      snapshots, load, events    │
 vault events  ─▶│               onChange → schedule render │
                 └──────────────┬───────────────────────────┘
                                ▼
                 ┌──────────────────────────────────────────┐
                 │ cards.ts (pure)   buildCards: filter,    │◀── taskfilter.ts, taskorder.ts
                 │                   headings, rows         │
                 └──────────────┬───────────────────────────┘
                                ▼
 ┌────────────┐  ┌──────────────────────────────────────────┐
 │selection.ts│◀▶│ view.ts      ItemView: layout, focus,    │──▶ render.ts (DOM)
 │ (pure)     │  │              keys (Scope), state, undo UI│──▶ touch.ts  (long press, bar)
 └────────────┘  └──────────────┬───────────────────────────┘
                                ▼  actions
          ┌─────────────────────┼──────────────────────┐
     movemodal.ts          tagmodal.ts            editrow.ts
          ▼                     ▼                      ▼
      moves.ts (pure)     tagedits.ts (pure)      (prefix + text)
          └─────────────────────┼──────────────────────┘
                                ▼
                 writer.ts  readNote / writeNote ──▶ undo.ts
```

### 6.2 Files

```
src/tasks/manager/
  index.ts        overview comment; registerTaskManager(plugin): registerView,
                  command, ribbon icon
  view.ts         TaskManagerView extends ItemView: builds the layout, wires store,
                  header, keys, render scheduling, getState/setState
  header.ts       FilterHeader: the search field, both chip rows, the heading chip,
                  the view state
  list.ts         TaskList: the list element, rows by key, scroll anchoring, paging
  keys.ts         the view's Scope with the list keys, digits for the tag chips
  commands.ts     v, t and Mod+L on the targets, with the modal each opens
  opennote.ts     openNoteAt: the tab used last other than the view's own
  store.ts        TaskNoteStore: full load, incremental update, events, snapshots
  cards.ts        buildCards: rows and visible headings; headingsAbove,
                  headingChoices for the heading filter                    [tested]
  headingmodal.ts the heading filter modal
  selection.ts    cursor and selection by key, rekeying after a redraw     [tested]
  render.ts       DOM of cards, rows, heading lines, the hint line
  touch.ts        long press, floating bar
  movemodal.ts    the move target modal
  moves.ts        takeTasks, insertTasks, as text                          [tested]
  movetasks.ts    a move across notes: target first, then the sources
  deletetasks.ts  a delete across notes, with takeTasks
  actions.ts      tick, tag, edit and undo
  tagmodal.ts     the tag modal: a checkbox per tag, Space toggles, Enter applies
  tagedits.ts     tag state, the checkbox cycle, applying changes to lines [tested]
  editrow.ts      the inline edit field
  writer.ts       readNote, writeNote
  undo.ts         UndoStack
```

Each file stays under about 250 lines. `view.ts` is the one to watch: it holds layout and wiring only.

Changes outside the folder:

| File | Change |
|---|---|
| `tasks/taskfilter.ts` (new) | `normaliseQuery`, `matchesTags`, `matchesNote`, `matchesQuery`, `tagCounts`, `noteCounts`, moved out of `search.ts` and turned into plain functions over a `TaskFilter`. Tested. **Search tasks** uses them. |
| `tasks/taskorder.ts` (new) | `groupRank`, `groupedTasks`, moved out of `search.ts`. |
| `tasks/search.ts` | Uses the two modules above. `writeTaskMarker` stays where it is. **No change in behaviour.** |
| `tasks/taskitems.ts` | Adds `taskBody` and `setTaskBody`, the text after the checkbox (§2.9). |
| `tasks/listblocks.ts` | Adds the "set of start lines" variant of `listItemLines`. |
| `tasks/headingmove.ts` | Extracts the insert-after-section rule. |
| `shared/ui/filterbar.ts` (0.2) | A `ShortcutModifier` of `'none'`: the chip's key is the plain digit, and its tooltip and `aria-keyshortcuts` say so. The bar doesn't listen for keys itself, so a host that uses it calls `handleKeyDown` only where a plain digit can't be typing (the view's list). Other bars don't change. |
| `tasks/index.ts` | Calls `registerTaskManager(plugin)`, mentions the view in its overview, and adds `manager/` to "Where the code is". |
| `styles.css` | `ronald-task-manager-…` rules. Cards and pills reuse the variables in `docs/searchcards.md`. |
| `docs/commands.md` | Regenerated with `npm run commands`. |
| `AGENTS.md` | The layout line for `tasks/` mentions the task manager. |

**Dependency rules.** `manager/` imports from `tasks/` (its parent feature) and `shared/`, never from another feature. Nothing in `tasks/` outside `manager/` imports from `manager/`, except `index.ts`, which registers it. No `FEATURES` change in `eslint.config.mts` is needed.

### 6.3 The view

```ts
export const TASK_MANAGER_VIEW = 'ronald-task-manager';

export class TaskManagerView extends ItemView {
    navigation = false;
    getViewType(): string { return TASK_MANAGER_VIEW; }
    getDisplayText(): string { return 'Tasks'; }
    getIcon(): string { return 'clipboard-list'; }
    async onOpen(): Promise<void> { /* layout, store.load(), keys, first render */ }
    async onClose(): Promise<void> { /* store and undo dropped; events go with the view */ }
    getState(): Record<string, unknown> { /* { query, tags, notes, heading } */ }
    async setState(state: unknown, result: ViewStateResult): Promise<void> { /* restore */ }
}
```

- `plugin.registerView(TASK_MANAGER_VIEW, (leaf) => new TaskManagerView(leaf, plugin))`. Settings are read through `plugin.settings` when needed, never copied, following the AGENTS rule.
- **Keys:** `this.scope = new Scope(this.app.scope)` (`View.scope`, since API 1.5.7). This is active while the view has focus. A letter handler first checks whether the focus is in an `input` or `textarea` and, if so, lets the key through.
- **Chip keys:** list keys in the scope, like the others: `1`…`9` for the tag chips (the tag bar is made with modifier `'none'`, §6.2) and `a`/`s`/`d`/`f` for the GTD chips. The GTD bar gets no digit keys, and each GTD chip's tooltip names its letter. The view has no capture-phase `keydown` listener and binds no Mod+digit or Alt+digit, so those reach the app's hotkeys (0.1 bound Mod+1…9 here, which took the app's go-to-tab keys away).
- **`#`:** registered in the scope for the key `#` both without and with Shift, since the scope compares modifiers exactly and most layouts need Shift for it.
- **Paging:** →/← and PageDown/PageUp are list keys. `TaskList.page` takes the task line nearest one page (the visible height less a row) below or above the cursor's, and scrolls the list by as much as the cursor moved, so the cursor keeps its place on screen. The cursor always moves a whole page, also where the list can scroll less than that.
- **Focus:** the list container has `tabindex="0"`. The cursor is drawn by the view (a class plus `aria-activedescendant`), not by moving DOM focus row by row.
- **Header action:** `this.addAction('undo-2', 'Undo', …)`, disabled while the stack is empty.

### 6.4 Shared filter

```ts
interface TaskFilter {
    query: string;                    // already normalised
    tags: ReadonlySet<string>;        // active tag chips
    notes: ReadonlySet<string>;       // active GTD chips
}

function matchesFilter(task: TaskItem, filter: TaskFilter): boolean;
function tagCounts(tasks: readonly TaskItem[], filter: TaskFilter, chips: readonly FilterChip[]): Map<string, number>;
function noteCounts(tasks: readonly TaskItem[], filter: TaskFilter, chips: readonly FilterChip[]): Map<string, number>;
```

`TaskSearchModal` and `TaskManagerView` both use these. There is then one definition of "what matches".

---

## 7. UI and visual design

### 7.1 Cards and rows

- The cards follow `docs/searchcards.md` in look: the background, border, radius, shadow, the faint line between rows, the sticky group title, the GTD icon and the task pills. A view isn't bound to a suggestion list, so a card **is** an element here (`.ronald-task-manager-card`), not drawn by its rows. The visual tokens are the same.
- **Task line:** the flex layout of `.ronald-task-body`. The text is on the left, the pills on the right, and they wrap under the text when space runs out.
- **Own tag pill:** as in the search. **Inherited tag pill:** the same, at `--text-faint` with a transparent background.
- **Heading line:** `--text-normal`, bold, `--font-ui-small` (`--font-ui-medium` on the phone), on a band of `--text-normal` mixed 9% into the card's `--background-secondary`: darker than the rows in a light theme, lighter in a dark one, and unlike the cursor's hover colour. The text sits in the middle of the band. Muted and smaller, without a band, was too faint to see. It has a pointer cursor over the whole line, since a click filters on it, and no other hover state. The heading of the active filter has its text in `--text-accent`, so you can see which one a click would clear.
- **Heading chip:** drawn like an active `FilterBar` chip, with `›` before the name and an `x` icon button (`aria-label` "Clear heading filter") after it, on a row of its own under the chip rows.
- **Tag modal:** a `Modal` with the classes of a suggestion prompt (`prompt`, `prompt-input`, `prompt-results`, `suggestion-item`), not a `SuggestModal`, which closes on a choice and keeps its highlighted row to itself. Each row is an Obsidian checkbox (`input[type=checkbox]`, `indeterminate` for mixed) before the tag. The footer holds the change count in `--text-muted` and a **Apply** button with `mod-cta`.
- **Cursor row:** an inset 1px `--text-muted` ring; 2px of `--text-normal` at 70% while the list has focus. `--background-modifier-hover` behind it when it isn't selected.
- **Selected row:** a 3px `--interactive-accent` bar on the left and `rgba(var(--interactive-accent-rgb), 0.1)` behind it.
- The bar and the ring are both inset box shadows, so nothing shifts. Each sits in a custom property of its own (`--ronald-task-bar`, `--ronald-task-ring`) that one `box-shadow` combines, so a row can have both.
- **Done row:** the green tint of the search.

### 7.2 Header area

The search field and both chip rows stay at the top of the view (sticky) while the cards scroll. The group titles stick just under them.

### 7.3 Responsive behaviour

- **Narrow** (sidebar or phone, under 400px of view width, a container query): the chip rows scroll sideways instead of wrapping, without a scrollbar. The pills stay on the task's line, so a task is one line.
- **Mobile:** compact, following the compact-UI preference. Rows have no minimum touch height (5px padding, about 27px high at 390px), and the group titles and headings have little padding. Headings are a size up (`--font-ui-medium`). The floating bar sits 12px above whatever covers the bottom of the view: the home indicator, and Obsidian's own toolbar where it floats over the view (on iOS). That is Obsidian's `--view-bottom-spacing` with the floating navigation bar (as Bases uses it), or `--native-toolbar-clearance` with the native iOS toolbar, kept in `--ronald-bottom-clearance`. The list gets bottom padding as tall as the bar plus that clearance, so the last task can scroll out from under both.

### 7.4 Theme

Only Obsidian CSS variables are used. Light and dark both work without extra rules. Classes are prefixed `ronald-task-manager-`.

### 7.5 Accessibility

- The list is `role="listbox"` with `aria-multiselectable="true"`. A task line is `role="option"` with `aria-selected`. A heading line is `role="presentation"`, and the card title is `role="heading"`.
- The cursor is announced through `aria-activedescendant`.
- Floating bar buttons, the heading chip's ✕ and the undo action have `aria-label`s.
- A tag modal row has `aria-checked` `true`, `false` or `mixed`.
- The selection doesn't rely on colour alone: the bar on the left is a shape too.

---

## 8. Errors and edge cases

| Situation | Behaviour |
|---|---|
| Task folder not set or missing | Empty state with the hint to set it. The view stays usable once the setting is fixed and the view reopened. |
| A target line changed or vanished before a write | That task is skipped. The notice names how many were skipped. Other tasks proceed. |
| The same task line occurs twice in a note | `findTaskLine` uses the line hint. If that fails, it is "not found" and skipped, never guessed. |
| The note is open with unsaved typing | `freshCache` saves the editor first. The write goes through the editor. |
| The note changes between reading and writing | The guarded write fails for that note. For a move, the notice says "copied to X but left in Y too" (§3.4). For a tag, edit or tick, nothing is written for that note. |
| The target heading is removed while the move modal is open | Nothing is written. Notice: "Heading 'Werk' is no longer in overview". |
| The target note is deleted while the move modal is open | Nothing is written. Notice: "overview is gone". |
| `freshCache` times out | That note is skipped. Notice: "… is still being saved; try again". |
| A moved parent has filtered-out subtasks | They move along: the subtree in the note is the unit. |
| A target and its ancestor are both selected | The block moves once, with the ancestor. |
| Tasks inside a callout or blockquote | They are listed (the metadata cache has them) and can be tagged, edited and ticked. A **move** or a **delete** skips them with a notice, as **Move open tasks to overview** leaves indented roots alone, because taking `>`-prefixed lines out of a quote isn't safe. |
| An edit is saved as empty | Nothing is written. Notice (§2.9). |
| An invalid typed tag (spaces, only digits, `#` alone) | No "Add" row is offered. |
| Undo after the note changed | Refused as a whole. The action stays on the stack (§3.9). |
| `#` with hidden selected tasks | They are deleted too, and the notice counts them: "Deleted 3 tasks (1 hidden)". Mod+Z puts them back. |
| A deleted task's note changes before Mod+Z | Undo is refused for the whole delete, as for any action. The tasks stay deleted; the note's own history (or **File recovery**) still has them. |
| The tag modal is closed with changes not applied | Escape and clicking outside write nothing. |
| A tag cycled back to its starting state | Not a change: it isn't written and isn't counted in the footer. |
| The heading filter's name is in no note any more | The chip stays; the list says "No tasks match" (§2.10). |
| A heading filter and a GTD chip that exclude each other | "No tasks match", as for any two filters. |
| `1`…`9` while the search field has focus | The digit is typed. The chips take digits only in the list. |
| → on the last page, ← on the first | The cursor goes to the last or the first task. Nothing scrolls. |
| The view is closed during a write | The write completes. Nothing is rendered. |
| Plugin unload | Events, DOM listeners and the scope go with the view (`registerEvent`, `registerDomEvent`). The view type is unregistered by Obsidian on unload. |
| A big change burst (Sync pulling many notes) | Debounced to one render. Each note is rebuilt once per `changed`. |

---

## 9. Settings

No new settings. The view uses existing ones, read when needed:

| Setting | Used for |
|---|---|
| **Task notes folder** | Which notes are listed and offered as move targets. |
| **Note for today / someday / overview / inbox** | The GTD roles, the card order, the GTD chips, Alt+A/S/D/F in the move modal. |
| **Task filter tags** | The tag chips, and the first tag candidates. |
| **Tags to insert at end of line** | Tag candidates. |
| **Tag for today** (and the others) | Tag candidates. |

---

## 10. Non-functional requirements

- **Performance.** Opening the view reads only the task notes (no vault scan). With 30 notes and 500 tasks: open to first render under 200 ms, a render after a change under 50 ms. No work at plugin load beyond `registerView`, the command and the ribbon icon.
- **Reliability.** No action leaves a task in neither note. Every write is guarded by the text it was computed from.
- **Data integrity.** Only the lines an action targets change, plus the blank-line tidying `withoutLines` already does on a move. Indentation style (tabs or spaces) of lines that don't move is never touched.
- **Privacy.** Everything stays local. No network calls.
- **Maintainability.** Pure logic (`cards`, `selection`, `moves`, `tagedits`, `taskfilter`) imports no values from `obsidian` and has `node:test` tests next to it. Lint count doesn't go up.
- **Compatibility.** Desktop and mobile. All APIs used exist in `minAppVersion` 1.13.0.

---

## 11. Acceptance criteria

Checked in the TestVault (`VAULT_OBSIDIAN="$VAULT_TEST" ./to-vault.sh`) and with `npm test`.

**Opening and display**

1. **Open task manager** opens a "Tasks" tab in the main area. Running it again with the view open shows that tab and doesn't open a second one.
2. The cards come in the order today, someday, overview, inbox, then the other task notes by name. Each has the same tasks, in the same order, as **Search tasks** shows with no query.
3. A task under `## Werk` in today is shown below a "Werk" heading line in today's card. A heading whose section has no open tasks isn't shown.
4. The cursor can't land on a heading line with ↓/↑, `j`/`k` or a click.
5. An inherited tag is shown faint. An own tag is shown as a normal pill.
6. The query and active chips are back after Obsidian restarts with the view open.

**Synchronisation**

7. Typing a new task in an editor shows it in the view within 1 s of the editor saving, without any action in the view.
8. Ticking a task off in an editor removes it from the view.
9. Renaming a task note changes its card title. Moving a note out of the task folder removes its card.
10. After an external edit above a selected task, that task is still selected, and the cursor is still on the same task.

**Selection**

11. `x` toggles the cursor task in the selection. Mod+A selects all visible tasks. Escape clears the selection.
12. With a selected task filtered out, the hint says "(1 hidden)", and `t` changes that task too.
13. On the phone, a tap selects a task and the floating bar appears with the count. More taps toggle other tasks. Clearing the last one hides the bar. A long press opens the task's note at its line.

**Moving**

14. `v`, then Alt+F, moves the selected tasks with their subtasks to the end of inbox. They disappear from their old cards and show at the end of inbox's card.
15. `v`, typing "werk", then Enter, moves the tasks to the end of that heading's section, above the blank line before the next heading.
16. A selected subtask without its parent arrives outdented to the top level.
17. A parent and its child selected together arrive once, nested as before.
18. Changing a selected task in an editor while the move modal is open, then picking a target, moves the other tasks. The notice reports 1 not found, and the changed task stays where it was.
19. A move from a note open in an editor with unsaved typing keeps that typing.

**Tagging**

20. `t` with three tasks, of which two have `#prio`, shows `#prio` as mixed `[–]`. Space ticks it; Enter adds `#prio` to the third only.
21. `t` again, then Space on `#prio` (now ticked, so it empties) and Enter, removes it from all three. A `^blockid` at the end of a line stays last.
22. Typing "nieuw" and pressing Enter adds `#nieuw`. Typing "12" offers no "Add" row.

**Editing**

23. Enter on a task shows its line after the checkbox, tags included. Changing it and pressing Enter writes exactly `indent + "- [ ] " + text` to that line.
24. Escape writes nothing. Saving empty text writes nothing and shows the notice.
25. When the task's line changed in the note meanwhile, saving writes nothing and puts the typed text on the clipboard.

**Ticking off**

26. Mod+L on two open tasks ticks both. They stay visible and tinted green until the query changes.

**Undo**

27. After a move from today and inbox to overview, Mod+Z puts all three notes back exactly as they were.
28. After a move followed by an edit in the target note, Mod+Z writes nothing and says which note changed.
29. In a note open in an editor, the editor's own undo reverts a tag the view added.

**Regression**

30. **Search tasks**, **Move line(s) to heading** and **Move line(s) to …** behave as before. Their tests pass, and new tests cover `taskfilter`, `cards`, `selection`, `moves` and `tagedits`.
31. `npm run lint` reports no more problems than before. `docs/commands.md` lists `open-task-manager`.

**0.2: chip keys**

32. With the list focused, Mod+1, Mod+2 and Mod+3 switch tabs as they do in an editor. The task manager loses the focus and its chips don't change.
33. With the list focused, `2` toggles the second tag chip. In the search field, `2` is typed.

**0.2: paging**

34. With 100 visible tasks, → moves the cursor about one screen down and scrolls the list with it. ← brings it back to about the same task. → on the last page puts the cursor on the last task.
35. Paging leaves the selection as it was.

**0.2: heading filter**

36. `h` lists "Werk" once, though today and overview both have a `## Werk`. Picking it shows the Werk sections of both notes and nothing else, and the chip "› Werk ✕" appears.
37. A task under `### Klant` inside `## Werk` is shown with the Werk filter on.
38. With the filter on, pressing the `a` chip key shows only today's Werk section. The chip counts change to match.
39. Clicking the ✕, or the Werk heading line, clears the filter. Clicking another heading line filters on that one.
40. The heading filter is back after Obsidian restarts with the view open.

**0.2: tag modal**

41. In the tag modal, `t`, "pri", Space, "thu", Space and Enter add `#prio` and `#thuis` to every target, as one action: Mod+Z takes both off.
42. A mixed tag cycles mixed → ticked → empty → mixed with Space. Left at mixed, Enter writes nothing for it.
43. Escape after toggling writes nothing.
44. On the phone, tapping rows toggles them and **Apply** writes them.

**0.2: deleting**

45. `#` on a task with two subtasks deletes all three lines, and the notice says "Deleted 1 task with 2 subtasks". Mod+Z puts them back in place.
46. With three selected tasks in two notes, `#` deletes all three; Mod+Z restores both notes.
47. On the phone, the floating bar's **Delete** button does the same as `#`.

---

## 12. Scope

### MVP (0.1, implemented)

The view; cards with heading lines; search and chips; live sync; cursor and selection; `x`, `v`, `t`, Enter, Mod+L, `o`, Mod+Z; the move and tag modals; edit mode; the undo stack; mobile long press and floating bar.

### 0.2

Deleting with `#` and the bar's **Delete**; paging with ←/→; the heading filter (`h`, the heading chip, clicking heading lines); chip keys `1`…`9` in place of Mod+1…9, and no more Alt+1…4; the tag modal with checkboxes.

### After 0.2

`obsidian://ronald-task-manager`, which opens the view filtered: `query`, `tags`, `notes` and `heading` set the search field, the chips and the heading filter. A link with any of them sets all four; the bare URI keeps the view's filters, as the command does.

### Future

- Redo.
- Shift+↑/↓ to extend the selection over a range.
- A chip or key to show finished tasks.
- Moving tasks to non-task notes (project notes), behind an explicit choice in the move modal.
- Reordering within a card (Alt+↑/↓) and drag and drop.
- Estimates as their own cell, and a total per card.
- Several heading filters at once.

### Out of scope

- Any database, index file or stored task metadata.
- Creating tasks from the view (**New task** creates).
- Due dates, priorities or recurring tasks beyond tags.
- Changing **Search tasks** beyond the refactors in §6.2.
- Tasks outside the task folder.

---

## 13. Implementation sequence

Each phase ends with `npm test`, `npm run lint` and a deploy to the TestVault.

### 13.1 Version 0.2

1. **Chip keys.** The `'none'` modifier in `filterbar.ts`; digits and no Mod/Alt digits in `keys.ts`; drop the capture listener from `header.ts`. *Deliverable:* criteria 32–33. Done first, since it gives the app's keys back.
2. **Paging.** Page positions in `list.ts`, →/← and PageDown/PageUp in `keys.ts`. *Deliverable:* criteria 34–35.
3. **Deleting.** `deletetasks.ts` on top of `takeTasks`, the `#` key, the bar's **Delete** button, the undo action. *Deliverable:* criteria 45–47.
4. **Tag modal.** `nextTagState` and `applyTagChanges` in `tagedits.ts` with tests, then `tagmodal.ts` rebuilt with checkboxes and the footer. *Deliverable:* criteria 20–22, 41–44.
5. **Heading filter.** `headingsAbove` and `headingChoices` in `cards.ts` with tests, `headingmodal.ts`, the heading chip and view state in `header.ts`, clicks on heading lines in `render.ts`. *Deliverable:* criteria 36–40.
6. **Documentation.** The overview in `manager/index.ts`, the keys table in `view.ts`, the TestVault's `testvault-handleiding.md`.

### 13.2 Version 0.1 (done)

1. **Refactor, no behaviour change.** Add `taskfilter.ts` and `taskorder.ts` with tests, and have `search.ts` use them. Add the start-line variant to `listblocks.ts` and extract the section rule from `headingmove.ts`, with tests. *Deliverable:* identical **Search tasks** and move commands; compare the command list before and after.
2. **Read-only view.** `index.ts`, `view.ts`, `store.ts`, `cards.ts`, `render.ts`: the command, ribbon icon, cards with heading lines, search and chips, live sync, view state. *Deliverable:* criteria 1–10.
3. **Cursor, selection, opening.** `selection.ts`, keys, mouse, `o`/Mod+Enter, hint line. *Deliverable:* criteria 11–12.
4. **Writing.** `writer.ts` and `undo.ts`, then Mod+L, the tag modal with `tagedits.ts`, and edit mode. *Deliverable:* criteria 20–26, 29.
5. **Moving.** `moves.ts` and `movemodal.ts`, wired to the writer and the undo stack. *Deliverable:* criteria 14–19, 27–28.
6. **Mobile.** `touch.ts`: tap to select, long press to open, floating bar, narrow layout. *Deliverable:* criterion 13 on a phone.
7. **Documentation.** The overview in `manager/index.ts` and `tasks/index.ts`, `AGENTS.md` layout, `docs/commands.md`, and a section in the TestVault's `testvault-handleiding.md` with notes to try it on. *Deliverable:* criteria 30–31.

---

## Recommended architectural decision

A custom `ItemView` as the sub-feature `src/tasks/manager/`. It keeps a display-only snapshot of the task notes, updated note by note from `metadataCache` `changed` events. Every write goes through one writer that re-reads the note, finds each line again, and edits it through the open editor or `vault.process`. The view reuses `tasks/` logic (task items, list blocks, tag lines, GTD notes, filter bar), and moves the filter and order rules it shares with **Search tasks** into modules of their own instead of copying them.

## Most important implementation principle

Never write from the snapshot. Every action re-reads the note, finds its lines by their text, writes only if the note is still what it read, and writes a move to the target before removing it from the source. Then no change made elsewhere in the meantime can be overwritten or lost.
