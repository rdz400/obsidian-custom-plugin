# Task manager

| | |
|---|---|
| Project | Plugin van Ronald: task manager view |
| Version | 0.10 |
| Status | 0.1 agreed on 2026-12-05 and implemented. 0.2 agreed and implemented on 2026-12-06: deleting (`#`), paging (←/→), the heading filter (`h`), chip keys without Mod, and the tag modal with checkboxes. Phone behaviour of 0.2 (criteria 44, 47) not checked on a phone yet. 0.3 implemented on 2026-12-06: `obsidian://ronald-task-manager` (§2.12), and a blank line below a heading when tasks move under it (§3.4). 0.4 agreed and implemented on 2026-12-06: clearing today with `c` and `b` (§2.13, §3.10); header actions not checked on a phone yet (criterion 60). 0.5 agreed and implemented on 2026-12-07, checked in the TestVault on the desktop; the phone (criteria 79, 80) not yet: empty headings (§2.14), ticked tasks leave at once (§3.7), block ids (§2.16), clearing all filters (§2.15), headings told apart from the cursor, now the focus (§7.1), and the consistency windows (§4.5). 0.6 agreed and implemented on 2026-12-08, checked in the TestVault on the desktop; the phone (criteria 90, 93) not yet: projects under the task (§2.17), setting them with `p` (§3.11) and filtering on them with `P` (§2.18). 0.7 agreed and implemented on 2026-12-11, checked in the TestVault on the desktop; the phone (criterion 100) not yet, and the keyboard focus moving (criteria 98, 99) only with synthetic events, as the TestVault's window wasn't in front: the focus in place of the cursor, a focus ring that can be dismissed, and none when the view opens (§2.4). 0.8 agreed and implemented on 2026-12-12: the level chips `q`, `w`, `e` (§2.19), with empty headings moving from `e` to Shift+H (§2.14). Also on 2026-12-12 the GTD tags (**Tag for today** and the others) were removed: `c` no longer takes a tag off, and the tag modal no longer offers them. 0.9 agreed and implemented on 2026-12-12, checked in the TestVault on the desktop: `?` shows every key in an overlay (§2.20), and the line under the list keeps only the selection count. 0.10 agreed and implemented on 2026-12-13: Shift+↓/↑, Shift+→/← and Shift+click extend the selection over a range (§2.4) |
| Platform | Obsidian desktop and mobile (`isDesktopOnly: false`, `minAppVersion` 1.13.0 is enough) |
| Technology | TypeScript, Obsidian plugin API (`ItemView`, `Scope`, `MetadataCache`, `Vault.process`), esbuild, `node:test` |
| Code | `src/tasks/manager/`, a sub-feature of `tasks/` |
| User guide | `docs/taskmanager.md` |

---

## 1. Overview

### 1.1 What it is

The task manager is a view that stays open in a tab. It lists the tasks of the task notes (the notes directly in **Task notes folder**) in cards, one per note, and lets you change their metadata from the keyboard: move them to another note or heading, tag them, edit their text and tick them off. It is a place to work with tasks for a while, not a search you open, use once and close.

### 1.2 Problem it solves

**Search tasks** finds a task quickly, but it is a modal: it closes on Enter, it can do only one thing to a task (tick it off), and it doesn't see changes made while it is open. Today, sorting the inbox means opening each note, selecting lines and running **Move line(s) to …** or **Toggle #tag** one note at a time. The task manager does that work across all task notes from one screen.

### 1.3 Main concept

- It looks like **Search tasks**: the same search field, the same chips and the same cards in the same order. Inside each card the note's headings are shown as lines too.
- Single keys act on the focused task, or on the selected tasks: `x` selects, `v` moves, `t` tags, `p` sets the project (0.6), `#` deletes, Enter edits. `c` and `b` clear today: to overview, or to the Later section of today (0.4).
- The Markdown is the only data. The view keeps no state of its own about tasks. It reads the notes, shows them, writes changes back to the lines, and redraws when a note changes, whoever changed it.

### 1.4 Principles

1. **The note is the source of truth.** The view holds a copy of what it last read and nothing more. Every write finds its line again in the note as it is now. When that line isn't there, it writes nothing.
2. **Always in step.** A change to a task note (from the view, an editor, Sync, another command) shows in the view without a manual refresh. §4.5 lists the only moments the two can differ, and how each closes.
3. **Straightforward.** A handful of keys, a few small modals (move, tag, heading; 0.6: project, project filter), no new settings.
4. **Separate but not duplicated.** The view is its own sub-feature with its own files. It reuses the task model, list block logic, tag line logic, GTD notes and filter bar of `tasks/` and `shared/` instead of copying them.
5. **Nothing gets lost.** A move writes to the target before it removes from the source. A delete can be undone. Undo is all-or-nothing.
6. **The app's keys stay the app's.** The view binds no Mod+digit or Alt+digit, so Mod+1…9 switches tabs here as it does everywhere else.

---

## 2. User experience

### 2.1 Opening it

- Command **Open task manager** (`plugin-van-ronald:open-task-manager`, icon `clipboard-list`) and a ribbon icon with the same icon and name.
- There is at most one task manager. When one is open, the command shows it (`workspace.revealLeaf`) and focuses its list. Otherwise it opens in a new tab in the main area (`getLeaf('tab')`). You can drag it to a sidebar. It works there too, with the narrow layout (§7.3).
- A link can open it too, filtered (§2.12).
- The tab title is "Tasks" and its icon is `clipboard-list`.
- The query, the active chips, the heading filter, (0.5) **empty headings** and (0.6) the project filter are part of the view state. They survive closing and reopening Obsidian. The selection and the focus don't.

### 2.2 Layout

```
┌─ Tasks ─────────────────────────────────── ⊘ ☼ ⤓ ↶ ┐   tab header; actions: clear filters (0.5), to overview, to Later, undo
│ Search tasks…                                      │   search field
├────────────────────────────────────────────────────┤
│ (#buiten 2) (#thuis 3) (#project 5)                │   tag chips, 1…9
│ (#p0 2) (#p1 6) (#p2 4)                            │   level chips, q/w/e (0.8)
│ [today 6] [overview 14] [inbox 5] [someday 9]      │   GTD note chips, a/s/d/f
│ › Werk ✕   ▢ 2612-verbouwing ✕                     │   heading chip, h; project chip, P (0.6); only while active
├────────────────────────────────────────────────────┤
│ ☀ today                                            │   sticky group title
│ ────────────────────────────────────────────────── │
│   Bel Jan over de tuin                        p0   │   task
│   ↳ Nummer opzoeken                           p0   │   subtask; "p0" faint = inherited
│   Werk                                             │   heading line, not selectable
│  ▌Offerte sturen [[Tuin]]               werk p1    │   selected (accent bar + tint)
│  ▌ ▢ 2612-verbouwing                               │   its project, below the text (0.6)
│   Factuur nakijken \20                    werk ⛓   │   focused row (focus ring, 0.7); ⛓ = block id (0.5)
│   Thuis                                            │   empty heading, unfiltered only (0.5)
│ ────────────────────────────────────────────────── │
│ ▤ overview                                         │
│ ────────────────────────────────────────────────── │
│   Fiets naar de maker                              │
│ ────────────────────────────────────────────────── │
│ …                                                  │
├────────────────────────────────────────────────────┤
│ 1 selected                                         │   selection count (desktop only, while something is selected; 0.9)
└────────────────────────────────────────────────────┘
```

From top to bottom:

1. **Search field.** Narrows the list as you type, with the same matching as **Search tasks** (§4.2).
2. **Chips.** The `FilterBar` rows of **Search tasks**: the tags in **Task filter tags** (`1`…`9` in the list; a task needs all active tags) and the GTD notes (`a`, `s`, `d`, `f` in the list; a task may be in any active one). Each chip has a count. Unlike **Search tasks**, the chips have no Mod or Alt keys (§2.5).
3. **Heading chip.** Only while a heading filter is active (§2.10): "› Werk" with a ✕ that clears it. It takes no space otherwise. 0.6: the project filter's chip sits in the same row (§2.18).
4. **Cards.** One per task note with visible tasks. Each card has a sticky title above it: the GTD role with its icon ("today"), or the note's name. The order is the order of **Search tasks**: GTD notes in chip order, then the other task notes by name. Inside a card, the rows are in note order and are either **task lines** or **heading lines**.
5. **Selection count** (desktop only, while something is selected): "3 selected (1 hidden)". Until 0.9 this was the hint line, which listed the main keys after the count; the keys are in the overlay `?` shows now (§2.20).

### 2.3 Rows

**Task line.** Rendered like a row of **Search tasks** (`renderSuggestion` in `search.ts`):

