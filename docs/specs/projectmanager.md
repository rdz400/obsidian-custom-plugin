# Project manager

| | |
|---|---|
| Project | Plugin van Ronald: project manager view |
| Version | 0.5 |
| Status | Draft of 2026-12-12 from `brainstorm/2026-12-12-project-manager.md`, revised the same day with Ronald's notes (§9). 0.1 built on 2026-12-12: everything below except what is marked **later**. Checked in the TestVault on the desktop (status keys, undo, new project, `t`, `m`); the phone (F30–F32) not yet. 0.2 built on 2026-12-12 and checked in the TestVault on the desktop: `?` shows every key in an overlay, and the line under the list keeps only the selection count (F34). 0.3 agreed and built on 2026-12-13, checked in the TestVault on the desktop; the phone not yet: Shift+`T` shows the focused project's open tasks (F35), and a note chosen in that modal or in `m`'s opens outside the view's tab. 0.4 agreed and built on 2026-12-13: the open tasks move to plain `t`, and the view's own `t` for **New task** goes: the **New task** command fills in the project the view is on (F22). 0.5 agreed and built on 2026-12-13: Shift+↓/↑, Shift+→/← and Shift+click extend the selection over a range, as in the task manager (F36). Open questions in §8 |
| Platform | Obsidian desktop and mobile (`isDesktopOnly: false`) |
| Technology | TypeScript, Obsidian plugin API (`ItemView`, `Scope`, `MetadataCache`, `FileManager.processFrontMatter`), `node:test` |
| Code | `src/projects/manager/`, a sub-feature of `projects/` |
| Related | `docs/domain/project.md`, `docs/specs/taskmanager.md`, `docs/searchcards.md`, `docs/specs/newtask.md` |

---

## 1. Overview

### 1.1 What it is

The project manager is a view that stays open in a tab, like the task manager. It lists the open projects in cards, one per status, and lets you change a project's status with one key, see at a glance how many open tasks and milestones each project has, see those tasks and milestones, add a new task to a project, and start a new project.

### 1.2 Problem it solves

Projects are managed today in the projects base (`0-werkruimte/bases/projecten.base`), with **Search projects**, **Search project milestones** and **Set project status in frontmatter** next to it. That falls short in six ways:

1. **Milestones are hidden.** How many milestones a project has only shows after opening its note or running **Search project milestones**.
2. **Changing a status is slow.** In a base: go to the field, delete the value, type the new one.
3. **The status takes a column.** It has to be visible in every row to be editable, where a grouping heading would do.
4. **Bases are poor on the phone.** The table is small and needs sideways scrolling.
5. **`eind` drifts.** A status changed in a base doesn't set or clear `eind`, so invariant P2 (`docs/domain/project.md`) breaks.
6. **Tasks are out of reach.** You can't see how many tasks a project has while managing projects, or add one to it there.

The base, **Search projects** and **Search project milestones** stay: the base for closed projects and other views, the search as a quick way to find a project and copy a link to it.

### 1.3 Main concept

- The open projects are grouped under their status: one card per status, with the status as its title, as in **Search projects**. A project row shows its name, a small count of its milestones (reached/total) and of its open tasks.
- Closed projects (klaar, geannuleerd) are never in the view. Closing a project makes it leave; the base shows them.
- A letter filters, Shift+the letter changes: `a` `s` `d` `f` toggle the chips of the four open statuses; Shift+`a` … Shift+`h` give the focused or selected projects a status, the six of §2.1. The project then moves to its new card, or leaves the view.
- `n` starts a new project, `t` shows the focused project's open tasks, `m` its milestones. The command **New task**, run while the view is active, fills in the focused project (0.4).
- The project notes are the only data. The view keeps no state of its own about projects.

### 1.4 Principles

The task manager's principles (`docs/specs/taskmanager.md` §1.4) hold here too:

1. **The note is the source of truth.** The view shows what it last read, and every write reads the note as it is now.
2. **Always in step.** A change to a project note or a task note, wherever it comes from, shows without a refresh.
3. **Separate but not duplicated.** The view reuses the project search's counting, the milestone parsing and the task manager's building blocks (filter bar, focus and selection, pointer handling, floating bar, keys overlay, look) through `shared/` and `styles.css`, rather than copying them.
4. **Nothing gets lost.** A status change can be undone, `eind` included.
5. **The app's keys stay the app's.** No Mod+letter or Mod+digit chords of the app are taken, except Mod+A, Mod+Z and Mod+Enter, which mean in the view what they mean in the task manager.

---

## 2. Statuses become domain knowledge

Decided on 2026-12-12: the project statuses are no longer a setting. They are part of the domain, fixed in the code (`src/projects/statuses.ts`) and described in `docs/domain/project.md`. A new status is a change to the code and the domain docs together.

### 2.1 The statuses

In this order, which is the order everywhere: cards, chips, keys, **Set project status in frontmatter**, **Search projects**, **Search project milestones**.

| Key | Status | Open or closed | Meaning |
|---|---|---|---|
| `a` | `actief` | open, active | I'm working on it now. The number of active projects is my work in progress (WIP), and I keep it small. |
| `s` | `backlog` | open | I could start on it now, but my WIP of active projects is full. |
| `d` | `wachten` | open | Waiting on something outside me: a date, a person, an external dependency. There is nothing I can do on it now. |
| `f` | `misschien` | open | I'm not sure I want to do it (someday). |
| `g` | `klaar` | closed | Done: the outcome is reached. |
| `h` | `geannuleerd` | closed | Stopped: I decided not to reach the outcome. |

The letter is the status's chip in the view (open statuses only) and, with Shift, the key that sets it.

### 2.2 The rule for `eind`

One rule, used by the view and by **Set project status in frontmatter**:

- Setting an **open** status removes `eind` (leaves `eind:` empty).
- Setting a **closed** status on a project that wasn't closed sets `eind` to today (`YYYY-MM-DD`).
- Setting a **closed** status on a project that was already closed keeps its `eind`; one without `eind` gets today.

### 2.3 What moves out of the settings

- The setting **Project statuses** (`projectStatuses`) goes. Its `value` and `closed` become the domain list above; `icon` a fixed presentation detail next to it.
- `hidden` goes too. **Search projects** and **Search project milestones** show the open projects while no chip is on, and a closed one only while its chip is on, as Ronald's settings had it; the project manager shows open projects only.
- The old `projectStatuses` key was removed from the main vault's `data.json` on 2026-12-12.
- `docs/domain/README.md` (three layers) and `docs/domain/project.md` (statuses, rules, binding) change with it.

---

## 3. Data model

### 3.1 The project note

A project is a note with `type: project` in its frontmatter, in any folder; a note in the templates folder is never one (`docs/domain/project.md`). The project template:

```yaml
---
datum: 2026-12-12        # created; always filled
type: project            # always filled
links:                   # related links
gebieden:                # links to area notes
status: backlog          # always filled; one of §2.1
tags:
eind:                    # the day the project closed; only while closed
herinnering:             # a date to be reminded on
---
```

| Key | Read by the view | Written by the view | Use |
|---|---|---|---|
| `type` | yes | when creating | Tells a project |
| `status` | yes | yes | Card, chips, status keys |
| `eind` | yes | yes | Set or cleared with the status (§2.2); drift cue |
| `datum` | no | when creating | |
| `herinnering` | no | when creating (empty); **later**: set from the view (Q2) | |
| `gebieden` | no | when creating (empty) | **Later**: show or filter on areas (Q1) |
| `links`, `tags` | no | when creating (empty) | |

Apart from creating a project (§4.7), the view writes only `status` and `eind`, and nothing else in the frontmatter or the body.

### 3.2 What the view derives