- Subtasks start with the `corner-down-right` arrow, indented by depth (capped at 4).
- The text comes from `taskText`. Wikilinks stay in place, styled as links (`textParts`).
- Tags appear as pills after the text. **Own tags** (on the task's own line) are normal pills. **Inherited tags** (from a parent item) are faint. This difference matters here because `t` can remove only own tags.
- A finished task is never listed (0.5, §3.7).
- A block id at the end of the line isn't part of the text: the row shows a faint icon for it instead (0.5, §2.16).
- A link to a project isn't part of the text either: the project shows on a line below it (0.6, §2.17).

**Heading line.** A heading of the note, shown in the card as a line of its own:

- It shows the heading's text in bold, in the normal text colour, drawn as a tab on a fill of its own with a rule in the primary colour on the left, as the vault's `kleur` snippet draws headings, so it stands out from the task lines. Every heading starts at the left edge, whatever its level, and its text lines up with the tasks' text (§7.1).
- It isn't selectable. The focus skips it and `x` never lands on it.
- A click (a tap on the phone) filters the list on that heading (§2.10). A click on the heading of the active filter clears it. Mod+click, or a long press on the phone, opens the note at that heading. The card title still opens the note at its top.
- **Which headings show.** While the list is unfiltered and **empty headings** are on (0.5, §2.14), every heading of every card. Otherwise a heading shows when its section has at least one visible task. The section runs to the next heading of the same or a higher level, so a `##` whose tasks all sit under its `###` is shown too, which keeps the structure readable.

### 2.4 Focus and selection

- The **focus** is one task line, or none. It is marked with a focus ring (§7.1). The view opens with no task focused. (0.7: until 0.6 this was the **cursor**, a shade that was always on some task. "Focus" is the term web UIs use for the element the keys act on.) The list itself keeps the **keyboard focus** (DOM focus) and points at the focused task with `aria-activedescendant` (§6.3), so "focus" in this spec is the task and "keyboard focus" the element.
- **Getting the focus.** ↓, ↑, `j`, `k`, →, ←, PageDown or PageUp with no task focused focuses the first task, whatever the direction. ↓ in the search field goes to the list and does the same. A click on a task line focuses it. On the phone a tap never focuses (§2.6), so no ring shows there.
- **Dismissing the focus** removes the ring and leaves the selection and every task as they are:
  - **Escape.** With no task focused, Escape clears the selection instead, so each press takes off one layer: first the focus, then the selection.
  - **A press outside the focused row**, with the mouse or a finger: elsewhere in the list (a heading line, the empty part), the header, another pane. A press on another task line focuses that one instead. A press on the focused row itself, its project line included, keeps it. So does a press in a modal or menu, on a notice, or on the list's scrollbar.
  - **The keyboard focus moving from the list to another element**: the search field (`/` or a click), a chip, a header action, another tab or pane. It stays for a modal the view opens (`v`, `t`, `p`, `h`, `P`), which acts on the focused task and shows it behind; for the edit field in the focused row (§2.9); and when you switch to another app, which moves the keyboard focus nowhere inside Obsidian.
- **Design decision (0.7): leaving the view dismisses the focus.** Opening a note with `o`, switching to another tab, or clicking into an editor dismisses it. Back in the view, no task is focused and ↓ starts at the first task again. This follows the rule "moving focus to another interactive element dismisses it" to the letter. The alternative was to keep the focus while the keyboard focus is outside the view, and dismiss it only for elements inside the view (the search field, a chip, a header action); that is close to how the cursor behaved until 0.6, when the keys went on where they left off. To change to it: in `wireDismiss` in `pointer.ts`, dismiss on `focusout` only when the new element is inside the view (pass it the view's `contentEl` and test `contains(to)`), on `pointerdown` only for targets inside the view, and drop the `active-leaf-change` handler; then update this paragraph, §8, criterion 99 and `docs/taskmanager.md`.
- The **selection** is any set of tasks, marked with an accent bar on the left and a light accent tint. Following the compact-UI preference, there is one cue per state and no checkboxes.
- **Focus and selection are independent.** Focusing a task never selects it, and dismissing the focus never deselects one. A selected focused row shows both cues: the tint and bar of the selection, and the ring, which is drawn apart from them so it never hides them.
- **Extending the selection (0.10).** Shift+↓ and Shift+↑ extend the selection over a range of visible tasks, as in a file list:
  - The range runs from its **anchor**, the task focused when it started, to the focus. Shift+↓ moves the focus one task down and selects every visible task from the anchor to it; Shift+↑ the same upwards. So with task 3 focused and nothing selected, Shift+↑ selects tasks 3 and 2 and focuses 2.
  - **Going back toward the anchor shrinks the range**: the visible tasks it passes are deselected again, and past the anchor the range grows the other way. A task that was selected before the range started stays selected.
  - **Only visible tasks** join the range: tasks the filter hides between the anchor and the focus are left as they are.
  - Shift+→ / Shift+← (and Shift+PageDown / Shift+PageUp) extend it a page, the focus and the list moving as for a page (§2.5). On the desktop, **Shift+click** on a task extends it to that task.
  - **With no task focused**, Shift+↓ or Shift+↑ focuses the first task and selects it, whatever the direction; Shift+click selects the clicked task and focuses it. The range starts there.
  - **The range ends** when the focus moves any other way (↓, a click, Escape, a task moving away), when the selection changes any other way (`x`, Mod+click, Mod+A, a command clearing it), and when the list changes (a filter, a task coming, going or moving; a redraw that leaves the list as it was keeps it). What it selected stays selected, also tasks a filter now hides. The next Shift+↓ starts a new range at the focus.
  - Paging, Mod+A and the range skip heading lines, as the focus does. The phone has no Shift: a tap selects, as before (§2.6).
- A command (`v`, `t`, `p`, `#`, Mod+L) acts on **the selection, or the focused task when nothing is selected**; with neither, it does nothing. Enter, `x` and `o` always act on the focused task, and do nothing without one.
- The selection survives filtering. A selected task that is filtered out stays selected, and the selection count under the list says so: "3 selected (1 hidden)". A command acts on hidden selected tasks too. The modal title says how many tasks it will change ("Move 3 tasks to…"), so nothing happens unseen. `#` has no modal: its notice says how many it deleted, hidden ones included, and Mod+Z puts them back.

### 2.5 Keyboard (desktop)

The keys work while the list has the keyboard focus. The view binds no Mod+digit or Alt+digit and doesn't listen for them, so the app's own hotkeys keep working while it has focus: Mod+1…9 goes to a tab, as everywhere else.

| Key | Does |
|---|---|
| ↓ / `j`, ↑ / `k` | Moves the focus to the next or previous task line, skipping heading lines and moving across cards. With no task focused, focuses the first task (0.7). |
| → / ←, PageDown / PageUp | Moves the focus a page down or up (below). With no task focused, focuses the first task (0.7). |
| Shift+↓, Shift+↑ | Extends the selection down or up by one task, from the anchor to the focus; back toward the anchor shrinks it. With no task focused, focuses and selects the first task (0.10, §2.4). |
| Shift+→ / Shift+←, Shift+PageDown / Shift+PageUp | Extends the selection a page down or up (0.10). |
| `x` | Selects or deselects the focused task. The focus stays put. |
| Mod+A | Selects every visible task. |
| Escape | Dismisses the focus and leaves the selection (0.7). With no task focused, clears the selection; with neither, does nothing. |
| `v` | Opens the move modal (§2.7). |
| `t` | Opens the tag modal (§2.8). |
| `p` | Opens the project modal: sets or removes the targets' project (0.6, §2.17). |
| `P` (Shift+P) | Opens the project filter (0.6, §2.18). |
| `#` | Deletes the targets, without asking (§2.11). |
| `h` | Opens the heading filter (§2.10). |
| `c` | Moves tasks in today to overview: the selected ones, or all of today you can see (§2.13). |
| `b` | Moves tasks in today to its Later section: the selected ones, or all of today you can see (§2.13). |
| `n` | Opens **New task** at the place of the one target, the selected task or else the focused one: its note and the heading above it. For several targets or none it opens as usual (2026-12-13, `docs/specs/newtask.md`). |
| Enter | Edits the focused task's text (§2.9). |
| Mod+L | Ticks the targets off; their rows leave the list at once (§3.7). |
| Shift+H | Shows or hides empty headings while the list is unfiltered (0.5, §2.14; `e` until 0.8). |
| `0` | Clears every filter: query, tag chips, level chips, GTD chips, heading filter (0.5, §2.15). |
| `o` | Opens the focused task's note at its line, in the tab used last other than the view's own (`openNoteAt` in `opennote.ts`). |
| Mod+Enter | The same, in a new tab. |
| `/` | Focuses the search field. |
| `?` | Shows every key in an overlay (0.9, §2.20). |
| Mod+Z | Undoes the view's last action (§3.9). |
| `1`…`9` | Toggles a tag chip: the digit is the chip's place in the row. |
| `q`, `w`, `e` | Toggles the level chip of `#p0`, `#p1` or `#p2`: the `letter`s in `LEVELS`, the row above the GTD letters (0.8, §2.19). |
| `a`, `s`, `d`, `f` | Toggles the GTD note chip of today, overview, inbox or someday: the `letter`s in `GTD_NOTES`, as in **Switch to GTD note**. |

In the search field, ↓, Enter and Escape move the keyboard focus to the list, and ↓ also focuses the first task (0.7). Every other key types into the field, digits included. Single keys never act while a text field has focus. So typing "thuis 2" searches, and ↓ then `2` toggles the second tag chip.

**`#`** and **`?`** are matched on the character typed, with or without Shift, so they are Shift+3 and Shift+/ on a US keyboard and whatever gives `#` or `?` on another layout (`typed` in `shared/ui/listscope.ts`).

**Paging.** A page is the list's visible height less one row. → moves the focus to the task line nearest one page below it (heading lines are skipped), and scrolls the list by as much, so the focused task keeps its place on screen. ← does the same upwards. Past the end of the list the focus goes to the last task, past the top to the first; where the list can't scroll that far, the focus still moves the whole page. With no task focused, → and ← focus the first task. The selection doesn't change. PageDown and PageUp do the same, so they move the focus instead of only scrolling under it.

**Mouse.** A click on a task line focuses that task and gives the list the keyboard focus. A press anywhere else dismisses the focus (§2.4). A click on a project below a task filters on it; Mod+click opens the project (0.6, §2.17). Mod+click focuses the task and toggles it in the selection. Shift+click extends the selection from the anchor to the clicked task and focuses it (0.10, §2.4); a Shift+press neither dismisses the focus nor starts a text selection. A double click edits the task. A click on a card title opens that note; Mod+click, or a middle click, opens it in a new tab. A click on a heading line filters on it; Mod+click opens the note there (§2.3).

### 2.6 Mobile

- **Tap** a task line: selects or deselects it, without focusing it, so the phone shows no focus ring (0.7: a tap moved the cursor too). Selecting is what the view is for, so it gets the quick gesture.
- **Long press** (500 ms, 10 px slop, the constants from `search.ts`): opens the task's note at its line. This is the other way round from **Search tasks**, where a tap opens.
- **Heading lines** work the same way: a tap filters on the heading, a long press opens the note there.
- **A project below a task** (0.6): a tap filters on it, without selecting the task. A long press opens the task's note, as anywhere on the row.
- The floating bar shows while anything is selected. Deselecting the last task hides it.
- **Floating bar.** While something is selected, a bar floats at the bottom of the view, above the mobile toolbar:

  ```
  ╭───────────────────────────────────────────╮
  │ 3   ⇥ Move   # Tag   ▢   ✎ Edit   ✓   🗑   ✕   │
  ╰───────────────────────────────────────────╯
  ```

  The count, then **Move** (`v`), **Tag** (`t`), **Project** (`p`, icon `folder`), **Edit** (only shown when exactly one task is selected; it edits that task, whichever task has the focus), **Done** (Mod+L), **Delete** (`#`, icon `trash-2`) and **Clear** (Escape). Every button is an icon only, with an `aria-label` ("Move", "Tag", "Project", "Edit", "Done", "Delete", "Clear selection"), and their side padding shrinks with the view, so the whole bar fits on a phone down to 320px (0.6: Move, Tag and Edit had a short label too, and Obsidian's wider phone button padding pushed Clear off the bar). Done, Delete and Clear sit at the right end of the bar.
- **Undo** is the `undo-2` action in the view header. It is visible on every platform and enabled only while there is something to undo.
- **Clearing today** (0.4) is two more actions in the view header, next to undo: `sunset` for `c` and `arrow-down-to-line` for `b` (§2.13). They are in the header rather than the floating bar, because they also work with nothing selected, when the bar is hidden, and the bar has no room for two more buttons. They are never behind a menu.
- **Clearing filters** (0.5) is a fourth header action, `filter-x`, left of `sunset` (§2.15). It is how the phone clears every filter at once. With four actions it must still not go behind a menu on a 390px-wide phone (criterion 79).
- **Empty headings** (0.5) have no control on the phone. The phone's view state is its own, so it shows them (the default) unless toggled there with a keyboard.
- The selection count under the list is hidden on mobile. The bar shows it.

### 2.7 Move modal (`v`)

A `SuggestModal` that lists where the tasks can go. It is the only place a move target is picked.

```
┌──────────────────────────────────────────┐
│ Move 3 tasks to…                         │
├──────────────────────────────────────────┤
│ ☀ today                        ⌥A        │  end of note
│     Werk                                 │  end of section
│     Thuis                                │
│ ▤ overview                      ⌥S        │
│     Uit vandaag                          │
│       [[20261204]]                       │  deeper heading, further in
│ ▤ inbox                         ⌥D        │
│ ⌛ someday                      ⌥F        │
│ 2612-verbouwing                          │  other task note, by name
│     Offertes                             │
└──────────────────────────────────────────┘
↵ move · ⌥A/S/D/F GTD note · esc cancel
```

- **Targets.** Every task note (it goes to the end of the note) and every heading in a task note (it goes to the end of that heading's section). The notes come in card order, each followed by its headings, indented by level as in **Move line(s) to heading**.
- **Typing narrows the list.** Every word must appear in "GTD role + note name + heading text" (`matchesQuery` in `shared/bullets.ts`); a GTD note is matched on its role ("today") and its file name both. So "ov uit" finds "overview › Uit vandaag", and "tod" finds today and its headings.
- **Alt+A/S/D/F** moves the tasks to the end of today, overview, inbox or someday straight away. These are the `letter`s in `GTD_NOTES`, shared with **New task** and **Switch to GTD note**.
- Enter or a tap moves the tasks to the highlighted target. Escape cancels.
- When it is done, a notice says "Moved 3 tasks to overview › Werk". The selection is cleared, and the focus, if a task had it, goes to the task that followed the first moved one.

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

- **Candidates**, deduplicated, in this order: the levels (0.8), **Task filter tags**, **Tags to insert at end of line**, then every other tag that is on a task in the task notes, most used first.
- **Checkbox.** Each tag starts in its state on the targets, counting own tags only (§3.5): ticked when every target has it, mixed (`[–]`) when some do, empty when none do. With one target there is no mixed state.
- **Toggling.** Space, or a click or tap on the row, toggles the highlighted tag. A tag that started ticked or empty flips between ticked and empty. A tag that started mixed cycles mixed → ticked → empty → mixed, as Gmail's label menu does. Back at mixed means "leave it as it is".
- **Typing** narrows the list; ↑/↓ move the highlight. Space never types, since a tag can't hold a space. After a toggle the query is selected, so typing the next tag replaces it: `t`, "pri", Space, "thu", Space, Enter.
- **A new tag.** When the typed text, normalised (`normaliseTag`: trimmed, no `#`, lower case), is a valid tag (`[\w/-]+`, not only digits) that isn't in the list, the last row is "Add #text". It comes after the tags that match, so typing part of a tag ("thu") highlights that tag (`#thuis`), not a new one. Toggling it ticks it, and from then on it is an ordinary row at the top of the list.
- **Enter**, or **Apply**, writes every change as one action and closes the modal: a ticked tag is added to the targets that lack it, an empty one is removed from the targets that have it, a mixed one is left alone. When nothing has been toggled yet, Enter first toggles the highlighted tag, so `t`, a tag name and Enter still tags in one go. The footer counts the tags that will change; **Apply** is disabled while that is 0.
- **Escape** closes without writing.
- The selection stays, so you can tag again right away with `t`.
- A notice says what changed: "Tagged 3 tasks: +#thuis −#week".

### 2.9 Edit mode (Enter)

- The focused task's row turns into a one-line text field. It holds the line as written after the checkbox, with tags, links and estimate exactly as they are: for `  - [ ] Bel [[Jan]] \20 #prio` it holds `Bel [[Jan]] \20 #prio`. The caret goes to the end of the text.
- **A block id is not in the field** (0.5): for `- [ ] Bel #prio ^abc123` it holds `Bel #prio`, and saving puts ` ^abc123` back at the end (§2.16). So a tag typed at the end lands before the id, and the id can't be changed or lost from the view.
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
│ All headings                             │  only while a filter is active, before typing
│ Werk                                  8  │
│ Thuis                                 3  │
│ Uit vandaag                           5  │
│ Offertes                              2  │
└──────────────────────────────────────────┘
↵ filter · esc cancel
```

- **`h`** opens a `SuggestModal` of the heading names in the task notes. Each name is listed once, matched with case ignored, in the order it first appears in the cards. Each has the number of tasks it would show with the current query and chips. Names that would show none aren't offered.
- **Typing** narrows the list (`matchesQuery`). Enter, or a click, sets the filter and closes. **All headings**, the first row while a filter is active and nothing is typed, clears it. With no names to offer, the modal says "No headings with tasks".
- **One at a time.** Picking another heading replaces the filter.
- **What matches.** A task passes when one of the headings it sits under has that name: its nearest heading above it, and every heading above that at a higher level. So "Werk" includes the tasks under a `### Klant` in a `## Werk` section. Tasks above a note's first heading never match.
- **It combines** with the query and the chips: a task has to pass all of them. The tag and GTD chip counts take the heading filter into account.
- **The heading chip** "› Werk ✕" sits under the chip rows while the filter is active. A click on the chip, its ✕ included, clears it. A click on a heading line sets the filter to that heading's name, or clears it when it is the active one (§2.3).
- The filter is part of the view state (§2.1). The selection survives it, as it survives the other filters (§2.4).
- When no task note has the heading any more, the chip stays and the list says "No tasks match", so the filter is never cleared behind your back.

### 2.11 Deleting (`#`)

- `#` deletes the targets at once, without a confirmation, as Gmail does. Mod+Z, or the header's undo action, puts them back (§3.9).
- A task goes with its whole subtree, as in a move (§3.4, §3.8).
- A notice says what went: "Deleted 3 tasks", "Deleted 2 tasks with 3 subtasks", or "Deleted 3 tasks (1 hidden)" when hidden selected tasks were among them. The hidden count counts only the hidden tasks that were deleted, not those that couldn't be found.
- The selection is cleared, and the focus, if a task had it, goes to the task that followed the first deleted one.
- On the phone, the floating bar's **Delete** button does the same (§2.6).

### 2.12 Opening from a link (0.3)

```
obsidian://ronald-task-manager?query=bel&tags=prio,vandaag&notes=today,inbox&heading=Werk&project=2612-verbouwing
```

- `obsidian://ronald-task-manager` does what **Open task manager** does: it shows the open view, or opens one in a new tab, and focuses its list.
- Every parameter is optional:
  - `query`: the text in the search field, as typed.
  - `tags`: comma-separated tag chips to switch on. Only tags in **Task filter tags** have a chip; others are ignored.
  - `notes`: comma-separated GTD note chips to switch on: `today`, `overview`, `inbox`, `someday`.
  - `heading`: the heading name to filter on, trimmed, as `h` sets it (§2.10).
  - `project` (0.6): the project's name to filter on, trimmed, as `P` sets it (§2.18); `-` for the tasks without a project.
- `tags` and `notes` are read as in the other links (`parseValues` in `shared/uri.ts`): a leading `#` is dropped and capitals are folded, so `tags=#Prio` works.
- **A link with any of them sets all of them** (0.6: five), and the ones it leaves out are cleared, so the same link always shows the same list. An empty parameter counts too: `?heading=` clears every filter.
- **The bare URI** keeps the view's filters, as the command does.
- A link never changes **empty headings** (§2.14): it isn't a filter.
- On a view that is already open, the new filters redraw the list and are saved with the view state (§2.1). The selection survives, as it survives any filter change (§2.4).
- The README lists the URI with the plugin's other `obsidian://` actions.

### 2.13 Clearing today (`c`, `b`) (0.4)

Today is cleared task by task: you decide what leaves and what stays. **Move open tasks to overview** stays as it is, for clearing all of today at once from its editor.

| | With a selection | Without a selection |
|---|---|---|
| `c` | The selected tasks in today go to the end of overview, under `## Uit vandaag [[<daily note>]]`, as the command does (without the today tag until 0.8). | Every visible open task in today outside Later goes there. |
| `b` | The selected tasks in today go to the end of today's **Later** section. | Every visible open task in today outside Later goes there. |

- **Without a selection, "all of today" is what you can see.** The keys act as if every visible open task in today's card were selected, Later excluded. So the filters choose what is cleared: with no filter, all of today; with the heading filter "Werk", today's Werk section; with the `#thuis` chip, today's `#thuis` tasks. Unlike `v`, `t` and `#`, `c` and `b` never fall back on the focused task alone.
- **Only tasks in today.** Selected tasks in other notes are left alone and stay selected; the notice counts them.
- **Later** is the heading "Later" in today (§3.10). It is a parking place: tasks you keep in today. `c` without a selection leaves it alone; a Later task you select does go with `c`. When today has no Later, `b` adds one at the end of today.
- **Finished tasks.** `c` leaves a task whose whole subtree is finished for **Move finished tasks to klaar**, as the command does. `b` moves a selected finished task like any other. Without a selection, only open tasks count, as only those are listed.
- A task goes with its whole subtree, as in a move (§3.4). The selection is cleared, the focus, if a task had it, goes to the task that followed the first moved one, and Mod+Z puts it all back.
- **Notices:** "Moved 3 tasks to overview", "Moved 2 tasks to Later". Problems follow as in a move: "; 2 not in today, left alone", "; 1 finished, left for klaar", "; 1 already in Later", "; 1 not found (changed meanwhile)". When there is nothing to do: "No selected tasks in today", "No open tasks in today", or "Already in Later".
- **Header actions** do the same on every platform (§2.6): `sunset`, "Move today to overview (c)", and `arrow-down-to-line`, "Move today to Later (b)".
- **Hint line:** `x select · v move · t tag · # delete · c clear · b later`.

### 2.14 Empty headings (Shift+H) (0.5)

Shows a note's whole structure, so you see where tasks can go and which sections are empty.

- **Unfiltered** means: the query is empty after normalising, no tag or level chip (0.8) is on and no heading filter is set. GTD chips don't count: with `a` on, today's card shows all of today's headings.
- **While unfiltered and on**, every heading of a note shows in its card: also one with no tasks under it, or only finished ones. A task note gets a card when it has a visible task **or at least one heading**; a note with neither still has none. Active GTD chips still limit the cards to their notes.
- **While filtered**, or off, the rule of 0.4 holds: only headings whose section has a visible task (§2.3).
- **Shift+H** toggles it (`e` until 0.8, when `e` became a level chip). It is on by default, kept in the view state (`emptyHeadings`, §2.1) and survives a restart. It is not a filter: `0` and links leave it alone.
- An empty heading line looks and acts like any heading line (§2.3): a click filters on its name (the list then says "No tasks match" when the name has no tasks), Mod+click or a long press opens the note there. The focus, `x`, paging and Mod+A skip it as they skip every heading line.
- With only heading lines in the list, there is no task to focus, and commands that need a target do nothing (§3.3). "No open tasks" shows only when no card is drawn.
- **Hint line:** adds `H empty headings · 0 no filters` at the end; it is cut off when narrow (§7.3).

### 2.15 Clearing all filters (`0`) (0.5)

- **`0`** in the list, or the header action `filter-x` ("Clear filters (0)"), clears the query, every tag chip, every GTD chip and the heading filter at once: one redraw, and the view state is saved (`requestSaveLayout`), as for any filter change.
- While no filter is set, the action is disabled (`is-disabled`, `aria-disabled`, as undo) and `0` does nothing. No notice either way.
- It leaves alone: the selection (it survives filtering, §2.4; hidden selected tasks become visible), the focus (its task is still listed, since clearing only adds rows; the list keeps it in view), **empty headings**, and the undo stack.
- In the search field `0` types a 0, as every digit does (§2.5).

### 2.16 Block ids (0.5)

A **block id** is `^id` at the end of a line, which a link (`[[inbox#^abc123]]`) or an embed points to. Obsidian only reads it as the last thing on the line, so anything written after it breaks every link to it.

- **Definition** (one, in `shared/markdown.ts`, used everywhere below): whitespace, `^`, then one or more of `[A-Za-z0-9_-]`, then only whitespace to the end of the line. `Bel ^abc morgen` has no block id. `\w` is kept (Obsidian itself allows no `_`): treating a few more endings as ids only keeps more text last, which is the safe side.
- **Display.** The id is not part of a task's text (`taskText` drops it), so it isn't shown as text and the query doesn't match it. **Search tasks** gets that too, and nothing else. A task line whose own line has a block id shows a small faint `link-2` icon after its tag pills (after the text when it has none), with tooltip and `aria-label` "Block ^abc123". It isn't clickable. Ids on sub-bullets or continuation lines aren't shown.
- **Never broken.** Every action that changes a task line keeps the id last, in the same characters:
  - tag (`t`): `addTag` writes before the id, `removeTag` takes a tag right before it with its space;
  - `c`: removing the **Tag for today** the same way (until 0.8, when that setting went);
  - edit (Enter): the field holds the text without the id, and saving appends the id with the whitespace that stood before it. When the typed text already ends with that same id, it isn't appended twice. A different `^xyz` typed at the end stays, before the real id, as plain text. Text that comes out unchanged writes nothing;
  - tick (Mod+L): only the checkbox changes;
  - move and delete: lines go whole, so the id goes with its line.
- **Links after a move to another note.** A block that moves to another note (`v` to another note, `c`) or is deleted (`#`) leaves its links pointing at the old note. The view doesn't rewrite them; it warns. For every block id on the lines a move or delete takes out of a note (task lines and subtree lines), it checks whether any note links to or embeds `<that note>#^id`, the note itself included (`[[#^id]]`). When some do, the notice adds "; links to 2 blocks still point to inbox" (a move) or "; links to 1 block now lead nowhere" (a delete, which Mod+Z puts back). A move within one note (`b`, `v` to a heading or the end of the same note) never warns: its links keep working. The check never stops or changes a move or delete.
- **The reported bug** ("the task manager puts the tag after the block id"). The note was right: `t` writes the tag before the id (`addTag`). Only the row was wrong: the id was part of the task's text, and the pills come after the text, so the new tag looked as if it stood after the id. Leaving the id out of the text (above) fixes it. Edit mode had a real version of the bug: its field held the id with the caret after it, so a typed ` #tag` did land after the id; the edit rule above fixes that.


### 2.17 Projects (0.6)

A task belongs to a project through a link to the project's note on its line: `- [ ] Offerte opvragen [[2612-verbouwing]] \20 #werk`. The view shows that link as the task's project, below the task, and sets it with one key.

**What a project is.** A note with `type: project` in its frontmatter, whatever its `status`. A closed project (klaar or geannuleerd; until 2026-12-12 a status with **closes the project** on in the setting **Project statuses**) still shows where a task links to it, but is never offered: not by `p`, not by `P` (§2.18).

**A task's projects.**

- **Own:** the wikilinks on the task's own line whose target, resolved as Obsidian resolves it (`getFirstLinkpathDest` from the task's note), is a project. A display text (`[[2612-verbouwing|verbouwing]]`), a path or a heading (`[[2612-verbouwing#Fase 1]]`) still makes it a link to the project. An embed (`![[…]]`) isn't a project link.
- **Inherited:** those of the list items the task hangs under, as **Search projects** counts them (`listLines`): a subtask under `- [ ] Verbouwing voorbereiden [[2612-verbouwing]]` belongs to that project too.
- **One project per task.** The view writes at most one project link on a line. It reads whatever is there: a line with links to two projects shows both and passes a filter on either; `p` replaces both by one.

**Display.**

- A project link is metadata, so it is left out of the task's text, wherever on the line it stands. Other links stay in place, as before. A task whose text is nothing but project links keeps them in its text, so no row is ever empty.
- Below the text, on a line of its own within the row, each project the row shows: a `folder` icon and the project's name (its file name), small and muted. Tags and the block icon stay on the first line.
- **Own** projects always show. An **inherited** project shows faint, and only when it isn't obvious: when the row the task hangs under in the list (the nearest task line above it in the same card with a smaller depth, no heading line in between) doesn't carry that project, own or inherited. Under a parent that shows `2612-verbouwing`, its subtasks show no project line. When a filter hides the parent, or the project comes from a plain bullet, which is never a row, the subtask shows it faint.
- A row without a project to show has no second line, so it keeps its height.
- **A click on a project** (a tap on the phone) filters on it (§2.18), or clears the filter when it is the project filtered on. Mod+click opens the project's note. The click doesn't focus the task or change the selection; on a row other than the focused one it dismisses the focus, as any press outside the focused row does (0.7, §2.4). A long press on the phone opens the task's note, as anywhere on the row.

**`p` sets the project** of the targets (§3.3): the selection, or the focused task.

```
┌──────────────────────────────────────────┐
│ Project for 3 tasks…                     │
├──────────────────────────────────────────┤
│ 2612-verbouwing                       ✓  │  picked last; ✓ = every target has it
│ 2611-tuin                                │  most open tasks first
│ 2609-fiets                               │
│ 2701-zomer                               │  then by name
│ No project                               │  only when a target has one of its own
└──────────────────────────────────────────┘
↵ set · esc cancel
```

- A `SuggestModal`. **Candidates:** the open projects (`ProjectSource.open`, read when the modal opens). Order: the project picked last in this view (kept in memory while the view is open), then by how many open tasks in the task notes belong to it (own or inherited), most first, then by name.
- **Typing** narrows the list (`matchesQuery` on the name), so "verb" finds `2612-verbouwing`.
- A ✓ marks the project every target already has as its own.
- **No project**, the last row, takes the project off. It is offered while at least one target has a project of its own, and it is matched on its words when typing.
- **Enter** or a tap sets it and closes: `p`, a few letters, Enter. Escape cancels. With nothing to offer, the modal says "No open projects".
- What it writes is in §3.11. A notice says what changed: "Set project of 3 tasks to 2612-verbouwing", "Removed the project from 2 tasks". The selection stays, as after `t`, so `v` can move the same tasks next.
- Without the projects feature (§6.2: no `ProjectSource`), no link is a project: there is no project line, and `p` and `P` do nothing.

### 2.18 Project filter (`P`) (0.6)

Narrows the list to the tasks of one project, in every task note at once, or to the tasks without a project.

```
┌──────────────────────────────────────────┐
│ Filter on project…                       │
├──────────────────────────────────────────┤
│ All projects                             │  only while a filter is active, before typing
│ Without project                      12  │
│ 2612-verbouwing                       8  │
│ 2611-tuin                             3  │
└──────────────────────────────────────────┘
↵ filter · esc cancel
```

- **`P`** (Shift+P) opens a `SuggestModal`. **Without project** comes first, then the open projects that tasks belong to. Each row has the number of tasks it would show with the current query, chips and heading filter; the projects come most first, then by name. A row that would show none isn't offered. Closed projects aren't offered.
- **Typing** narrows the list (`matchesQuery`). Enter, or a click, sets the filter and closes. **All projects**, the first row while a filter is active and nothing is typed, clears it. With nothing to offer: "No projects with tasks".
- **What matches.** A task passes when one of its projects, own or inherited, has the filtered name: the project's file name, case ignored. **Without project** lets through the tasks with no project at all, own or inherited.
- **It combines** with the query, the chips and the heading filter: a task has to pass all of them. The chip counts, the heading filter's counts and the project filter's counts each take the other filters into account.
- **The chip.** While the filter is set, a chip with a `folder` icon, the name ("2612-verbouwing", or "Without project") and an `x` sits in the row of the heading chip (§2.10), after it. A click on it clears the filter.
- A click on a project below a task sets the filter to that project, closed or open (§2.17).
- It is a filter like the others: while it is set the list isn't unfiltered (§2.14), `0` and the `filter-x` action clear it (§2.15), and it is part of the view state (§2.1) as `project`: the name, or `-` for without. A link sets it with `project=` (§2.12).
- When no listed task belongs to the project any more (all ticked off, or the project renamed), the chip stays and the list says "No tasks match", as for a heading (§2.10).
- The query still matches link targets (§3.2), so typing a project's name finds its tasks without the filter too.

### 2.19 Levels (0.8)

A level says how soon a task should be done: `#p0` very soon and not optional, `#p1` today or tomorrow, `#p2` the coming period. `docs/domain/task.md` defines them; they replace `#prio`, `#vandaag` and `#week`. The tags are fixed in the code (`LEVELS` in `src/tasks/levels.ts`), not a setting.

- **The row.** The level chips have a row of their own, between the tag chips and the GTD chips, so the rows stack as their keys do: digits, then `q w e`, then `a s d f`. Each chip is the tag's pill, `#p0`, `#p1`, `#p2`, with its count. The row is always there, also when no task has a level.
- **Keys.** `q`, `w`, `e` toggle the chips while the list has the focus, as `a`, `s`, `d`, `f` do the GTD chips. `e` was empty headings until 0.8; that is now Shift+H (§2.14).
- **What matches.** A task's level is the first level among its tags, own ones first, then inherited ones nearest first (`levelOf`): a subtask with a level of its own goes by that, one without by its parent's. Like the GTD chips, the level chips are OR'd: `q` and `w` together show the tasks of either level. They AND with the other rows, the query, the heading and the project filter.
- **Counts.** Each chip counts the tasks of its level that pass the other rows and the query (`levelCounts`), as the GTD chips do.
- **Filter.** The level chips count as a filter: while one is on the list isn't unfiltered (§2.14), and `0` clears them. They are part of the view state as `levels`. A link sets them through `tags=`: a level among the tags switches on its level chip (`tags=p0,thuis`).
- **One level per task.** In the tag modal (§2.8) the levels are offered first, and ticking one empties the others; applying a level replaces any other level on the line (`applyTagChanges`). Editing a line by hand can still give it two; the first one counts.
- **Search tasks** has the same row, with Alt+Q/W/E. **New task** has it too, with at most one chip on.

### 2.20 Keys overlay (`?`) (0.9)

Until 0.9 a hint line under the list showed the main keys. It held only some of them and was cut off in a narrow view. `?` now shows them all, and the line under the list keeps only the selection count.

- **Opening.** `?` (Shift+/ on most layouts) while the list has the keyboard focus opens an overlay titled **Keys**, over the view: an Obsidian modal. In a text field `?` types, as every single key does: in the search field, the edit field (§2.9) and a modal's field it is a character, not a key of the view. Mod, Ctrl and Meta chords never open it.
- **Content.** Every key of §2.5 with what it does, in four groups: **Focus and selection**, **Selected or focused tasks**, **Filters** and **Open**. A group is a column of keys and their text; the groups sit side by side where the overlay is wide enough. Keys that do the same share a line (`↓` `j`). Mod shows as Cmd on macOS and Ctrl elsewhere.
- **Closing.** `?` again, Escape, or a click outside. While it is open the view's keys rest. The focus and the selection stay as they were, and the keyboard focus goes back to the list, so the keys work at once.
- **One list.** The overlay's lines are kept next to the bindings, in `keys.ts` (`TASK_MANAGER_KEYS`), with the chip letters read from `GTD_NOTES` and `LEVELS`. A new key goes in both places in the same change. The overlay itself is `shared/ui/keyhelp.ts`, which the project manager uses too.
- **Phone.** No `?` without a keyboard: the floating bar and the header actions are the phone's controls.
- **The selection count stays,** under the list on the desktop, while something is selected: a command acts on selected tasks the filter hides, so they are counted (§2.4).

---

## 3. Functional requirements

### 3.1 What is listed

| Rule | Detail |
|---|---|
| Notes | The task notes: `.md` files directly in **Task notes folder** (`collectTaskNotes`). Subfolders are left out, as everywhere else. |
| Tasks | Checkbox list items (`noteTaskItems`). Plain bullets aren't rows, but they pass their tags and links on and count for depth (`listLines`). |
| Finished tasks | Never listed. A task ticked off in this view leaves the list as soon as its write succeeds (0.5, §3.7); until 0.4 it stayed, tinted, until a filter changed. **Search tasks** keeps its own rule (a ticked task stays in place). |
| Headings | From the note's metadata cache (`headings`), so a heading in a code block or callout is none. Shown by the rule in §2.3 and §2.14. |
| Order | Cards in the order of `groupedTasks`, rows in note order. |
| Empty states | When the folder isn't set or doesn't exist: "Set **Task notes folder** in settings". With no open tasks: "No open tasks". When the filters hide every task: "No tasks match". |

### 3.2 Filtering

The query and chips filter exactly as **Search tasks** does. A task is visible when:

- its text, any of its tags (inherited included) or any of its links contains the query (lower case, with a leading `#` dropped);
- it carries every active tag chip (a nested tag counts: `#thuis/x` matches `thuis`);
- its level is one of the active level chips, or no level chip is active (0.8, §2.19);
- it is in one of the active GTD notes, or no GTD chip is active;
- it sits under a heading with the filtered name, or no heading filter is active (§2.10). This test is the view's own: **Search tasks** has no heading filter.
- it belongs to the filtered project, or has no project when the filter is **Without project**, or no project filter is active (0.6, §2.18). The view's own too.

The chip counts follow the same "what happens if I press this" rule as the modal (`tagCounts`, `noteCounts`, and `levelCounts` from 0.8), counted over the tasks that pass the heading filter and (0.6) the project filter. This logic moves to a module that the modal and the view share (§6.4).

### 3.3 Targets of a command

- **Targets** = the selection, or the focused task when the selection is empty.
- With no focused task and an empty selection, `v`, `t`, `p`, `#`, Enter and Mod+L do nothing. Until 0.6 that happened only in an empty list; since 0.7 also before an arrow key or click has focused a task, and after the focus was dismissed (§2.4).
- `c` and `b` have targets of their own: without a selection, the visible open tasks in today outside Later (§3.10).

### 3.4 Moving

**Input:** the targets and one move target (note, or note + heading).

**What moves.** The unit is each target task with its whole subtree: subtasks, plain sub-bullets and their continuation lines, the same lines `listItemLines` takes. The rules:

- A target whose ancestor is also a target moves with that ancestor, only once.
- Subtasks hidden by the filter move with their parent. They are part of the parent's block in the note.
- A subtask that moves without its parent is outdented to the top level (`outdent` in `listblocks.ts`), as **Move line(s) to …** does.
- The blocks land in view order, one source note after another.
- Lines between blocks (blank lines, paragraphs) stay in the source. A run taken out from between two blank lines takes one of them along (`withoutLines`).

**Where it lands.**

- **A note:** at the end, with `textToAppend` (`shared/markdown.ts`): a newline is added first when the note doesn't end with one, and when the note ends with a heading, a blank line goes between the heading and the tasks (0.3).
- **A heading:** after the last non-blank line of its section, which ends at the next heading of any level. When the section is empty, below the heading after a blank line, rather than right below it (0.3). This is the rule `moveUnderHeading` follows too, so blank lines before the next heading stay where they are. A move that would leave the tasks where they are (they are already right below the heading) adds no blank line and changes nothing.

**Order of writes.** Nothing is ever only in neither note:

1. For each source note, read its current text and a cache made from that text (§5.4). Find every target with `findTaskLine`. Targets that can't be found are dropped and reported. Work out the blocks; write nothing yet. When a note's cache doesn't come in time, the whole move stops: "inbox is still being saved; try again".
2. If no target was found, stop: "Nothing moved: the tasks changed; try again", or "Nothing moved: tasks in a quote or callout stay where they are" when the only ones found are in a quote (§8).
3. Write the target note: insert all blocks. If the target heading is gone, stop before writing anything: "Heading 'Werk' is no longer in overview". If the target note changed between reading and writing, nothing is written: "Nothing moved: overview changed; try again".
4. Write each source note: take the blocks out. The write is guarded by "the text is still what step 1 read". When the guard fails, the tasks are now in both notes and a notice says "Copied to overview but left in inbox too: inbox changed".
5. When the target note is also a source (the tasks move to a heading in their own note, or from today and inbox to today › Werk), steps 3 and 4 are one write to that note: insert, then take out, as `moveUnderHeading` does.

**Edge cases.**

- If a move changes no text (the tasks are already the last ones in that section), nothing is written and there is no notice.
- A move to a note's end within that same note puts the tasks at the end, which reorders them. That is allowed.
- The notice names the problems: "Moved 2 tasks to today; 1 not found (changed meanwhile)", or "…; 1 in a quote or callout left alone".

### 3.5 Tagging

**Input:** the targets and a set of changes: for each tag the modal changed, **add** (ticked) or **remove** (empty). Tags left at their starting state, or cycled back to mixed, aren't in it.

- **State per tag** (the checkbox it starts with): **all** when every target has it on its own line (`hasOwnTag`), **some** when at least one does, **none** otherwise. Inherited tags don't count.
- **Applying:** on each target line, `removeTag` for every tag to remove, then `addTag` for every tag to add, in the modal's order. `addTag` puts the tag at the end of the line, before a block id (`^abc`), and never adds a tag twice; `removeTag` on a line without the tag changes nothing. A line that comes out unchanged isn't written.
- All the changes are one action on the undo stack, however many tags and notes they touch.
- Only the target lines change; subtasks don't. A tag on a parent is inherited by its subtasks anyway.
- **Writes:** one write per note. All of that note's target lines are changed in one go, each found by `findTaskLine`. Targets that can't be found are skipped and reported.
- Tags never move a task. (Until 0.8 the GTD tags, such as `#vandaag`, did through **Move tagged tasks to their GTD notes**; that command and those settings are gone.)

### 3.6 Editing

- **Input:** the focused task and the new text.
- **Output:** the line becomes `prefix + newText`, where `prefix` is the original line up to and including the checkbox and the one space after it (`/^(\s*[-*+]\s+\[[^\]]\]\s?)/`).
- The line is found with `findTaskLine` against the note as it is when saving. If it is gone, nothing is written, the text you typed is put on the clipboard, and a notice says "Task changed in inbox; your text is on the clipboard". Your typing is never silently lost.

### 3.7 Ticking off (Mod+L)

- Every target is ticked (`[x]`) with `setTaskMarker`. Finished tasks are never listed (0.5), so targets are open; a line that is already finished comes out unchanged and isn't written. The "reopen when all are finished" branch of 0.4 goes: reopening is Mod+Z, or the editor.
- This is the only status change. The advanced cycle (`[-]`, plain bullet) stays an editor command.
- One write per note, as for tags.
- There is no notice, unless targets weren't found: "Ticked off 2 tasks; 1 not found (changed meanwhile)".

**Leaving the list at once (0.5).**

- When a note's write succeeds, its ticked tasks leave the list right away, without waiting for the metadata cache: the view puts their old keys in a set `ticked`, and `buildCards` leaves those out. They leave the selection (hidden selected ones too). The focus, if a task had it, goes to the task that followed the first ticked one, or else the one before it.
- **No optimistic removal.** A row goes only after its note's write has returned success. When a note's write fails (guard), its rows stay as they were, open, and count as not found.
- The `ticked` keys of a note are dropped **every time the store rebuilds that note** (its `changed` event, or a full reload), whatever the new text holds. From then on the parse decides. So an undo, or Mod+Z in the editor before it saved, brings the task back with its next parse.
- Open subtasks of a ticked parent stay, as they are, with the tags they inherit. A ticked subtask goes; its parent stays.
- A heading whose section has no visible task left goes too, unless empty headings show (§2.14).
- This replaces `keepVisible`: it goes from `view.ts`, `cards.ts` (`listedTasks`, `listedUnder`, `headingChoices`, `buildCards`) and `rekey`. A filter change no longer has anything to clear.

### 3.8 Deleting (`#`)

- **What goes** is what a move would take (§3.4): each target with its subtree (subtasks, plain sub-bullets, continuation lines, filtered-out subtasks included), once when an ancestor is a target too. `takeTasks` works it out, inside `deleteTasks` in `moves.ts`. The blank-line tidying of `withoutLines` applies.
- **Writes:** one guarded write per note, each found again with `findTaskLine` (§5.4). Targets that can't be found are skipped and reported: "Deleted 2 tasks; 1 not found (changed meanwhile)". When a note's guard fails, nothing is deleted from that note, and its targets count as not found. A note whose cache doesn't come in time is skipped: "…; inbox still being saved; try again". When nothing at all could be deleted, the notice says "Nothing deleted" with the reasons.
- Tasks inside a callout or blockquote are skipped with a notice, as for a move (§8).
- All notes it wrote are one action on the undo stack.
- The subtask count in the notice (§2.11) counts the task lines that went along without being targets.

### 3.9 Undo

- Every action of the view that wrote something (move, tag, edit, tick, delete, 0.6: project) is pushed on an undo stack. The stack holds at most 20 actions, lives only in memory, and is cleared when the view closes.
- An action records, per note it wrote, the full text **before** and **after** its write.
- **Mod+Z**, or the header action, undoes the newest action **all-or-nothing**:
  - If every note in it still has its "after" text, each is set back to its "before" text, the action is popped, and a notice says "Undid: moved 3 tasks to overview".
  - If any note differs, or is gone, nothing is written and the action stays on the stack. A notice says "Can't undo: inbox changed since". It never puts back half a move, which could leave tasks in no note at all.
  - The notes are put back in the reverse order of the action's writes, so the sources of a move get their tasks back before the target loses them. Should a note change in the moment between the check and its write, the undo stops there, before the target loses anything. The notes already put back are set to their "after" text again, and the action stays on the stack: "Can't undo: inbox changed since". Only if one of those changed too does it stay undone; the action is then popped and the notice says "Undid moved 3 tasks to overview only in today: inbox changed since". After a move that leaves tasks in two notes, never in none.
- Redo isn't part of the first version.
- A view write to a note open in an editor goes through that editor (§5.5), so the editor's own undo works there too. If you undo in the editor first, the view's undo then sees the note changed and refuses. That is safe.

### 3.10 Clearing today (0.4)

**Targets.**

- **With a selection:** the selected tasks in today. Those in other notes are left out and counted.
- **Without a selection:** every task listed in today's card (it passes the query, the chips and the heading filter) that is open and isn't in Later. Exactly what Mod+A followed by the key would take, minus Later.
- After that, the rules of a move apply (§3.4): each target with its subtree, once when an ancestor is a target too, a subtask without its parent outdented, tasks in a quote or callout left alone.
- `c` drops a target whose task line and every checkbox in its subtree are finished, as `takeLeftovers` does for the command, and counts it ("left for klaar").

**Later.**

- The first heading in today whose text, trimmed and with case ignored, is "Later", at any level. "Later vandaag" isn't it.
- **Its section** runs to the next heading of the same or a higher level, so its subheadings belong to it. A task is "in Later" when it sits in that section.
- **Where `b` puts tasks:** after the last line with text before Later's next heading of any level, so right under Later and above its first subheading. When that part is empty, below the heading after a blank line, the rule of §3.4.
- **When there is no Later:** `b` adds it at the end of today, at today's highest heading level (`##` when today has no headings), after a blank line, with a blank line and then the tasks below it. Without a Later, `c` excludes nothing.
- Later is always looked up in today's text as it is when writing (§5.4), never taken from the snapshot. A Later deleted since the last redraw is created again; that is never a reason to stop.
- Targets already in Later stay where they are under `b`, and aren't counted as moved. When every target is, nothing is written: "Already in Later".

**Where `c` puts tasks.** At the end of overview under `## Uit vandaag [[<daily note>]]` (`underHeading` and `todayLink` in `tasks/dayheading.ts`): the heading is added after a blank line unless overview's last `##` heading is that one already. The lines move as they are. (Until 0.8 the **Tag for today** was removed from every moved line.)

**Writes.** As for a move (§3.4), one action on the undo stack:

- `c`: overview is written first, then today, each guarded. A failed guard on today gives "Copied to overview but left in today too: today changed".
- `b`: one guarded write to today: insert under Later (adding it when needed), then take the tasks out, as a move within one note does (§3.4, step 5).

**Errors.** When **Note for today** or **Note for overview** isn't set or the note doesn't exist, nothing is written and a notice says which: "Set **Note for today** in settings", "overview is gone".


### 3.11 Setting a project (0.6)

**Input:** the targets and a project, or none (**No project**).

- **On each target line**, links to other projects come out, wherever on the line they stand, each with one space beside it: the one before it, or when there is none, the one after it. The list marker, the checkbox and the space after it are never taken.
- **When the line doesn't link to the chosen project yet**, ` [[link]]` goes in after the text: before a trailing estimate, the tags after that and a block id. `- [ ] Bel Jan \20 #prio ^abc` becomes `- [ ] Bel Jan [[2612-verbouwing]] \20 #prio ^abc`. That is where **New task** puts it (`taskLine`), and the only place where the estimate is still read as one: only tags and a block id may follow it (`estimate.ts`).
- **The link** is a wikilink to the shortest path that is unambiguous from the task's note (`fileToLinktext`), whatever **Use [[Wikilinks]]** says, since the plugin reads only wikilinks on task lines.
- **A line that links to the chosen project already** keeps that link where and as it is (display text, heading), and only loses links to other projects. A line that comes out unchanged isn't written.
- **No project:** every project link on the line comes out. A task whose text would be empty without them (`- [ ] [[2612-verbouwing]] #werk`) is left alone and counted: "; 1 left alone: nothing but its project".
- **Only the target's own line changes.** An inherited project is on another line, so `p` can't take it off. With **No project**, a target with only an inherited project is left alone and counted: "; 1 inherits it, left alone". Setting a project on such a task gives it a link of its own.
- Other links, tags, the estimate, the block id, the indentation and the checkbox never change. A link that doesn't resolve, or resolves to a note that isn't a project, is never touched.
- **Writes:** as for tags (§3.5): one guarded write per note, each target found again with `findTaskLine`, targets not found skipped and reported ("; 1 not found (changed meanwhile)"). The changed tasks are rekeyed and stay selected (§4.4). It is all one action on the undo stack.
- **Notices:** "Set project of 3 tasks to 2612-verbouwing", "Removed the project from 2 tasks", with the problems after them. When nothing changes: "Already in 2612-verbouwing", or "No project to remove"; "Nothing changed" when problems are the reason.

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
| A project note's frontmatter changes, or a project note is created or deleted (0.6) | `metadataCache.on('changed')`, `vault.on('delete')` | If the note is a project now, or was one at the last render: schedule a render, so its links are told again (§4.5 W11). |
| Settings change (task folder, GTD notes, chip tags) | none | GTD roles and card order are read from settings at every render. The chips and the folder list are built when the view opens, so changing those in settings takes effect when the view is reopened. Renames need no reopening: `registerTaskNoteRenames` updates the settings, and the full reload after a rename picks them up. |

All events are registered with `this.registerEvent` on the view, so they are dropped when the view closes or the plugin unloads.

### 4.2 Loading

- **Full load** (on open and after a rename): for each task note, `metadataCache.getFileCache` plus `vault.cachedRead`, which is what `readTaskNoteLines` does today. A note whose cache isn't ready yet is skipped; its `changed` event fills it in.
- **Incremental update** (on `changed`): only that note is rebuilt, from the `data` and `cache` that the event passes. The event delivers both from the same parse, so the snapshot is always consistent.
- The snapshot is for **display only**. Writes never trust its line numbers (§5.4).

### 4.3 Rendering

- A render is debounced to 50 ms after the last event, so a move that touches three notes draws once.
- The whole list is redrawn (no virtual list). The scroll position is kept: the view remembers the focused task's offset from the top of the list and restores it after the redraw. With no task focused, the list keeps its scroll offset.
- **During edit mode** a render is held back until the field closes, so your typing never jumps. Saving checks the line again anyway (§3.6).
- **While the move or tag modal is open**, the view goes on rendering behind it. The modal acts on the targets it was opened with, by key, and every write checks its lines.

### 4.4 Task identity across redraws

The line number changes whenever something above a task changes, so a task is known by a **key**:

```
key = path + "\n" + raw line + "\n" + occurrence
```

`occurrence` is the index of the line among the lines with exactly the same text in that note (0 for nearly every task). After a redraw:

- The selection keeps the keys that still exist. Others drop out silently, because the task is gone or changed outside the view.
- The focus keeps its key if it still exists. Otherwise it goes to the task now at the focus's old position in the visible list, or the last one. With no task focused, a redraw focuses none (0.7).
- **Changes made by the view rekey right away.** A tag, a project (0.6) or an edit knows the new raw line, so the view replaces the old key with the new one in the selection and the focus before the `changed` event arrives. A tagged task stays selected. A tick hides the old key instead (0.5, §3.7).

The `line` of a `TaskItem` stays what it is today: a hint for `findTaskLine`, which trusts it only when the raw text still matches there.

### 4.5 How far "in step" goes (0.5)

The requirement: what the view shows and what the notes hold are always the same, never "eventually". The view gets as close as Obsidian allows, and is exact where it matters:

- **Acting is always exact.** Every write reads the note as it is now, the editor's unsaved text included, finds its lines by their text, and writes only while the note is unchanged (§5.4, §5.5). An action on a task that changed meanwhile reports "not found"; it never writes to the wrong line or from a stale copy.
- **Showing follows Obsidian's parse.** The list is drawn from the last parse of each note (`changed` gives the text and the cache of that one parse). Parsing the editor's text on every keystroke instead was rejected: it would need a parser of our own, and the line numbers of `listItems` and `headings` would no longer come from the same parse as the text.

**Where showing can lag.** Each window is bounded, closes by itself, and can't cause a wrong write. Any new code that changes the list without a parse must be added here.

| | Window | How long | Closed by |
|---|---|---|---|
| W1 | Typing in an editor not saved yet. | Until Obsidian saves (about 2 s after the last key), plus indexing. | The `changed` event. 0.5: **catch-up on focus** (below) closes it whenever you turn to the view. Typing on in a split pane next to the view is W1 again. |
| W2 | The render debounce. | 50 ms after the last event. | The render. |
| W3 | Edit mode holds renders back (§4.3). | While the field is open. | Closing the field redraws. Saving re-checks the line. |
| W4 | An open modal works on what it saw at opening: the move modal's targets, the tag modal's states, the heading modal's names. | While it is open. | Each write re-checks: a target or heading that is gone gives a notice. The list behind the modal keeps rendering. |
| W5 | A note whose cache wasn't ready at the full load is missing. | Until it is indexed. | Its `changed` event. |
| W6 | A rename, in or out of the folder. | 50 ms plus a full reload. | The reload. |
| W7 | Changing **Task notes folder** or **Task filter tags** in settings. | Until the view is reopened. | Reopening (§4.1). |
| W8 | Changes made while Obsidian was closed or in the background (Sync, another app). | Until Obsidian sees the file change; on the phone, after it comes to the front and Sync has pulled. | The `changed` event. |
| W9 | Between a view write and its parse, the list shows the view's own result: rekeyed rows (tag, edit), hidden ticked rows (§3.7). | Milliseconds to about 1 s. | The note's next rebuild, which drops the overlay whatever it holds. If a parse of older text was already under way when the view wrote (an autosave in flight), a ticked row can come back for one parse and go again with the next: a flicker, never a lasting difference. |
| W10 | The block-link check (§2.16) reads other notes' metadata cache. | As W1, for a link typed in the last seconds. | Nothing to close: the notice may undercount. Display only, no data at risk. |
| W11 | Whether a link is a project is read from the linked note's metadata cache when the list is drawn (0.6). A note that gets or loses `type: project`, or a project note created or deleted. | Until the metadata cache has the change, plus W2. | A render on a `changed` or `delete` of a note that is a project now or was one at the last render (§4.1). A rename is a full reload already (W6). A status change only matters to the two modals, which read it when they open. Every write resolves the links again (§3.11). |

**Requirements (0.5).**

- **No optimistic UI.** The list never shows the result of a write before the write returned success. W9 only follows a success.
- **Catch-up on focus.** When the view becomes the active leaf, or its list gets focus, the view saves (`MarkdownView.save()`) every open editor of a task note whose text differs from its file (`vault.cachedRead`). Their parses then arrive within W2 plus indexing, so what you see when you turn to the view is what the notes hold. A note open in no editor needs nothing.
- **The overlay of W9 can't outlive a parse.** The `ticked` keys of a note are dropped on every rebuild of that note. Rekeyed tasks (the `changed` map) stay as in 0.4, dropped once the parse holds their key: they only give a command its target's last known line, which every write checks again, and dropping them on a parse of older text would drop a tagged task from the selection.

---

## 5. Data model and processing

### 5.1 Source of truth

The task notes' Markdown. There is no database, no cache file, and nothing in `data.json`. The view state holds only the query, the active chips, the heading filter, empty headings and (0.6) the project filter (§2.1). The undo stack is in memory.

### 5.2 Snapshot

```ts
/** One task note as the view last read it. Display only. */
interface NoteSnapshot {
    file: TFile;
    gtd: GtdNote['id'] | undefined;
    /** `noteTaskItems(file, gtd, listLines(cache.listItems, lines))`. */
    tasks: TaskItem[];
    /** The key of each task in `tasks`, in the same order (§4.4). */
    keys: TaskKey[];
    /** From `cache.headings`. */
    headings: NoteHeading[];   // { line: number; level: number; text: string }
}
```

`snapshotOf(file, gtd, text, cache)` in `cards.ts` makes one from a note's text and the cache made from exactly that text.

`TaskItem` (`tasks/taskitems.ts`) is reused unchanged. Own tags are `tagsOnLine(task.raw)` (`shared/markdown.ts`). The inherited ones are the rest of `task.tags`.

### 5.3 Rows

The pure function that turns snapshots into what is drawn:

```ts
type TaskKey = string;

type Row =
    | { kind: 'heading'; line: number; level: number; text: string; active: boolean }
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
    ticked: ReadonlySet<TaskKey>,     // ticked off in this view, not parsed yet: left out (0.5, §3.7)
    emptyHeadings: boolean,           // show every heading while unfiltered (0.5, §2.14)
): Card[];

/** Whether nothing filters the list for the empty-headings rule: no query, tag chip or heading filter. GTD chips don't count (0.5). */
function isUnfiltered(filter: TaskFilter, heading: string | undefined): boolean;

/** The headings `line` sits under in `note`: its nearest heading and those above it at a higher level, nearest first. */
function headingsAbove(note: NoteSnapshot, line: number): NoteHeading[];

/** The heading names to offer in the heading filter, in card order, each with the tasks it would show. */
function headingChoices(
    notes: readonly NoteSnapshot[],
    filter: TaskFilter,
    ticked: ReadonlySet<TaskKey>,
): { text: string; count: number }[];
```

Heading names are compared with case ignored and surrounding spaces trimmed (`headingName`). `active` marks the heading line of the active filter (§7.1).

0.5: a task row gets `blockId: string | undefined`, the id on its own line without the `^` (§2.16). `keepVisible` is gone (§3.7).

0.6: a task row gets `text`, the task's text without its project links (§2.17), and `projects: { ref: ProjectRef; inherited: boolean }[]`, the projects the row shows. `buildCards`, `listedUnder`, `headingChoices` and `isUnfiltered` take a `Narrowing` in place of the heading:

```ts
/** What the view narrows the list by beyond the query and chips, and how it tells a project. */
interface Narrowing {
    heading?: string;          // §2.10
    project?: ProjectFilter;   // §2.18
    projects?: ProjectLookup;  // left out: no link is a project
}
```

`headingChoices` ignores `heading` and `projectChoices` ignores `project`, so each counts what it would show with the other filters.

### 5.4 Reading a note to write it

Every write starts from the note as it is now, not from the snapshot:

1. **Text:** the editor's text when the note is open in a `MarkdownView`, otherwise `vault.read` (`readText` in `writer.ts`).
2. **Cache**, only for a move or a delete, which need the list structure (`readNote`): `TaskNoteStore.cacheFor(file, text)`. It takes the latest parse the store saw when that parse is of `text`. Otherwise, when the editor is ahead of the disk, it writes the editor's text to the file first and waits for the `changed` event of that parse, so `listItems` and `headings` line numbers match the text. Tick, tag and edit change single lines and read the text only.
3. **Lines:** each target is found with `findTaskLine(lines, task)`.

If no matching parse comes within 3 s, and the disk doesn't hold `text` either, the cache is `null`. A move then stops as a whole, a delete skips that note (§3.4, §3.8): "inbox is still being saved; try again".

### 5.5 Writing a note

```ts
interface NoteChange { file: TFile; before: string; after: string }

/**
 * Replace the text of `file` with `next`, but only while it is still
 * `expected`. Through its editor when it is open in one, so the change is part
 * of that editor's history and doesn't conflict with unsaved typing; with
 * `vault.process` otherwise, checking inside the callback. The change, or
 * undefined when the note changed meanwhile.
 */
async function writeNote(app: App, file: TFile, expected: string, next: string): Promise<NoteChange | undefined>;
```

- The editor path uses `replaceChanged(editor, next)` (`shared/editor/lines.ts`), which replaces only the changed range, and then saves the editor at once, so the view shows the change without waiting.
- `undomove.ts` explains why an open note is edited through its editor: a write to the file would reach the editor as an edit of its own.
- Every successful write gives back a `NoteChange` for the undo stack.

### 5.6 Moves (pure)

```ts
/** The blocks to take out of one note: lines, outdented text, and which targets weren't found or sit in a quote. */
interface Taken {
    lines: Set<number>;
    text: string[];
    missing: TaskItem[];
    quoted: TaskItem[];
}

function takeTasks(text: string, cache: SectionCache, tasks: readonly TaskItem[]): Taken;

type MoveTarget = { kind: 'note' } | { kind: 'heading'; level: number; text: string; line: number };

/**
 * `text` with `blocks` inserted at `target`, and the lines in `remove` taken out
 * (for a target note that is a source too); undefined when the heading isn't there.
 */
function insertTasks(
    text: string,
    cache: SectionCache,
    target: MoveTarget,
    blocks: readonly string[],
    remove?: ReadonlySet<number>,
): string | undefined;

/** `text` without `tasks` and their subtrees, with how many were found and how many subtasks went along. */
function deleteTasks(text: string, cache: SectionCache, tasks: readonly TaskItem[]): Deleted;
```

- `takeTasks` builds on `listblocks.ts`. `listItemLines` takes a contiguous line range; its sibling `listItemsFrom` takes a set of start lines, and both share the one pass over `listItems`.
- The heading target is found again by level and text (`findHeading`). When the same heading occurs more than once, the one nearest the line where it was seen wins.
- The "after the last line with text in the section" rule is `sectionInsertAfter`, and the insert with the blank line below a heading (§3.4) is `placeAfter`, both in `headingmove.ts` and used by `moveUnderHeading` too, so **Move line(s) to heading** follows the same rule.
- A delete is `takeTasks` alone: `deleteTasks` gives the note's text without `taken.lines`.

**Clearing today (0.4)** adds two targets and a change to the moved lines:

```ts
type MoveTarget =
    | { kind: 'note' }
    | { kind: 'heading'; level: number; text: string; line: number }
    | { kind: 'dayHeading'; heading: string }   // c: `## Uit vandaag [[…]]` at the end (underHeading)
    | { kind: 'later' };                         // b: today's Later, added when missing

/** Today's Later: its heading line and level, and the line its section ends before (Infinity at the note's end). */
interface Later { line: number; level: number; end: number }

/** The first "Later" heading in a note, from its headings; undefined when it has none. */
function findLater(headings: readonly NoteHeading[]): Later | undefined;

/** Whether `line` sits in Later's section. False when there is no Later. */
function inLater(later: Later | undefined, line: number): boolean;

/** Why a found task stays where it is: finished, for klaar (`c`), or in Later already (`b`). */
type Stay = 'finished' | 'later';

/** The rule of `target` for a source note whose cache is `cache`; `own` when it is the target's note. */
function staysFor(target: MoveTarget, cache: SectionCache, own: boolean): ((line: number) => Stay | undefined) | undefined;
```

- `findLater` works on the snapshot's headings (to leave Later out of the targets) and on the cache read for the write (to place the tasks), so both use one rule. Where `b` puts tasks is `sectionInsertAfter` from Later's heading, the rule of §3.4.
- `takeTasks` takes the `staysFor` rule as a fourth argument and reports the tasks that stay in `Taken.stayed`, unless they go along with a parent that moves. `movetasks.ts` counts them in the notice.
- `insertTasks` with `{ kind: 'later' }` never returns undefined: without a Later it appends the heading and the tasks.
- The `dayHeading` target carries only its heading. (Until 0.8 it also carried `untag`, the **Tag for today**, which `insertTasks` took off every line.)
- "Finished for klaar" is the test of `takeByDestination`: the task line and every checkbox in its subtree are closed, `[x]` or `[-]` (`isClosedMarker`, since 2026-12-12; before, only `[x]`).

### 5.7 Tag changes (pure)

```ts
/** What the modal asks for: each changed tag, added or removed. Unchanged tags aren't in it. */
type TagChanges = ReadonlyMap<string, 'add' | 'remove'>;

/** Whether every target line has the tag as its own, some do, or none. */
type TagState = 'all' | 'some' | 'none';

/** The checkbox state after a toggle, given the state the tag started in (§2.8). */
function nextTagState(start: TagState, now: TagState): TagState;

/** The changes the checkboxes stand for, given each tag's start and current state. */
function tagChanges(states: Iterable<[string, { start: TagState; now: TagState }]>): Map<string, 'add' | 'remove'>;

/** `line` with `changes` applied: removals first, then additions in order. */
function applyTagChanges(line: string, changes: TagChanges): string;
```

### 5.8 Block ids (pure, 0.5)

```ts
// shared/markdown.ts
/** The block id ending `line`, without the `^`, and where it starts (the whitespace before it); undefined when there is none. */
function blockIdOf(line: string): { id: string; from: number } | undefined;
/** `line` without its block id and the whitespace before it. */
function withoutBlockId(line: string): string;

// tasks/taskitems.ts
/** What edit mode shows: `taskBody` without the block id. */
function editableBody(raw: string): string;
/** `raw` with `body` after its checkbox and its block id, as it was, put back at the end (§2.16). */
function setEditableBody(raw: string, body: string): string;
```

- `addTag` (`taglines.ts`) uses `blockIdOf` instead of its own `BLOCK_ID_RE`. `taskText` drops the id with `withoutBlockId` before it drops the tags.
- `setEditableBody`: newlines become spaces; with no block id it is `setTaskBody`. With one, the body is trimmed at its end and the id is appended with the whitespace that stood before it, unless the body already ends with that same id.
- The link check is not pure: `linkedBlocks(app, file, ids)` in `manager/blocklinks.ts` counts the ids some note links to or embeds as `file#^id`. It looks at the notes `metadataCache.resolvedLinks` says link to `file`, plus `file` itself, and resolves each link's path with `getFirstLinkpathDest` (an empty path is the note itself). It is given the block ids of the lines a move or delete takes, found with `blockIdOf`.


### 5.9 Projects (pure, 0.6)

```ts
// tasks/projectlinks.ts: project links on a line
/** What the tasks feature asks of the projects feature; main.ts passes it in (§6.2). */
interface ProjectSource {
    /** The open projects: what can be picked. */
    open(): TFile[];
    /** Whether `file` is a project, open or closed. */
    isProject(file: TFile): boolean;
}
/** A wikilink on a line, where it stands, and its target without heading, block or display text. Embeds aren't links here. */
interface LinkSpan { from: number; to: number; target: string }
function linkSpans(line: string): LinkSpan[];
/** `line` without the links whose target `drop` holds, each with one space beside it; never the list marker or checkbox. */
function removeLinks(line: string, drop: (target: string) => boolean): string;
/** `line` with `link` after its text: before a trailing estimate, tags and block id. */
function insertLink(line: string, link: string): string;
/** `line` with `project` as its one project, or with none; `projectOf` gives a link target's project path, if it is one. */
function setProjectLink(
    line: string,
    project: { link: string; path: string } | undefined,
    projectOf: (target: string) => string | undefined,
): string;

// tasks/manager/projects.ts: a task's projects in the view
interface ProjectRef { path: string; name: string }
/** The project a link in the note `from` goes to, if it is one. The view's resolves through the metadata cache, memoised per render; tests pass a map. */
type ProjectLookup = (link: string, from: string) => ProjectRef | undefined;
type ProjectFilter = { kind: 'none' } | { kind: 'project'; name: string };
interface TaskProjects { own: ProjectRef[]; inherited: ProjectRef[] }
function taskProjects(task: TaskItem, lookup: ProjectLookup): TaskProjects;
function matchesProject(projects: TaskProjects, filter: ProjectFilter | undefined): boolean;
/** The task's text without its project links, or with them when nothing else is left. */
function displayText(task: TaskItem, lookup: ProjectLookup): string;
/** The view state's `project` as a filter, and back: '' none, '-' without project, else a name. */
function projectFilterOf(value: string): ProjectFilter | undefined;
function projectFilterValue(filter: ProjectFilter | undefined): string;
/** The open projects for `p` in order: the one picked last, then most open tasks, then by name. */
function projectOrder(open: readonly ProjectRef[], counts: ReadonlyMap<string, number>, last: string | undefined): ProjectRef[];
```

- `setProjectLink` is `removeLinks` (the links to other projects; all of them without `project`), then `insertLink` when no link to `project` is left. `insertLink` finds the tail with the estimate's own rule: whitespace and `\digits`, whitespace and tags, whitespace and a block id, whitespace, the end.
- "Nothing but its project" is `taskText(setProjectLink(line, undefined, …))` being empty; the action checks it on the line it reads (§3.11).
- `projectChoices(notes, filter, ticked, narrowing, open)` in `choices.ts` gives the rows of `P`: the count of tasks without a project, and each open project's count, most first, then by name; it leaves out what would show none.
- Which rows show an inherited project (§2.17) is worked out in `buildCards`, over a card's rows in order: a stack of the task rows above, by depth, each with the projects it carries; a heading line empties it.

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
 │ (pure)     │  │              keys (Scope), state, undo UI│──▶ pointer.ts, touch.ts (clicks, long press, bar)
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
  index.ts        overview comment; registerTaskManager(plugin, recency): registerView,
                  command, ribbon icon, URI; openTaskManager
  view.ts         TaskManagerView extends ItemView: builds the layout, wires store,
                  header, keys, render scheduling, getState/setState
  pointer.ts      clicks and taps on task lines, the long press, dismissing
                  the focus (0.7)
  narrowing.ts    the heading and project filters set from h, P and clicks (0.7)
  projectnotes.ts projectLookup, and drawing again when a project note
                  changes (0.6, out of view.ts in 0.7)
  catchup.ts      saving unsaved editors of task notes on focus (0.5, out of
                  view.ts in 0.7)
  header.ts       FilterHeader: the search field, both chip rows, the heading chip,
                  the view state
  list.ts         TaskList: the list element, rows by key, scroll anchoring, paging
  keys.ts         the view's Scope with the list keys, digits for the tag chips,
                  letters for the GTD chips
  commands.ts     v, t, #, Mod+L, c and b on the targets, with the modal each opens
  opennote.ts     openNoteAt: the tab used last other than the view's own
  store.ts        TaskNoteStore: full load, incremental update, events, snapshots,
                  cacheFor (the cache of a note's text now, for a write)
  cards.ts        snapshotOf, task keys; buildCards: rows and visible headings;
                  headingsAbove, headingChoices for the heading filter     [tested]
  headingmodal.ts the heading filter modal
  selection.ts    focus, selection and range by key, rekeying after a redraw [tested]
  render.ts       DOM of cards, rows, heading lines
  touch.ts        long press, floating bar
  movemodal.ts    the move target modal
  moves.ts        takeTasks, insertTasks, deleteTasks, as text             [tested]
  movetasks.ts    a move across notes: target first, then the sources
  deletetasks.ts  a delete across notes, with takeTasks
  actions.ts      tick, tag, edit and undo
  tagmodal.ts     the tag modal: a checkbox per tag, Space toggles, Enter applies
  tagedits.ts     tag state, the checkbox cycle, applying changes to lines [tested]
  editrow.ts      the inline edit field
  writer.ts       readText, readNote, writeNote
  undo.ts         UndoStack
  urihandler.ts   obsidian://ronald-task-manager; linkState reads its
                  parameters (0.3)                                         [tested]
  later.ts        findLater, inLater: today's Later section (0.4)          [tested]
  clearing.ts     c and b: the targets with and without a selection (0.4) [tested];
                  commands.ts reads the settings and moves them through
                  movetasks.ts, moves.ts leaves finished and Later tasks
  blocklinks.ts   linkedBlocks: which block ids taken out of a note have
                  links pointing to them (0.5)
  choices.ts      headingChoices and projectChoices: what h and P offer, moved
                  out of cards.ts (0.6)                                    [tested]
  projects.ts     a task's projects, the project filter, the order of p (0.6) [tested]
  projectmodal.ts the modals of p and P (0.6)
```

0.5 changes in the folder:

| File | Change |
|---|---|
| `cards.ts` | `ticked` in place of `keepVisible`; `emptyHeadings` and `isUnfiltered`; cards for notes with headings only; `blockId` on task rows. Tested. |
| `header.ts` | `emptyHeadings` in the view state; `isFiltered()` and `clearFilters()` (one change event, not four). |
| `keys.ts` | `e` and `0`, both letting the key through in a text field. |
| `view.ts` | The `ticked` set and its drop per rebuilt note; focus after a tick; the `filter-x` action and its disabled state; catch-up on focus (§4.5). |
| `actions.ts` | `tickTasks` without the reopen branch, reporting the ticked keys per written note; `editTask` with `setEditableBody`. |
| `editrow.ts`, `view.ts` `startEdit` | The field gets `editableBody`. |
| `render.ts` | The block icon; the hint line. |
| `movetasks.ts`, `deletetasks.ts` | The block-link part of the notice, for notes other than the target. |
| `store.ts` | Tells the view which note it rebuilt, so `ticked` can be dropped per note. |

About 250 lines a file is a guideline (AGENTS.md), not a rule: a file is split when it holds more than one responsibility, not to get under a count. `view.ts` held layout and wiring only and stayed whole at about 375 lines; by 0.7 it had grown past 600 with mouse and touch handling, the filter pickers, project notes and catch-up, which each went to a file of their own (`pointer.ts`, `narrowing.ts`, `projectnotes.ts`, `catchup.ts`). What is left, about 450 lines, is one thing: the view's lifecycle and state, its drawing, and the small steps the keys call.

Changes outside the folder:

| File | Change |
|---|---|
| `tasks/taskfilter.ts` (new) | `normaliseQuery`, `matchesTags`, `matchesNote`, `matchesQuery`, `tagCounts`, `noteCounts`, moved out of `search.ts` and turned into plain functions over a `TaskFilter`. Tested. **Search tasks** uses them. |
| `tasks/taskorder.ts` (new) | `groupRank`, `groupedTasks`, moved out of `search.ts`, and `compareGroups`, which the cards sort by. |
| `tasks/search.ts` | Uses the two modules above. `writeTaskMarker` stays where it is. **No change in behaviour.** |
| `tasks/taskitems.ts` | Adds `taskBody` and `setTaskBody`, the text after the checkbox (§2.9). |
| `tasks/listblocks.ts` | Adds `listItemsFrom`, the "set of start lines" variant of `listItemLines`. |
| `tasks/headingmove.ts` | Extracts the insert-after-section rule (`sectionInsertAfter`, `placeAfter`). 0.3: `placeAfter` leaves a blank line below a heading (§3.4). |
| `shared/markdown.ts` (0.3) | `textToAppend`, moved here from `shared/vault.ts` so the view uses it instead of a copy of its own, and `isHeading`. It leaves a blank line below a heading that ends the note. |
| `shared/ui/filterbar.ts` (0.2) | A `ShortcutModifier` of `'none'`: the chip's key is the plain digit, and its tooltip and `aria-keyshortcuts` say so. The bar doesn't listen for keys itself, so a host that uses it calls `handleKeyDown` only where a plain digit can't be typing (the view's list). Other bars don't change. |
| `tasks/index.ts` | Calls `registerTaskManager(plugin, recency)` with the plugin's tab history, mentions the view and its URI in its overview, and adds `manager/` to "Where the code is". |
| `styles.css` | `ronald-task-manager-…` rules. Cards and pills reuse the variables in `docs/searchcards.md`. |
| `docs/commands.md` | Regenerated with `npm run commands`. |
| `docs/taskmanager.md` | The user guide. |
| `README.md` (0.3) | Lists `obsidian://ronald-task-manager` with the plugin's other URIs. |
| `AGENTS.md` (0.3) | Lists `ronald-task-manager` among the URI actions that must not be renamed. |
| `tasks/dayheading.ts`, `tasks/taglines.ts` (0.4) | Used as they are: `underHeading`, `todayLink` and `removeTag` for `c`. No change. |
| `tasks/cleartoday.ts` (0.4) | No change: **Move open tasks to overview** keeps clearing all of today, Later included. |
| `shared/markdown.ts` (0.5) | `blockIdOf`, `withoutBlockId`. Tested. |
| `tasks/taglines.ts` (0.5) | `addTag` uses `blockIdOf`. Tests for every block id form in §2.16, for `addTag` and `removeTag`. |
| `tasks/taskitems.ts` (0.5) | `taskText` drops the block id, so **Search tasks** no longer shows it as text; `editableBody`, `setEditableBody`. Tested. |
| `styles.css` (0.5) | The heading line without a band (§7.1); the block icon. |

0.6 changes:

| File | Change |
|---|---|
| `tasks/projectlinks.ts` (new) | `ProjectSource`, `linkSpans`, `removeLinks`, `insertLink`, `setProjectLink`. Pure, tested: every position, the estimate, tags, a block id, display text, headings, embeds, two projects, nothing but a project. |
| `manager/projects.ts` (new) | `ProjectRef`, `ProjectLookup`, `ProjectFilter`, `taskProjects`, `matchesProject`, `displayText`, `projectFilterOf`/`projectFilterValue`, `projectOrder`. Tested. |
| `manager/projectmodal.ts` (new) | `ProjectModal` (`p`) and `ProjectFilterModal` (`P`). |
| `cards.ts` | `Narrowing`; `text` and `projects` on task rows; the inherited-project rule. `headingChoices` moves to the new `choices.ts`, next to `projectChoices`, so `cards.ts` keeps to the rows. Tested. |
| `header.ts` | The project filter: `project` in the view state, its chip in the heading chip's row, `isFiltered`, `clearFilters`. |
| `keys.ts` | `p`, and Shift+P for `P`. |
| `commands.ts` | `openProject`: the candidates, the modal, the last project picked. |
| `actions.ts` | `setProject`, on `changeLines`, which now passes the note to its change. |
| `render.ts` | The project line and its clicks; the hint line gets `p project`. |
| `touch.ts` | The bar's **Project** button. |
| `view.ts` | The `ProjectLookup` with its memo per render, the project events (§4.1), the project filter's modal and clicks. |
| `urihandler.ts` | `project`. Tested. |
| `manager/index.ts` | `registerTaskManager(plugin, recency, projects?)`; the overview. |
| `tasks/index.ts` | `registerTaskFeatures(plugin, recency, projects?: ProjectSource)`; **New task** uses `projects.active`. |
| `projects/index.ts` | `projectSourceOf(plugin)` in place of `activeProjectsOf`: `active` as before, `isProject` is `type: project` in the frontmatter. |
| `main.ts` | Passes `projectSourceOf(this)`. |
| `styles.css` | The project line, the project chip. |
| `AGENTS.md`, `README.md`, `docs/taskmanager.md` | The dependency note, the `project` parameter, the user guide. No command changes, so `docs/commands.md` stays. |

The dependency rule holds: `tasks/` doesn't import `projects/`. What makes a project, and which are open, rests on the projects feature and its project statuses, so `main.ts` passes it in as `ProjectSource`, as it passed the active projects before. Without it the task manager works without projects (§2.17).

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

- `plugin.registerView(TASK_MANAGER_VIEW, (leaf) => new TaskManagerView(leaf, plugin, recency))`, where `recency` is the plugin's tab history, which `openNoteAt` needs. Settings are read through `plugin.settings` when needed, never copied, following the AGENTS rule.
- **Keys:** `this.scope = new Scope(this.app.scope)` (`View.scope`, since API 1.5.7). This is active while the view has focus. A letter handler first checks whether the focus is in an `input` or `textarea` and, if so, lets the key through.
- **Chip keys:** list keys in the scope, like the others: `1`…`9` for the tag chips (the tag bar is made with modifier `'none'`, §6.2) and `a`/`s`/`d`/`f` for the GTD chips. The GTD bar gets no digit keys, and each GTD chip's tooltip names its letter. The view has no capture-phase `keydown` listener and binds no Mod+digit or Alt+digit, so those reach the app's hotkeys (0.1 bound Mod+1…9 here, which took the app's go-to-tab keys away).
- **`#`:** registered in the scope once for the key `#` with any modifiers (`null`), since most layouts need Shift for it, or Alt. The handler lets the key through when Mod, Ctrl or Meta is held, so the app keeps those chords.
- **State:** `setState` before `onOpen` has loaded the store keeps the state until it has; on an open view it sets the header and redraws, which the URI needs (§2.12). `openTaskManager` in `index.ts` gives a new view its state through `setViewState`, and an open one through `setState`.
- **Paging:** →/← and PageDown/PageUp are list keys. `TaskList.page` takes the task line nearest one page (the visible height less a row) below or above the focused one's, and scrolls the list by as much as the focus moved, so the focused task keeps its place on screen. The focus always moves a whole page, also where the list can scroll less than that. With no task focused, it gives the first task.
- **Focus:** the list container has `tabindex="0"` and keeps the keyboard focus. The focused task is drawn by the view (`is-focused` plus `aria-activedescendant`), not by moving DOM focus row by row. `Selection.focused` is undefined while no task has the focus. `wireDismiss` in `pointer.ts` dismisses it (0.7, §2.4): a `pointerdown` on the view's document outside the focused row, and a `focusout` of the list to an element outside it, and another leaf becoming active (a tab hidden behind another loses the keyboard focus without a `focusout` that says where it went); modals, menus and notices are left out, and so is a `focusout` with no new element (another app) and a press on the list's scrollbar.
- **Header actions:** `this.addAction('undo-2', 'Undo', …)`, marked disabled (`is-disabled`, `aria-disabled`) while the stack is empty. 0.4 adds `sunset` ("Move today to overview (c)") and `arrow-down-to-line` ("Move today to Later (b)"), always enabled: with nothing to move, the notice says so. 0.5 adds `filter-x` ("Clear filters (0)"), left of `sunset`, disabled like undo while no filter is set.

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

- The cards follow `docs/searchcards.md` in look: the sticky group title, the GTD icon and the task pills. They differ in two ways, because these cards hold headings: no sides, and another background in light (both below). Cards are flat, without a shadow. A view isn't bound to a suggestion list, so a card **is** an element here (`.ronald-task-manager-card`), not drawn by its rows.
- **Card edge:** a 1px line above and below, which shows where a note begins and ends, also one without headings. No left or right border and no rounded corners: the headings' fill already shows how wide the card is, and without sides the list looks calmer, less boxed off.
- **Card background:** `--background-primary` in light, `--background-secondary` in dark: in each theme the surface furthest from the headings' `--background-secondary-alt`, so their fill shows.
- **Task line:** the flex layout of `.ronald-task-body`: one line, the pills straight after the text. A text too long for the line is cut off with an ellipsis rather than wrapped; the pills take at most half the row. The text starts 12px from the card's edge, in line with the headings' text: no step in from the headings (until 2026-12-11 it was 8px further in, which didn't look right). 7px above and below, on the desktop and the phone, so a run of tasks doesn't read as a wall of text. A full-width line between two tasks; none between a heading and its first task.
- **Own tag pill:** as in the search. **Inherited tag pill:** the same, at `--text-faint` with a transparent background.
- **Heading line:** `--text-normal`, bold (`--font-bold`), as large as the task lines (`--font-ui-medium`), drawn as the vault's `kleur` snippet draws a heading in a note: a tab on a fill of `--background-secondary-alt`, with a 3px rule on the left (`--ant-rule-width`) in `--ant-primary` (falling back on `--color-accent` without the vault's snippets), 5px above and below the text. Square corners: kleur's rounded ones on the right didn't look right here. The text starts 12px from the card's edge, as the tasks' does. The fill runs the full width of the card. The tab has 4px of room above and below, which with the bold text and the missing tint tells it apart from a selected task (a tint behind the same kind of bar, in normal weight); a heading that is the first row of a card has none above it, so it sits right under the card's top line. Two headings in a row have 4px between them instead of a line. (2026-12-11: a 6px gap at the right and room above the first heading looked like a mistake and went.) The rule measures 3.1:1 on the fill in light and 5.1:1 in dark. So inside a card a line separates two tasks; where a task meets a heading, the fill does it. Since 0.7 the focus is a ring, not a shade, so the fill can't be taken for it; until then the fill was chosen as a warm, deeper surface against the cursor's neutral shade. Earlier versions fell short: the band until 0.4 was nearly the cursor's colour, and 0.5, bold with room and a line above but no fill, didn't stand out enough from the tasks to scan the list. Until 2026-12-11 there was no left rule, as the selection has one; the tab shape, the bold text and the missing tint keep the two apart. It has a pointer cursor over the whole line, since a click filters on it, and no other hover state. The heading of the active filter has its text in `--text-accent`, so you can see which one a click would clear.
- **Heading chip:** drawn like an active `FilterBar` chip, with `›` before the name and an `x` icon button (`aria-label` "Clear heading filter") after it, on a row of its own under the chip rows. The row is taken out of the DOM, not hidden, while no heading is filtered on.
- **Tag modal:** a `Modal` with the classes of a suggestion prompt (`prompt`, `prompt-input`, `prompt-results`, `suggestion-item`), not a `SuggestModal`, which closes on a choice and keeps its highlighted row to itself. Each row is an Obsidian checkbox (`input[type=checkbox]`, `indeterminate` for mixed) before the tag. The footer holds the change count in `--text-muted` and a **Apply** button with `mod-cta`.
- **Focused row (0.7):** a 2px ring in `--text-muted`, drawn inside the row as an `outline` with `outline-offset: -2px`, so the card doesn't clip it, and it leaves the selection's `box-shadow` and `background-color` alone. `--text-muted`, not the accent, so it isn't taken for the selection; it is 4.3:1 or more against the card and the selected tint in both themes, where Obsidian's `--background-modifier-border-focus` is under 3:1. It looks the same whether or not the list has the keyboard focus, so it shows behind a modal the view opened. Until 0.6 the cursor was `--background-modifier-hover` laid over the row as a background-image layer, without a ring.
- **Selected row:** a 3px `--interactive-accent` bar on the left, an inset box shadow so nothing shifts, and `--interactive-accent` mixed 12% into transparent behind it.
- The selection uses `box-shadow` and `background-color`, the focus an `outline`, so a row can show both.
- **Done row:** the green tint of the search (`--ronald-success` at 12%), with the text muted. 0.5: no finished row is drawn any more (§3.7); the rule and its layer go.
- **Block icon (0.5):** `link-2` at `--icon-xs`, `--text-faint`, after the tag pills, never shrunk away by a long text (it is part of the meta, which takes at most half the row).
- **Project line (0.6):** a line of its own at the bottom of the row (the row wraps; the line takes the full width), starting where the task's text starts, so it lines up under it, past the subtask arrow. `folder` at `--icon-xs` and the name, in `--font-ui-smaller`, `--text-muted`, one line, cut off with an ellipsis. An inherited project in `--text-faint`. The project filtered on in `--text-accent`, as the active heading. A pointer cursor on the project, no fill and no hover state of its own. Several projects sit side by side on the line.
- **Project chip (0.6):** drawn as the heading chip, with a `folder` icon before the name and an `x` (`aria-label` "Clear project filter").

### 7.2 Header area

The search field and both chip rows stay at the top of the view while the cards scroll: the header sits above the list, which scrolls on its own. The group titles stick to the top of the list, just under them.

The header, the cards and the selection count keep to a centred column of at most 800px (`--ronald-task-manager-width`), so lines stay readable in a wide view. The space beside it is padding, so the list still scrolls from anywhere in the view and its scrollbar stays at the edge.

### 7.3 Responsive behaviour

- **Narrow** (sidebar or phone, under 400px of view width, a container query): the chip rows scroll sideways instead of wrapping, without a scrollbar. The pills stay on the task's line, so a task is one line.
- **Phone:** the list runs from edge to edge (`.is-phone`), which gives a line 20px more; the text keeps its distance to the edge, and the group titles start in line with the headings' text.
- **Mobile:** compact, following the compact-UI preference. Rows have no minimum touch height (7px padding, as on the desktop), and the group titles and headings have little padding. Headings are as large as on the desktop (`--font-ui-medium`). The floating bar sits 12px above whatever covers the bottom of the view: the home indicator, and Obsidian's own toolbar where it floats over the view (on iOS). That is Obsidian's `--view-bottom-spacing` with the floating navigation bar (as Bases uses it), or `--native-toolbar-clearance` with the native iOS toolbar, kept in `--ronald-bottom-clearance`. The list gets bottom padding as tall as the bar plus that clearance, so the last task can scroll out from under both.

### 7.4 Theme

Only Obsidian CSS variables are used. Light and dark need one rule apart: the card's background (§7.1). Classes are prefixed `ronald-task-manager-`.

### 7.5 Accessibility

- The list is `role="listbox"` with `aria-multiselectable="true"`. A task line is `role="option"` with `aria-selected`. A heading line is `role="presentation"`, and the card title is `role="heading"`.
- The focused task is announced through `aria-activedescendant`; with no task focused the attribute is removed.
- The keys overlay (0.9) is a definition list: each line's keys a `dt` of `kbd`s, what they do its `dd`.
- Floating bar buttons, the heading chip's ✕, the undo action, the two clearing actions, the clear-filters action and the block icon have `aria-label`s.
- A tag modal row has `aria-checked` `true`, `false` or `mixed`.
- The selection doesn't rely on colour alone: the bar on the left is a shape too.

---

## 8. Errors and edge cases

| Situation | Behaviour |
|---|---|
| Task folder not set or missing | Empty state with the hint to set it. The view stays usable once the setting is fixed and the view reopened. |
| A target line changed or vanished before a write | That task is skipped. The notice names how many were skipped. Other tasks proceed. |
| The same task line occurs twice in a note | `findTaskLine` uses the line hint. If that fails, it is "not found" and skipped, never guessed. |
| The note is open with unsaved typing | For a move or delete, `cacheFor` writes the editor's text to the file first (§5.4). The write goes through the editor. |
| The note changes between reading and writing | The guarded write fails for that note. For a move, the notice says "copied to X but left in Y too" when it is a source, and "Nothing moved: X changed; try again" when it is the target (§3.4). For a tag, tick or delete, nothing is written for that note and its tasks count as not found. For an edit, the text goes to the clipboard (§3.6). |
| The target heading is removed while the move modal is open | Nothing is written. Notice: "Heading 'Werk' is no longer in overview". |
| The target note is deleted while the move modal is open | Nothing is written. Notice: "overview is gone". |
| `cacheFor` times out | A move stops as a whole; a delete skips that note. Notice: "… is still being saved; try again" (§5.4). |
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
| → on the last page, ← on the first | The focus goes to the last or the first task. Nothing scrolls. |
| The view is closed during a write | The write completes. Nothing is rendered. |
| Plugin unload | Events, DOM listeners and the scope go with the view (`registerEvent`, `registerDomEvent`). The view type and the URI handler (`registerObsidianProtocolHandler`) are unregistered by Obsidian on unload. |
| A link names a tag or GTD note without a chip | That value is ignored; the other filters of the link still apply (§2.12). |
| A big change burst (Sync pulling many notes) | Debounced to one render. Each note is rebuilt once per `changed`. |
| `b` and today has no Later | Later is added at the end of today, at today's highest heading level (`##` without headings), after a blank line, with the tasks under it (§3.10). |
| `c` without a selection and today has no Later | Nothing is excluded: every visible open task in today goes. |
| Later is deleted while the view is open | The next `b` creates it again: Later is looked up in the note as it is when writing. |
| Later is empty | The tasks go below it, after a blank line (§3.4). |
| More than one Later | The first counts; the others are ordinary headings. |
| Later deeper in the note (`### Later` under `## Werk`) | It counts. Its section runs to the next heading of the same or a higher level. |
| Later has subheadings | `b` puts the tasks right under Later, above its first subheading. The subheadings are part of the section `c` leaves alone. |
| Every target of `b` is in Later already | Nothing is written. Notice: "Already in Later". |
| Undo after `b` added Later | The heading goes too: undo restores the note's whole text. |
| `c` or `b` with selected tasks outside today | They are left alone and stay selected; the notice counts them. With none in today: "No selected tasks in today". |
| `c` or `b` without a selection, nothing visible in today | Nothing is written. Notice: "No open tasks in today". |
| **Note for today** or **Note for overview** not set or gone | Nothing is written. The notice says which (§3.10). |
| *0.5: empty headings* | |
| A note with headings and no open tasks, unfiltered | A card with only its heading lines. A note with neither: no card. |
| A heading whose tasks are all finished | An empty heading: shown only unfiltered with empty headings on. |
| A click on an empty heading | Sets the heading filter; the list says "No tasks match" when no task sits under that name. |
| A heading inside a code block or callout | Not a heading (the cache has none); never shown. |
| Only GTD chips on | Still unfiltered: those notes' empty headings show. |
| *0.5: ticking* | |
| A note's tick write fails (guard) | Its rows stay, open. Notice counts them as not found. Nothing hidden. |
| A ticked parent with open subtasks | The parent goes; the subtasks stay. |
| The last open task under a heading is ticked | The heading goes too, unless empty headings show. |
| A hidden selected task is ticked | Ticked like the others; it leaves the selection. |
| Mod+Z after a tick | The tasks come back open with the next parse (§4.5 W9). |
| An autosave of older text is parsed just after the tick | The row comes back for one parse and goes with the next (§4.5 W9). |
| *0.5: block ids* | |
| `^abc` not at the end (`Bel ^abc morgen`) | Not a block id: plain text, shown and searched as text. |
| A task line with only a block id (`- [ ] ^abc`) | Empty text with the icon. Edit mode shows an empty field; saving it empty gives the usual notice and writes nothing. |
| A block id on a sub-bullet or continuation line | Not shown; it moves with its line and counts in the block-link check. |
| Edit text that ends with the same `^id` | The id isn't appended twice. |
| Edit text that ends with another `^xyz` | Written as typed, before the real id; it is plain text there. |
| A cross-note move of a linked block | Moved; the notice says the links still point to the old note. Mod+Z makes them work again. |
| A move whose source guard fails ("Copied … but left in inbox too") | The block id is in both notes. Links resolve to the old note, which still has it. No extra warning. |
| The target note already has the same block id | Not checked: Obsidian ids are random, so this is rare. Links then resolve to whichever Obsidian finds first. |
| `c` on `- [ ] X #vandaag ^abc` | Overview gets `- [ ] X ^abc`. |
| *0.5: clearing filters* | |
| `0` or the action with no filter set | Nothing happens; the action is disabled. |
| `0` in the search field | A 0 is typed. |
| Selected tasks hidden by a filter | They stay selected and become visible. |
| *0.6: projects* | |
| A link with a display text or a heading (`[[2612-verbouwing\|verbouwing]]`, `[[2612-verbouwing#Fase 1]]`) | A project link: shown as the project, removed whole by `p`. A `p` to the same project keeps it as it is. |
| A project link in the middle of the text (`Bel [[2612-verbouwing]] morgen`) | Left out of the shown text. `p` takes it out whole with one space: `Bel morgen`. |
| An embed (`![[2612-verbouwing]]`) | Not a project link: shown and kept as it is. |
| A link that doesn't resolve, or to a note that isn't a project | Not a project link; never touched. |
| A line with links to two projects | Both shown; a filter on either passes it; `p` leaves one, **No project** none. |
| A task that is only a project link (`- [ ] [[2612-verbouwing]]`) | Its text shows the link. **No project** leaves it alone and says so; `p` to another project replaces the link. |
| An estimate or block id at the end | The link goes before the estimate; the estimate still counts, the block id stays last. |
| Tags right after the checkbox (`- [ ] #werk`) | The link goes before them: `- [ ] [[2612-verbouwing]] #werk`. |
| A subtask under a parent with a project | Belongs to it (inherited). Shown faint only when the row above it doesn't carry it. `p` gives it a link of its own; **No project** leaves it alone and says so. |
| A task linking to a closed project | The project shows below it; a click filters on it. Not offered by `p` or `P`. |
| A project note renamed | Obsidian rewrites the links (with **Automatically update internal links**); the full reload of a rename redraws. The project filter keeps the old name: "No tasks match" until it is set again. |
| A note gets `type: project` while the view is open | Its links become project links at the next render (W11). |
| `p` while the line changed in an editor | The line is found again by its text; when it is gone, the task counts as not found. Never written from the snapshot. |
| Two projects with the same file name in different folders | Both show by name; the filter matches both. Not worth more: project names carry a date. |
| The task manager without the projects feature | No link is a project; `p` and `P` do nothing. |
| An arrow key, PageDown or PageUp with no task focused (0.7) | The first task gets the focus, whatever the direction. Nothing is selected. |
| Shift+arrow, Shift+PageDown or Shift+PageUp with no task focused (0.10) | The first task gets the focus and is selected, whatever the direction. |
| Shift+↑ on the first task, Shift+↓ on the last (0.10) | The focus stays; the task is selected (a new range of one, or the range as it was). |
| Shift+↓ over a range, then a filter change that hides tasks in it, then Shift+↑ (0.10) | The filter ended the range: the hidden tasks stay selected, and Shift+↑ starts a new range at the focus, deselecting nothing. |
| Shift+↓ after `x` on the focused task (0.10) | A new range from the focus: the focused task is selected again, and the next one. |
| `x`, Enter, `o`, `v`, `t`, `p`, `#` or Mod+L with no task focused and nothing selected | Nothing happens. |
| A modal of the view open (`v`, `t`, `p`, `h`, `P`) | The focus stays and shows behind the modal; a press in the modal or on its backdrop keeps it. |
| `o` opens a note, or another tab or pane gets the keyboard focus | The focus is dismissed (design decision in §2.4). Back in the view, ↓ focuses the first task. |
| Switching to another app and back | The focus stays: the keyboard focus moved nowhere inside Obsidian. |
| Dragging the list's scrollbar, or scrolling with the wheel | The focus stays. |
| The focused task is moved, ticked or deleted | The focus goes to the task that followed it. Tasks moved, ticked or deleted from the selection with no task focused leave no focus behind. |
| Enter with a task focused | The edit field is inside the focused row, so the focus stays. A press outside saves the edit (§2.9) and dismisses the focus. |

---

## 9. Settings

No new settings. The view uses existing ones, read when needed:

| Setting | Used for |
|---|---|
| **Task notes folder** | Which notes are listed and offered as move targets. |
| **Note for today / overview / inbox / someday** | The GTD roles, the card order, the GTD chips, Alt+A/S/D/F in the move modal. Today and overview for `c` and `b` (0.4). |
| **Task filter tags** | The tag chips, and the first tag candidates. |
| **Tags to insert at end of line** | Tag candidates. |

| Project statuses (projects feature, 0.6; fixed in the code since 2026-12-12, no longer a setting) | Which projects are open: `p` and `P` offer only those. Read through `ProjectSource.open` when a modal opens. |

0.4 adds no setting: the names "Later" and "Uit vandaag" are fixed in the code. 0.5 adds none either: **empty headings** is view state, toggled with `e`. Nor does 0.6.

---

## 10. Non-functional requirements

- **Performance.** Opening the view reads only the task notes (no vault scan). With 30 notes and 500 tasks: open to first render under 200 ms, a render after a change under 50 ms. No work at plugin load beyond `registerView`, the command, the ribbon icon and the URI handler.
- **Reliability.** No action leaves a task in neither note. Every write is guarded by the text it was computed from.
- **Robustness of Later (0.4).** A missing, deleted, empty, duplicated or nested Later never makes `c` or `b` fail, stop or write somewhere unexpected: `b` creates it, `c` then excludes nothing (§3.10, §8). Tests cover each of these cases in `later.ts`.
- **Data integrity.** Only the lines an action targets change, plus the blank-line tidying `withoutLines` already does on a move. Indentation style (tabs or spaces) of lines that don't move is never touched.
- **Consistency (0.5).** The view and the notes agree except in the windows of §4.5, each bounded and closing by itself. No optimistic UI. Every action reads the note as it is now. A new path that changes the list without a parse is added to §4.5.
- **Block ids (0.5).** No action of the view ever puts text after a block id, or changes or drops one, except a delete, which Mod+Z undoes. A move to another note keeps the id but not its links, and says so (§2.16).
- **Project links (0.6).** Setting a project changes only the target's own line, and on it only links that resolve to a project note, plus one inserted link. The estimate stays read as one, tags stay, a block id stays last, other links and the checkbox are untouched. No task is left without text. Every write resolves the links again on the line as it is then, so a snapshot's idea of what is a project never decides what is removed.
- **Privacy.** Everything stays local. No network calls.
- **Maintainability.** Pure logic (`cards`, `selection`, `moves`, `tagedits`, `taskfilter`, `later`, `linkState` in `urihandler`, from 0.5 `blockIdOf`, `withoutBlockId`, `editableBody`, `setEditableBody`, and from 0.6 `projectlinks` and `manager/projects`) imports no values from `obsidian` and has `node:test` tests next to it. Lint count doesn't go up.
- **Compatibility.** Desktop and mobile. All APIs used exist in `minAppVersion` 1.13.0.

---

## 11. Acceptance criteria

Checked in the TestVault (`VAULT_OBSIDIAN="$VAULT_TEST" ./to-vault.sh`) and with `npm test`.

**Opening and display**

1. **Open task manager** opens a "Tasks" tab in the main area. Running it again with the view open shows that tab and doesn't open a second one.
2. The cards come in the order today, overview, inbox, someday, then the other task notes by name. Each has the same tasks, in the same order, as **Search tasks** shows with no query.
3. A task under `## Werk` in today is shown below a "Werk" heading line in today's card. With a filter set, a heading whose section has no visible tasks isn't shown (0.5: unfiltered, see criterion 63).
4. The focus can't land on a heading line with ↓/↑, `j`/`k` or a click.
5. An inherited tag is shown faint. An own tag is shown as a normal pill.
6. The query and active chips are back after Obsidian restarts with the view open.

**Synchronisation**

7. Typing a new task in an editor shows it in the view within 1 s of the editor saving, without any action in the view.
8. Ticking a task off in an editor removes it from the view.
9. Renaming a task note changes its card title. Moving a note out of the task folder removes its card.
10. After an external edit above a selected task, that task is still selected, and the same task still has the focus.

**Selection**

11. `x` toggles the focused task in the selection. Mod+A selects all visible tasks. Escape with no task focused clears the selection (0.7, criterion 96).
12. With a selected task filtered out, the count under the list says "(1 hidden)", and `t` changes that task too.
13. On the phone, a tap selects a task and the floating bar appears with the count. More taps toggle other tasks. Clearing the last one hides the bar. A long press opens the task's note at its line.

**Moving**

14. `v`, then Alt+D, moves the selected tasks with their subtasks to the end of inbox. They disappear from their old cards and show at the end of inbox's card.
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

26. Mod+L on two open tasks ticks both. *(0.5: replaced by criterion 68.)*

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

34. With 100 visible tasks, → moves the focus about one screen down and scrolls the list with it. ← brings it back to about the same task. → on the last page puts the focus on the last task.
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

**0.3: link**

48. With the view closed, `obsidian://ronald-task-manager?tags=prio&notes=today&heading=Werk` opens it with the `prio` and today chips on and the chip "› Werk ✕".
49. With the view open and filtered, `obsidian://ronald-task-manager?query=bel` shows it with "bel" in the search field and every chip and the heading filter off. The bare `obsidian://ronald-task-manager` shows it with its filters as they were.
50. `npm test` covers `linkState`: no parameters give no state, one parameter clears the others, `#Prio` reads as `prio`, an empty parameter still counts.

**0.3: blank line below a heading**

51. `v` to a heading whose section is empty puts the tasks below it after a blank line. `v` to the end of a note that ends with a heading does the same.
52. `v` on the only tasks right below their own heading, to that heading, changes nothing.

**0.4: clearing today**

53. With two tasks in today selected, `c` moves them with their subtasks to the end of overview under `## Uit vandaag [[<today's daily note>]]`, without `#vandaag`. A second `c` the same day adds to that heading instead of a new one.
54. With no selection and no filter, `c` moves every open task in today except those in Later. Finished hierarchies stay.
55. With no selection and the heading filter "Werk", `c` moves only today's Werk section; overview's Werk tasks don't move.
56. With two tasks selected, `b` moves them to the end of Later's own part, above a subheading of Later if it has one.
57. In a today without Later, `b` adds `## Later` at the end with the tasks under it. Mod+Z takes the heading and the tasks out again.
58. A selection with tasks in today and inbox: `c` moves only today's; the inbox tasks stay selected and the notice says "2 not in today, left alone".
59. `b` on tasks already in Later writes nothing and says "Already in Later".
60. The header actions do what `c` and `b` do, on desktop and on the phone, with and without a selection.
61. The keys overlay (`?`; until 0.9 the hint line) lists `c` and `b`. **Move open tasks to overview** still moves all of today, Later included.
62. `npm test` covers `findLater`: no Later, an empty Later, two Laters, `### Later` under another heading, Later with subheadings, "Later vandaag", and casing.

**0.5: empty headings**

63. With no filter, an empty `## Thuis` in today shows as a heading line in today's card, and so does a heading whose tasks are all finished.
64. Unfiltered, a task note with headings and no open tasks shows a card with its headings; a note with neither has no card.
65. A query, a tag chip or the heading filter hides empty headings. The `a` chip alone keeps today's.
66. `e` hides them and shows them again. The setting is back after a restart. A link (§2.12) and `0` don't change it.
67. ↓, ↑, paging and Mod+A skip empty heading lines.

**0.5: ticking**

68. Mod+L on the focused task removes its row at once (without waiting for the editor to save); the focus is on the next task. Mod+Z brings it back, open.
69. Mod+L on three selected tasks in two notes: all three go, the selection is empty, the floating bar hides, one Mod+Z restores both notes.
70. Mod+L on a parent with an open subtask: the parent goes, the subtask stays.
71. A tick whose note changed between reading and writing leaves the row, open, and the notice says 1 not found.

**0.5: block ids**

72. `- [ ] Bel Jan #prio ^abc123` shows "Bel Jan", the `prio` pill and a faint link icon with tooltip "Block ^abc123". **Search tasks** shows "Bel Jan" without the id. Searching "abc123" finds neither.
73. `t` adding `#thuis` writes `- [ ] Bel Jan #prio #thuis ^abc123`; removing `#prio` then writes `- [ ] Bel Jan #thuis ^abc123`.
74. Enter on it shows `Bel Jan #prio`. Typing ` #thuis` and Enter writes `- [ ] Bel Jan #prio #thuis ^abc123`, and a link `[[today#^abc123]]` elsewhere still opens the task.
75. `c` on `- [ ] X #vandaag ^abc` writes `- [ ] X ^abc` in overview.
76. `v` of a task whose block id is linked from another note, to another task note: the notice adds "links to 1 block still point to …". `b` on the same task: no warning. `#`: "links to 1 block now lead nowhere"; Mod+Z restores it and the link works again.
77. `npm test` covers `blockIdOf`, `withoutBlockId`, the `editableBody`/`setEditableBody` round trip (no id, id, trailing spaces, tab before the id, body ending with the same id), and `addTag`/`removeTag` next to an id. The reported bug is reproduced in the TestVault before the fix and gone after it.

**0.5: clearing filters**

78. With a query, a tag chip, a GTD chip and a heading filter set, `0` clears all four in one redraw. The selection is unchanged and the state is saved.
79. The `filter-x` header action does the same on the desktop and on a phone, where it isn't behind a menu. It is disabled with no filter set. In the search field `0` types a 0.

**0.5: headings and focus**

80. In light and dark, on the desktop and the phone, the focused task right below a heading line is told apart from the heading at a glance: the heading has a fill, the focus a ring (0.7; until 0.6 a neutral shade, against the heading's warm, deeper fill). Screenshots in the TestVault.

**0.5: consistency**

81. Type a task in an editor in a split pane, then click into the view within 1 s: the task shows without waiting for the editor's autosave (catch-up on focus).
82. No list change without a parse other than those in §4.5 W9; a review of the 0.5 diff confirms it.


**0.6: projects**

83. `- [ ] Offerte opvragen [[2612-verbouwing]] \20 #werk` shows "Offerte opvragen \20" with the `werk` pill, and below it "2612-verbouwing" with a folder icon. A task without a project link has no second line.
84. A subtask of that task shows no project line while the parent is listed right above it; with a query that hides the parent, it shows "2612-verbouwing" faint. A task under a plain bullet with a project link shows it faint.
85. `p` on three selected tasks, "verb", Enter: each line gets ` [[2612-verbouwing]]` before its estimate, tags and block id; `- [ ] Bel \20 #prio ^abc` becomes `- [ ] Bel [[2612-verbouwing]] \20 #prio ^abc`, and the status bar's estimate total still counts the 20. The tasks stay selected; one Mod+Z puts every note back.
86. `p` on a task with `[[2611-tuin]]` in the middle of its text, to 2612-verbouwing: the tuin link goes with one space, the verbouwing link goes in after the text. `p` to the project it has already writes nothing.
87. **No project** on `- [ ] [[2612-verbouwing]] #werk` writes nothing and says "left alone: nothing but its project". On a subtask with only an inherited project: "inherits it, left alone".
88. Neither modal offers a klaar or geannuleerd project. `p` lists the last picked project first.
89. `P`, "verb", Enter: only the tasks of 2612-verbouwing show, subtasks that inherit it included, with the chip "2612-verbouwing ✕". **Without project** shows the tasks with no project, own or inherited. The tag and GTD chip counts follow the filter.
90. A click on a project below a task filters on it; a second click clears it; Mod+click opens the project note. On the phone a tap filters without selecting the task.
91. `0` clears the project filter with the others. It is back after a restart. `obsidian://ronald-task-manager?project=2612-verbouwing` and `?notes=inbox&project=-` open the view so filtered.
92. Changing a note's frontmatter to `type: project` while the view is open shows links to it as a project within a second.
93. On the phone, the bar's **Project** button opens the `p` modal, and the bar still fits at 390px wide.
94. `npm test` covers `linkSpans`, `removeLinks`, `insertLink` and `setProjectLink` (start, middle, end, estimate, tags, block id, display text, heading, embed, two projects, nothing but a project, tags after the checkbox), `taskProjects`, `matchesProject`, `displayText`, `projectOrder`, `projectChoices`, the inherited-project rule in `buildCards`, and `linkState` with `project`.

**0.7: focus**

95. Opening the view shows no focus ring; the list has the keyboard focus and no `aria-activedescendant`. Then ↓, ↑, `j`, `k`, → and ← each focus the first task.
96. ↓ ↓ `x` Escape: the ring goes and the second task stays selected. Escape again clears the selection.
97. With a task focused, a click on the header, a heading line, the empty part of the list or another pane dismisses the focus, and the selection doesn't change. A click on another task focuses that one. A press on the focused row's project line, or on the list's scrollbar, keeps it.
98. With a task focused, `/` dismisses the focus, and ↓ in the search field focuses the first task. `t` keeps the focus while its modal is open and after it closes.
99. With a task focused, `o` opens its note; back in the view, no task is focused (design decision in §2.4).
100. A focused, selected row shows the bar, the tint and the ring, in light and dark. On the phone a tap selects without a ring.
101. With nothing selected and no task focused, `v`, `t`, `p`, `#`, Mod+L, Enter, `x` and `o` do nothing.
102. `npm test` covers the focus in `Selection`: none after `layout`, an arrow from none to the first task, `clearFocus` keeping the selection, `refocus` only with a focus, and the fallback when the focused task goes.
**0.8: levels**

103. The header shows three chip rows: tags, `#p0 #p1 #p2` with counts, GTD notes. `q`, `w`, `e` toggle the level chips; `q` and `w` together show the tasks of either level.
104. A subtask without a level shows under its parent's level; one with `#p1` under a `#p0` parent shows under `#p1` only.
105. Shift+H hides and shows empty headings; `e` no longer does. With a level chip on, empty headings don't show; `0` clears the level chips.
106. In the tag modal the levels come first; ticking `#p1` on a task with `#p0` empties `#p0`, and Enter writes `#p1` in its place.
107. `obsidian://ronald-task-manager?tags=p0,thuis` opens with the `#p0` level chip and the `thuis` tag chip on. The levels survive a restart.
108. **Search tasks** has the level row with Alt+Q/W/E; **New task** has it with at most one chip on, and writes the level first among the tags.
109. `npm test` covers `levels.ts` (`levelOf`, `setLevel`, `toggleLevel`, `withOneLevel`, `splitLevels`), `matchesLevel` and `levelCounts`, `isUnfiltered` with a level, `applyTagChanges` with a level, and `linkState` with levels.

**0.9: keys overlay**

110. With the list focused, `?` opens **Keys** with the four groups, and every key of §2.5 is in it. `?` again closes it, and so does Escape; then `j` moves the focus at once.
111. In the search field, and while editing a task, `?` types a question mark and opens nothing.
112. With nothing selected there is no line under the list; with two tasks selected it says "2 selected", and "(1 hidden)" when a filter hides one. The keys are no longer there.
113. On macOS the overlay shows Cmd+A, Cmd+L, Cmd+Z and Cmd+Enter; elsewhere Ctrl.

**0.10: extending the selection**

114. With task 3 focused and nothing selected, Shift+↑ selects tasks 2 and 3 and focuses 2; another Shift+↑ adds task 1.
115. From task 2, Shift+↓ three times selects tasks 2–5; Shift+↑ then deselects 5 and focuses 4. Shift+↑ three more times leaves tasks 1 and 2 selected, the focus on 1.
116. With task 4 selected by `x`, a range from task 2 down to 4 and back leaves 4 selected.
117. With a chip hiding some tasks, Shift+↓ selects only visible ones; the count under the list shows no hidden ones.
118. With no task focused, Shift+↓ (or Shift+↑) focuses and selects the first task.
119. Shift+→ selects every visible task down to the one a page below and scrolls as → does. Shift+click on a task selects every visible task from the focused one to it, without a text selection.
120. ↓, then Shift+↓, starts a new range at the task ↓ focused; what the earlier range selected stays. So does a chip toggled between two Shift+↓ presses.
121. `?` lists Shift+↓, Shift+↑, Shift+→ and Shift+← under **Focus and selection**.
122. `npm test` covers `extend` and `extendTo` in `Selection`: starting a range, shrinking it, keeping what was selected before, only visible tasks, and a new range after another focus move, `x` or a changed list.

---

## 12. Scope

### MVP (0.1, implemented)

The view; cards with heading lines; search and chips; live sync; cursor (since 0.7 the focus) and selection; `x`, `v`, `t`, Enter, Mod+L, `o`, Mod+Z; the move and tag modals; edit mode; the undo stack; mobile long press and floating bar.

### 0.2

Deleting with `#` and the bar's **Delete**; paging with ←/→; the heading filter (`h`, the heading chip, clicking heading lines); chip keys `1`…`9` in place of Mod+1…9, and no more Alt+1…4; the tag modal with checkboxes.

### 0.3 (implemented)

`obsidian://ronald-task-manager`, which opens the view filtered: `query`, `tags`, `notes` and `heading` set the search field, the chips and the heading filter. A link with any of them sets all four; the bare URI keeps the view's filters, as the command does (§2.12). A move under a heading leaves a blank line below it, as **Move line(s) to heading** does (§3.4).

### 0.4 (implemented)

Clearing today: `c` to overview under "Uit vandaag", `b` to today's Later section, on the selection or on all of today you can see; two header actions for them on every platform; `c` and `b` in the hint line (§2.13, §3.10).

### 0.5 (implemented)

Empty headings while unfiltered, toggled with `e` (§2.14); `0` and a `filter-x` header action to clear every filter (§2.15); block ids kept last in every change, shown as a faint icon, left out of edit mode, with a warning when a move or delete leaves links behind (§2.16); ticked tasks leave the list at once (§3.7); heading lines without a fill, so they differ from the cursor, now the focus (§7.1); the consistency windows and catch-up on focus (§4.5).

### 0.6 (implemented)

Projects: a task's project shown below it instead of in its text (§2.17), `p` to set or remove it (§3.11), `P` and a click on a project to filter on it, with **Without project** (§2.18), the `project` link parameter, and the bar's **Project** button.

### 0.7 (implemented)

The focus in place of the cursor (§2.4): a focus ring instead of a shade (§7.1); no task focused when the view opens; an arrow key focusing the first task when none is; the focus dismissed by Escape, by a press outside the focused row, or by the keyboard focus moving to another element, the view's own modals and edit field excepted, without touching the selection; Escape with no task focused clearing the selection; a tap on the phone no longer focusing. Leaving the view dismisses the focus too (a design decision, §2.4).

### 0.9 (implemented)

The keys overlay (`?`, §2.20) in place of the keys on the hint line, which keeps only the selection count.

### 0.10 (implemented)

Extending the selection over a range (§2.4): Shift+↓/↑ by a task, Shift+→/← and Shift+PageDown/PageUp by a page, Shift+click to a task; from an anchor, shrinking back toward it, visible tasks only. The project manager has it too.

### Future

- Redo.
- Rewriting links to a block that moved to another note (0.5 only warns, §2.16).
- A phone control for empty headings.
- A chip or key to show finished tasks.
- Moving tasks to non-task notes (project notes), behind an explicit choice in the move modal.
- Reordering within a card (Alt+↑/↓) and drag and drop.
- Estimates as their own cell, and a total per card.
- Several heading filters at once.
- Creating a project from the `p` modal.
- `p` adding a second project instead of replacing (0.6 keeps one per task).
- The project line in **Search tasks**.
- **Move open tasks to overview** leaving Later alone, so that Later keeps tasks for tomorrow. Kept out of 0.4 on purpose: the command stays as it is.

### Out of scope

- Any database, index file or stored task metadata.
- Creating tasks from the view (**New task** creates; since 2026-12-13 `n` opens it at the focused task's place).
- Due dates, priorities or recurring tasks beyond tags.
- Changing **Search tasks** beyond the refactors in §6.2, and from 0.5 dropping the block id from its task text.
- Tasks outside the task folder.

---

## 13. Implementation sequence

Each phase ends with `npm test`, `npm run lint` and a deploy to the TestVault.

### 13.0d Version 0.10 (done)

1. **Range, pure.** `extend`, `extendTo` and the anchor in `shared/ui/selection.ts`, with tests. *Deliverable:* criterion 122.
2. **Keys and mouse.** The Shift keys in both views' `keys.ts` and the overlay; Shift+click in `pointer.ts` and the project manager's view; `wireClicks` and `wireFocusDismiss` leaving a Shift+press alone. *Deliverable:* criteria 114–121.
3. **Documentation.** This spec, `docs/specs/projectmanager.md`, `docs/taskmanager.md` and the overview in `manager/index.ts`.

### 13.0c Version 0.9 (done)

1. **Overlay.** `KeyHelpModal` in `shared/ui/keyhelp.ts`; `typed` in `listscope.ts` for `#` and `?`. *Deliverable:* criteria 110, 111, 113.
2. **Lines.** `TASK_MANAGER_KEYS` in `keys.ts`, the project manager's in its own `keys.ts`. *Deliverable:* criterion 110.
3. **Count.** `renderSelectionCount` in `shared/ui/rowlist.ts` in place of `renderHint`; the line hidden while empty. *Deliverable:* criterion 112.
4. **Documentation.** This spec, `docs/specs/projectmanager.md`, `docs/taskmanager.md` and the overviews in `manager/index.ts` and `projects/index.ts`.

### 13.0b Version 0.7 (done)

1. **Selection, pure.** `focused` in place of `cursor`, none after `layout`, `clearFocus`, `refocus`, with tests. *Deliverable:* criterion 102.
2. **Keys and clicks.** Escape in two layers, ↓ from the search field, the phone's tap without focus, `refocus` in `commands.ts`. *Deliverable:* criteria 95, 96, 101.
3. **Dismissing.** `wireDismiss`, now in `pointer.ts`. *Deliverable:* criteria 97–99.
4. **Look.** The ring in `styles.css`, `is-focused` in place of `is-cursor`. *Deliverable:* criterion 100.
5. **Documentation.** The overview in `manager/index.ts`, `docs/taskmanager.md` and this spec, with the design decision in §2.4.
6. **Splitting `view.ts`** without a change in behaviour: `pointer.ts`, `narrowing.ts`, `projectnotes.ts` and `catchup.ts` (§6.2). *Deliverable:* criteria 95–99 again in the TestVault.

### 13.0a Version 0.6 (done)

1. **Project links, pure.** `tasks/projectlinks.ts` with its tests first: every case of criterion 94 for lines. *Deliverable:* `setProjectLink` on every form in §8.
2. **The source.** `ProjectSource` through `main.ts`, `tasks/index.ts` and **New task**, `projectSourceOf` in `projects/`. *Deliverable:* **New task** unchanged; lint shows no new dependency problem.
3. **Rows and filter, pure.** `manager/projects.ts`, `Narrowing`, `text` and `projects` on rows, the inherited rule, `projectChoices`, with tests. *Deliverable:* criteria 83–84 in tests.
4. **Display.** The lookup in `view.ts`, the project line in `render.ts` and `styles.css`, the project events. *Deliverable:* criteria 83, 84, 92 in the TestVault.
5. **Setting.** `setProject` in `actions.ts`, `ProjectModal`, `p`, the bar button. *Deliverable:* criteria 85–88.
6. **Filtering.** `ProjectFilterModal`, `P`, the chip and state in `header.ts`, clicks on projects, `project` in the URI. *Deliverable:* criteria 89–91.
7. **Documentation.** The overview in `manager/index.ts`, `docs/taskmanager.md`, `README.md`, `AGENTS.md`, and the TestVault's `testvault-handleiding.md` with tasks linking to open and closed projects, a subtask under a project task, and a task that is only a project link.

### 13.0 Version 0.5 (done)

1. **Reproduce the block id bug** in the TestVault: the tag modal and edit mode on `- [ ] Bel #prio ^abc123`. Found: the tag modal writes correctly and only the row showed it wrong; edit mode wrote it wrong (§2.16).
2. **Block ids, pure.** `blockIdOf` and `withoutBlockId` in `shared/markdown.ts`; `addTag` on them; `taskText` dropping the id; `editableBody` and `setEditableBody`. Tests first, including the form found in step 1. *Deliverable:* criterion 77, and 73 and 75 in the TestVault.
3. **Ticking.** `ticked` in place of `keepVisible` in `cards.ts` (tests), `tickTasks` without reopening, the drop per rebuilt note in `view.ts`/`store.ts`, the focus after a tick. *Deliverable:* criteria 68–71.
4. **Empty headings.** `isUnfiltered` and `emptyHeadings` in `buildCards` (tests: unfiltered, GTD chip only, each filter, notes with headings only, with neither), the view state in `header.ts`, `e` in `keys.ts`. *Deliverable:* criteria 63–67.
5. **Clearing filters.** `isFiltered` and `clearFilters` in `header.ts`, `0` in `keys.ts`, the `filter-x` action. *Deliverable:* criteria 78–79, on a phone too.
6. **Block ids in the view.** The icon in `render.ts`, edit mode on `editableBody`, `blocklinks.ts` and the notices of `movetasks.ts` and `deletetasks.ts`. *Deliverable:* criteria 72, 74, 76.
7. **Look.** The heading line and the block icon in `styles.css`, the hint line. *Deliverable:* criterion 80, in both themes, desktop and phone.
8. **Catch-up on focus** in `view.ts`. *Deliverable:* criterion 81; then review the diff for criterion 82.
9. **Documentation.** The overview in `manager/index.ts` (keys `e`, `0`, the action), the user guide `docs/taskmanager.md`, and the TestVault's `testvault-handleiding.md` with a note that has empty headings, finished-only headings and linked block ids. No command changes, so `docs/commands.md` stays as it is.

### 13.1 Version 0.4 (done)

1. **Later, pure.** `later.ts` with `findLater` and `inLater`, and its tests, including every case in §8. *Deliverable:* criterion 62.
2. **Targets.** `clearing.ts`: the targets with and without a selection (visible, open, in today, outside Later), the finished check for `c`, the counts for the notice. Pure where it can be, with tests.
3. **Moving.** The `dayHeading` and `later` targets in `insertTasks` (`moves.ts`), the line change for the today tag, and `movetasks.ts` taking them, with tests in `moves.test.ts`. *Deliverable:* criteria 53–59.
4. **Keys and UI.** `c` and `b` in `keys.ts` and `commands.ts`, the two header actions in `view.ts`, the hint line in `render.ts` with its ellipsis in `styles.css`. *Deliverable:* criteria 60–61, on the phone too.
5. **Documentation.** The overview in `manager/index.ts`, the user guide `docs/taskmanager.md`, and the TestVault's `testvault-handleiding.md` with a today note with and without Later.

### 13.2 Version 0.2 (done)

1. **Chip keys.** The `'none'` modifier in `filterbar.ts`; digits and no Mod/Alt digits in `keys.ts`; drop the capture listener from `header.ts`. *Deliverable:* criteria 32–33. Done first, since it gives the app's keys back.
2. **Paging.** Page positions in `list.ts`, →/← and PageDown/PageUp in `keys.ts`. *Deliverable:* criteria 34–35.
3. **Deleting.** `deletetasks.ts` on top of `takeTasks`, the `#` key, the bar's **Delete** button, the undo action. *Deliverable:* criteria 45–47.
4. **Tag modal.** `nextTagState` and `applyTagChanges` in `tagedits.ts` with tests, then `tagmodal.ts` rebuilt with checkboxes and the footer. *Deliverable:* criteria 20–22, 41–44.
5. **Heading filter.** `headingsAbove` and `headingChoices` in `cards.ts` with tests, `headingmodal.ts`, the heading chip and view state in `header.ts`, clicks on heading lines in `render.ts`. *Deliverable:* criteria 36–40.
6. **Documentation.** The overview in `manager/index.ts`, the keys in that overview, the TestVault's `testvault-handleiding.md`.

### 13.3 Version 0.1 (done)

1. **Refactor, no behaviour change.** Add `taskfilter.ts` and `taskorder.ts` with tests, and have `search.ts` use them. Add the start-line variant to `listblocks.ts` and extract the section rule from `headingmove.ts`, with tests. *Deliverable:* identical **Search tasks** and move commands; compare the command list before and after.
2. **Read-only view.** `index.ts`, `view.ts`, `store.ts`, `cards.ts`, `render.ts`: the command, ribbon icon, cards with heading lines, search and chips, live sync, view state. *Deliverable:* criteria 1–10.
3. **Cursor (now the focus), selection, opening.** `selection.ts`, keys, mouse, `o`/Mod+Enter, hint line. *Deliverable:* criteria 11–12.
4. **Writing.** `writer.ts` and `undo.ts`, then Mod+L, the tag modal with `tagedits.ts`, and edit mode. *Deliverable:* criteria 20–26, 29.
5. **Moving.** `moves.ts` and `movemodal.ts`, wired to the writer and the undo stack. *Deliverable:* criteria 14–19, 27–28.
6. **Mobile.** `touch.ts`: tap to select, long press to open, floating bar, narrow layout. *Deliverable:* criterion 13 on a phone.
7. **Documentation.** The overview in `manager/index.ts` and `tasks/index.ts`, `AGENTS.md` layout, `docs/commands.md`, and a section in the TestVault's `testvault-handleiding.md` with notes to try it on. *Deliverable:* criteria 30–31.

---

## Recommended architectural decision

A custom `ItemView` as the sub-feature `src/tasks/manager/`. It keeps a display-only snapshot of the task notes, updated note by note from `metadataCache` `changed` events. Every write goes through one writer that re-reads the note, finds each line again, and edits it through the open editor or `vault.process`. The view reuses `tasks/` logic (task items, list blocks, tag lines, GTD notes, filter bar), and moves the filter and order rules it shares with **Search tasks** into modules of their own instead of copying them.

## Most important implementation principle

Never write from the snapshot. Every action re-reads the note, finds its lines by their text, writes only if the note is still what it read, and writes a move to the target before removing it from the source. Then no change made elsewhere in the meantime can be overwritten or lost.