```ts
/** One open project as the view last read it. Display only. */
interface ProjectRow {
    /** The note's path: the row's key. */
    path: string;
    name: string;
    /** The frontmatter `status` as text; '' when missing, empty or not text. */
    status: string;
    /** `eind` is set although the status is open (P2). */
    drift: boolean;
    /** Top-level milestones in the note, and how many of those are reached. */
    milestones: { reached: number; total: number };
    /** Open tasks in the task notes that belong to the project. */
    openTasks: number;
}
```

- **Open**: a project whose status isn't closed; no status, or one not in §2.1, counts as open (`docs/domain/project.md`).
- **Milestones**: the task hierarchies of the project note (`taskHierarchies` in `projecttasks.ts`): a checkbox under no other checkbox, with what hangs under it. A hierarchy is reached when its top checkbox is `[x]`; any other marker is not reached. Read from the metadata cache, without reading the note.
- **Open tasks**: as **Search projects** counts them: every open task in the task notes that belongs to the project, through its own link or one inherited from a list item above it (`docs/domain/interactions.md`). Kept per task note and recounted only for the task note that changed.
- **Drift**: `eind` set while the status is open (P2), or a status not in §2.1.

### 3.3 View state

Kept across restarts: the query and the active chips. A view opened for the first time has the chips **actief** and **backlog** on. The selection, the focus and the undo stack are not kept.

---

## 4. Functional requirements

Must unless marked **should**, **could** or **later**.

### 4.1 Opening

- **F1.** Command **Open project manager** and a ribbon icon open the view in a new tab, or bring the open one forward. There is at most one.
- **F2.** The view works in a sidebar too, in the narrow layout.
- **F3 (later).** `obsidian://ronald-project-manager?status=actief,wachten&query=tuin` opens it filtered, like the task manager's link.

### 4.2 Listing

- **F4.** Every open project is listed, in one card per status in the order of §2.1. A card without projects isn't shown. Closed projects are never listed.
- **F5.** Projects without a status come in a card **geen status** after the four; each unknown status value gets a card of its own after that, in alphabetical order (§7).
- **F6.** A row shows, on one line: the project's name, its milestones as `reached/total` (left out when the note has none), and its open tasks (left out at zero). Both small and muted: present, not in your face.
- **F7.** A row out of step (§3.2) gets one cue, with a tooltip saying what's wrong.
- **F8.** Within a card, projects are ordered by name (Q3).

### 4.3 Changing the status

- **F9.** Shift+`a` … Shift+`h` sets the status of §2.1 on the targets: the selected projects, or the focused one when none are selected.
- **F10.** One write per project, through `processFrontMatter`, sets `status` and `eind` together by the rule of §2.2, from the note as it is at the moment of writing.
- **F11.** A project whose `status` and `eind` already are what the rule gives is not written. So Shift+the letter of a project's own open status only writes when it repairs `eind`.
- **F12.** The project moves to its new card; focus and selection go with it. A project that gets a closed status, or a status whose chip is off, leaves the list; the focus goes to the project now in its place.
- **F13.** Mod+Z undoes the last status change, for every project it touched: `status` and `eind` go back to what they were. Undo checks first that the note still holds what the change wrote, and leaves a project alone when it doesn't.
- **F14.** A notice says what happened ("3 projects to klaar", "2612-verbouwing to wachten").

### 4.4 Filtering

- **F15.** A search field narrows the list on the project's name, ignoring case. `/` goes to it.
- **F16.** A chip per open status; `a` `s` `d` `f` toggle them. With several on, you see the projects of each. With none on, you see every open project, those without a known status too.
- **F17 (later).** A chip "without open tasks", as `tasks=zonder` in the project search: an active project without a task has no next step.
- **F18.** `0`, or a header action, clears the query and every chip.
- **F19.** A chip shows how many projects it would show.

### 4.5 Focus, selection and opening

- **F20.** Focus and selection work as in the task manager (`docs/specs/taskmanager.md` §2.4): ↓/↑ and `j`/`k` move the focus, →/← and PageDown/PageUp a page, `x` selects, Mod+A selects all visible, Escape takes off the focus and then the selection.
- **F36 (0.5).** Shift+↓ and Shift+↑ extend the selection over a range of visible projects, as in the task manager (`docs/specs/taskmanager.md` §2.4, 0.10): from the project focused when the range started to the focus, which moves along. With `261103-tuin` focused and nothing selected, Shift+↑ selects it and the project above, and focuses that one. Going back toward the start shrinks the range again, but never deselects a project selected before it started; projects the chips or the query hide are never added. Shift+→/← and Shift+PageDown/PageUp extend it a page, Shift+click to the clicked project. With no project focused, Shift+↓ or Shift+↑ focuses and selects the first one. The range crosses cards, as the focus does. Any other focus move or selection change ends it, and so does a change to the list (a chip, a status change moving a project). What it selected stays selected.
- **F21.** Enter or `o` opens the focused project's note, in the tab used last other than the view's own; Mod+Enter in a new tab. A click focuses, Mod+click selects too, a click on the card title does nothing.
- **F34 (0.2).** `?` shows every key in an overlay, as in the task manager (`docs/specs/taskmanager.md` §2.20): in the groups **Focus and selection**, **Set the status**, **Projects**, **Filters** and **Open**. 0.4: `t` (open tasks) in **Projects**; **New task** isn't a key of the view, so it isn't listed. `?` again or Escape closes it. In a text field `?` types. Under the list the desktop shows only the selection count, while something is selected; the keys that line listed until 0.2 are in the overlay.

### 4.6 Tasks and milestones

- **F22.** The command **New task** (and its ribbon icon), run while the project manager is the active view, opens with the view's project already in its project field: the focused project, or else the one selected project; with neither, or with several selected, it opens empty, as anywhere else. On the phone also **New task** on the floating bar, with one project selected. The new task goes where **New task** puts it by default. Only new tasks: the view doesn't link existing tasks to a project. Until 0.4 the view's own key `t` did this; the command's hotkey replaces it, so the view needs no key of its own. The tasks feature asks the projects feature for the project through `ProjectSource.current` (N7).
- **F23.** `m` shows the milestones of the focused project as **Search project milestones** shows them, limited to that project: no status chips and no heading with the project's name, finished ones hidden until **open** is switched off. A project without milestones gives a notice. 0.3: a milestone chosen there opens in the tab used last other than the view's own (as F21), no longer in the view's tab.
- **F35 (0.3).** `t` (Shift+`T` in 0.3) shows the open tasks of the focused project in a modal, as `m` shows its milestones; on the phone, **Tasks** on the floating bar, with one project selected. A project without open tasks gives a notice ("No open tasks in 2612-verbouwing").
    - **Which tasks**: the open tasks the row counts (§3.2): every open task in the task notes that belongs to the project, through its own link or one inherited from a list item above it.
    - **As hierarchies**, as the milestones show: each highest of those tasks, one with no open task above it that belongs to the project too, with what hangs under it, rendered as it reads in the note. Finished tasks under it are left out with all that hangs under them (`openTaskMarkdown`). So 7 in the row can be 3 hierarchies in the modal.
    - **The project's link is left out** of the lines, as the task manager leaves it out of a task's text (`docs/specs/taskmanager.md` §2.17): the modal already says whose tasks they are. A line that is nothing but that link keeps it. Other links stay.
    - **In a card per task note**, headed and ordered as in **Search tasks**: the GTD notes first, with their role and icon ("today"), then the others by name. That is the tasks feature's knowledge, so it comes in through `main.ts` with **New task** (N7); without it the cards are headed by the note's name and ordered by it.
    - **Open only.** Typing narrows on the text of the hierarchy. Enter opens the task note at the highest task, in the tab used last other than the view's own (as F21), Mod+Enter in a new tab; a click on a link in a task follows it. Nothing is written: ticking off, moving and the rest stay in the task manager (F24).
    - **No chips, no heading** with the project's name, as `m`. The modal shows what the notes held when it opened; it doesn't follow changes while open.
- **F24 (later).** A key opens the task manager with its project filter set to the focused project.

### 4.7 New project

- **F25.** `n`, or the header action **New project**, asks for a name. Enter creates the project; Escape cancels.
- **F26.** The note is `1-projecten/<name>.md`: the name as typed, without a date in front, less the characters a note's name can't hold (`\ / : * ? " < > | # ^ [ ]`), spaces collapsed. The folder is made when it doesn't exist.
- **F27.** Its content is the template's frontmatter (§3.1), written by the plugin: `datum` today, `type: project`, `status: backlog`, the other keys empty. No body.
- **F28.** A name with nothing left once those characters are gone, or a note that already exists, gives a notice and creates nothing.
- **F29.** The new project gets the focus once it is listed, which is when the backlog chip is on or no chip is.

### 4.8 Mobile

- **F30.** A tap selects or deselects a project; a long press opens its note, as in the task manager.
- **F31.** While something is selected, a floating bar shows: the count, **Status** (a menu of the six statuses), **New task**, **Tasks** (0.3) and **Milestones** (only with exactly one selected), **Clear**. Icons only, with `aria-label`s, fitting a 320px phone.
- **F32.** New project, undo and clear filters are header actions.

### 4.9 Changes to existing commands

- **F33.** **Set project status in frontmatter**, **Search projects**, **Search project milestones**, **Add project to frontmatter** and the open projects passed to the tasks feature take their statuses from the domain list (§2) instead of the setting. **Set project status in frontmatter** follows §2.2.

---

## 5. Layout

The view looks like the task manager: the same header, chips, sticky card titles, cards, rows, focus ring, selection bar, selection count, keys overlay and floating bar. It reuses the task manager's layout classes in `styles.css` and adds its own only for what differs.

```
┌─ Projects ──────────────────────────────── ⊘ + ↶ ┐   clear filters, new project, undo
│ Search projects…                                 │
│ [actief 4] [backlog 9] [wachten 2] [misschien 6] │   chips a s d f
├──────────────────────────────────────────────────┤
│ ▶ actief                                         │   card title: the status pill
│ ──────────────────────────────────────────────── │
│   260901-verbouwing                  ◇ 2/5  ☐ 3  │   milestones reached/total, open tasks
│  ▌261103-tuin                        ◇ 0/2  ☐ 7  │   focused/selected
│   261010-belasting                     ⚠         │   drift cue
│ ──────────────────────────────────────────────── │
│ ⏱ wachten                                        │
│ ...                                              │
├──────────────────────────────────────────────────┤
│ 1 selected                                       │   selection count (desktop, while something is selected)
└──────────────────────────────────────────────────┘
```

### 5.1 Keys

| Key | Does |
|---|---|
| `a` `s` `d` `f` | Toggle the chip of actief, backlog, wachten, misschien |
| Shift+`a` … Shift+`h` | Set actief, backlog, wachten, misschien, klaar, geannuleerd on the targets (F9) |
| `n` | New project (F25) |
| `t` | Open tasks of the focused project (F35) |
| `m` | Milestones of the focused project (F23) |
| ↓ ↑ `j` `k`, → ← PageDown PageUp | Move the focus, by one or by a page |
| Shift+↓ Shift+↑, Shift+→ Shift+← Shift+PageDown Shift+PageUp | Extend the selection, by one or by a page (F36) |
| `x`, Mod+A, Escape | Select, select all, dismiss |
| Enter, `o`, Mod+Enter | Open the note, in a new tab |
| `/` | Search field |
| `0` | Clear every filter |
| Mod+Z | Undo the last status change |
| `?` | Show every key in an overlay (F34) |

---

## 6. Non-functional requirements

- **N1. Data integrity.** What the view shows matches the project notes and the task notes. No optimistic UI: a row moves only after its write succeeded and Obsidian has read the note again. The moments showing can lag are the task manager's (§4.5 there: typing not yet saved, the 50 ms render delay, a note not yet indexed); none can cause a wrong write.
- **N2. Safe writes.** A write goes through `processFrontMatter` on the note as it is now, never from the view's copy. An editor of that note with unsaved changes is saved first. A note that is no longer a project when the write runs isn't touched.
- **N3. Staying in step.** The view follows `metadataCache` `changed`, and `vault` `delete` and `rename`, for project notes (status, milestones) and for task notes (counts). Renders are debounced (50 ms) and keep the scroll position and the focus.
- **N4. Speed.** Opening and every redraw stay under 100 ms with 300 projects on the phone. Task counts are recounted per changed task note, not by reading every task note again.
- **N5. Mobile.** Usable on a 390px phone without sideways scrolling; everything the keys do can be done by touch.
- **N6. Accessibility.** The list is a listbox with `aria-activedescendant`; chips and bar buttons have labels.
- **N7. Separable.** `projects/` doesn't import `tasks/`. Opening **New task** with a project, and how **Search tasks** heads and orders a task note's card, come from the tasks feature through `main.ts` (`tasksForProjectsOf`); the other way, `projectSourceOf` tells the tasks feature the open projects and (0.4) the project the view is on (`current`). Without the first the floating bar has no **New task** and the cards of `t` go by name; without the second **New task** never fills in a project. What both managers use (selection, pointer handling, floating bar, the keys overlay and the selection count, opening a note) moves to `shared/`.
- **N8. Testable.** Grouping, ordering, filtering, the `eind` rule, drift, the new project's name and content and (0.3) which task hierarchies belong to a project are pure functions in files of their own, with `node:test` tests.
- **N9. No new settings.**
- **N10. Docs.** The feature overview in `projects/index.ts`, `docs/domain/project.md`, `docs/domain/README.md` and `docs/commands.md` are updated with the change. **Later**: a user guide `docs/projectmanager.md`.

---

## 7. Edge cases

| Case | Behaviour |
|---|---|
| No `status`, or an empty one | Card **geen status**, after the four. Open. Shown while no chip is on. Shift+letter sets one. |
| A status not in §2.1 (`refining`, `nu`, `Actief`, a typo) | A card per value, after **geen status**, with the drift cue. Matching is exact. Open. Shown while no chip is on. Shift+letter replaces it. |
| `status` is a list or not text (`[actief]`) | Treated as unknown, shown as its text. Shift+letter writes a plain value. |
| Open with `eind` set | Drift cue. Shift+letter of any open status, its own included, removes `eind`. |
| Closed → closed (klaar → geannuleerd), through **Set project status in frontmatter** | `eind` keeps its date. |
| A project gets a closed status | It leaves the view; Mod+Z brings it back, with `eind` as it was. |
| Closing a project with open tasks | Allowed; the tasks are left alone (Q6). |
| Mixed selection, some already as the rule wants | Only the others are written; the notice counts those. |
| The note changes between showing and writing | The write reads it anew and acts on the note as it is now. When it is no longer a project, nothing is written. |
| A project note renamed or moved | Its row follows after the redraw. |
| A note gains or loses `type: project` | Its row appears or disappears. |
| Invalid YAML in a project note | Obsidian gives no frontmatter, so the note isn't a project to the view; nothing is written to it. |
| A template with `type: project` | Never listed (`templateMatcher`). |
| A milestone with subtasks | Counts once; its subtasks don't count. |
| A milestone marker other than `[x]` (`[-]`, `[/]`) | Not reached, until milestone states are defined. |
| A task linking to two projects | Counts for both. |
| A task that inherits a project link from a list item above it | Counts, as in **Search projects**. |
| `t` or `m` with no project focused | Does nothing. |
| Shift+↓ over projects, then Shift+letter moves them to another card | The list changed, so the range ends; the projects stay selected (F12), and the next Shift+↓ starts a new range at the focus. |
| **New task** while the view is active, with no project focused and not exactly one selected | Opens empty, as elsewhere. |
| **New task** while the view is open but another tab is active | Opens empty; only the active view fills in. |
| `t`: a task that belongs through a plain bullet above it (`- Verbouwing [[2612-verbouwing]]` with tasks under it) | The bullet isn't shown; each open task under it is a hierarchy of its own. |
| `t`: an open subtask that links to the project under a task that doesn't | A hierarchy of its own; the task above it isn't shown. |
| `t`: an open subtask under a finished task that links to the project | Belongs (inherited) and is open, so a hierarchy of its own; the finished task isn't shown. |
| `t`: a hierarchy with a subtask linking to another project too | Shown whole; the subtask belongs to both. |
| `?` in the search field or the new project's name | Types a question mark; the overlay opens only from the list. |
| New project with a name that already exists today | Notice "already exists"; nothing created. |
| New project while a chip hides backlog | Created, with a notice; not focused, as it isn't listed. |
| Undo after the note changed elsewhere | That project is skipped, with a notice; the others are undone. |

---

## 8. Open questions

1. **Areas.** Show `gebieden` in the row, filter on it, or neither? Later.
2. **Herinnering.** Setting `herinnering` from the view: a key and a date picker? Later.
3. **Order within a card.** By name for now (the date prefix makes that the order of creation). Something else later?
4. **Closing with open tasks.** Not known yet: leave them (0.1), warn, or offer to cancel or move them? Shared with the open question in `docs/domain/interactions.md`.
5. **Where the statuses live.** In `projects/statuses.ts` for 0.1. A `src/domain/` that every feature may import (`brainstorm/2026-12-12-domain-model.md`) can take them later.

---

## 9. Decisions

| Date | Decision |
|---|---|
| 2026-12-12 | The statuses are domain knowledge, not a setting (§2) |
| 2026-12-12 | `backlog` means: could start, but the WIP is full. `wachten` means: waiting on something outside me |
| 2026-12-12 | Closed projects are not in the view at all; the base shows them |
| 2026-12-12 | The view opens with the chips actief and backlog on |
| 2026-12-12 | A letter filters, Shift+the letter sets the status. Mod+letter was considered and dropped: Mod+A selects all, and Cmd+H hides Obsidian on macOS |
| 2026-12-12 | Going back to an open status removes `eind`; between closed statuses `eind` keeps its date |
| 2026-12-12 | `n` makes a new project, in `1-projecten`, with frontmatter written by the plugin; `t` adds a new task to a project (until 0.4). Existing tasks aren't linked from the view |
| 2026-12-13 | The command **New task** fills in the project the view is on, so its own hotkey works here; `t` is freed for the open tasks (0.4) |
| 2026-12-12 | Milestones show as a small count; `m` shows them, without the project's name above them |
| 2026-12-12 | **Search projects**, **Search project milestones** and the base stay |
| 2026-12-12 | No WIP limit for now |
| 2026-12-12 | `refining` and `nu` are legacy statuses, not in use |
| 2026-12-12 | `?` shows every key in an overlay, in both managers; the hint line under the list keeps only the selection count |
| 2026-12-13 | Shift+↓/↑ extend the selection from an anchor, as in a file list: going back shrinks the range, visible projects only, with no focus the first project is focused and selected. Shift+→/← and Shift+click do the same by a page and to a row. Shared with the task manager (0.10) |
| 2026-12-13 | `t` shows a project's open tasks in a modal (Shift+`T` in 0.3), as `m` its milestones: as hierarchies, in a card per task note, to open only. Opening the task manager filtered on the project (F24) stays later |
