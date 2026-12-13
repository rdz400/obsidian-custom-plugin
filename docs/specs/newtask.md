# New task

A modal to capture a task quickly and add it to one of the GTD notes, at its end or under one of its headings, with tags, a project link and an estimate. Agreed on 2026-11-14, the heading on 2026-12-13; the code is in `src/tasks/newtask/`.

## Opening it

- The command **New task** (`plugin-van-ronald:new-task`) and a ribbon icon (`list-plus`).
- `obsidian://ronald-new-task`, which always opens the modal filled in from its parameters, so the task is checked before it is added. Every parameter is optional:

  | Parameter | Value |
  | --- | --- |
  | `text` | The task's text. |
  | `note` | `today`, `overview`, `inbox` or `someday`; anything else falls back to the inbox. |
  | `heading` | A heading of that note, by its name, as typed in the heading field (2026-12-13). |
  | `tags` | Comma-separated tags. One in **Task filter tags** switches its chip on; any other goes in the **Other tags** field. |
  | `project` | An open project by its note's name. Part of the name will do when only one project has it (`tuin-opknappen` finds `260901-tuin-opknappen`). |
  | `estimate` | Minutes, such as `20`. |

Run from the task manager (the command, the ribbon icon, or `n` in its list), the modal starts at the place of the task its commands act on, when that is one task: the one selected, or with nothing selected the focused one. See **Starting at a task's place** below. Run from the project manager, it fills in the project there instead.

## The modal

From top to bottom:

1. The task's text, with an **add another** button (`list-plus`) and **Add** on the same row. On a phone the keyboard covers the lower half and the OS only keeps the focused field in view, so the buttons share the text's row.
2. The GTD notes that are set in settings, as chips; exactly one is on. The inbox is picked when the modal opens without a note. After the chips, on the same row, the **Heading** field (2026-12-13): empty, the task goes to the end of the note; see **The heading** below.
3. The levels `#p0`, `#p1` and `#p2` (see `docs/domain/task.md`), as chips; at most one is on. Picking the one that is on takes it off.
4. The chips of **Task filter tags**, the same ones the task search uses.
5. Fields for other tags (separated by spaces or commas, with or without `#`), a project (suggestions from the open projects), and an estimate in minutes.
6. On desktop only, a line naming the shortcuts.

## Keys

| Key | Does |
| --- | --- |
| Enter | Adds the task, shows a notice, closes the modal. |
| Mod+Enter, or the add another button | Adds the task, shows a notice, clears the text and estimate for the next one. The note, tags and project stay. |
| Alt+A / S / D / F | Picks today / overview / inbox / someday, the letters of **Switch to GTD note**. Alt because plain letters would be typed into the field. |
| Alt+Q / W / E | Picks `#p0` / `#p1` / `#p2`, or takes it off again: the row above the note letters, as `q`, `w`, `e` in the task manager. |
| Mod+1…9 | Toggles a tag chip, as in the task search. |
| Alt+H | Goes to the heading field, its text selected, with the suggestions open, as Alt+P does for the project (2026-12-13). |
| Alt+P | Goes to the project field, its text selected, with the suggestions open: every open project while it is empty, else those matching. Enter picks one, and the cursor goes back to the text, where Enter adds the task (2026-12-13). |

On a phone the chips are tapped, and are a little bigger there. Tapping a chip or button keeps the keyboard up.

Enter in the project field adds the task, as in the other fields (2026-12-13; before, Enter there only picked a suggestion). The heading field works the same way. While the suggestions are open, Enter picks the highlighted project and adds the task in one go; Mod+Enter closes them and adds the task with the project as typed, which may be part of its name. Picking a project with a tap or click sends the cursor back to the text.

## The heading

Optional, and agreed on 2026-12-13. The note chips stay the quick way to pick a note; the heading field after them picks a place in that note.

- **Suggestions.** With the field empty: the chosen note's headings, in note order, indented by level, as in the task manager's move list. With text: the chosen note's headings that hold every word typed, then those of the other notes in the modal, named with their note in front ("overview › Werk"). Overview collects a heading a day ("Uit vandaag …"), so typing to narrow matters more than a fixed list.
- **Picking** a suggestion writes the heading's name in the field. Picking one in another note picks that note's chip as well: the two never disagree.
- **Changing the note** (a chip, Alt+A/S/D/F) empties the field, because a heading belongs to one note. The task then goes to the end of the new note until a heading there is picked.
- **Add another** keeps the heading, as it keeps the note.
- **Typed rather than picked**, the field names a heading of the chosen note: the one with that name, case and spaces around it ignored, or else the one whose name holds it. None, or several, gives a notice and leaves the modal open. A picked heading is known by its place too, so a name that occurs twice in a note (two "Later"s) still finds the one picked.

## Starting at a task's place

When the task manager is the active view and its commands would act on exactly one task (the one selected, or with nothing selected the focused one), **New task** starts where that task is: its note's chip is on, and the heading field holds the nearest heading above it; without one, the field stays empty. Opened with `n` in the list, the command or the ribbon icon alike.

- A task note that isn't a GTD note (another note in the task folder) gets a chip of its own after the GTD notes, on, without an Alt letter. It shows only then.
- Several tasks selected, or none focused nor selected: the modal opens as usual, on the inbox.
- On the desktop a click on the ribbon icon dismisses the focus first (task manager spec §2.4), so there only a selected task counts; the command, its hotkey and `n` keep the focus.
- Only the place is taken from the task, not its tags or project.

## What it writes

The task goes on a line of its own at the end of the chosen GTD note, or at the end of the chosen heading's section:

```
- [ ] Bel Jan [[260901-tuin-opknappen]] \20 #p0 #werk
```

- The text, then the project link, the estimate, and the tags: the estimate only counts as one when nothing but tags follows it.
- Under a heading the task goes where the task manager's move (`v`) puts tasks: below the last line with text in the heading's section, which ends at the next heading of any level, so above a subheading; after a blank line below the heading when the section is empty (`insertTasks` in `manager/moves.ts`). The note is read as it is now, its editor's text when it is open, and written through that editor, guarded as the task manager writes; a heading that is no longer there gives a notice and leaves the modal open. The notice names the place: "Task added to overview › Werk".
- The link is made by `generateMarkdownLink`, so it follows the vault's link settings.
- A tag the text already carries isn't added again, and an estimate typed in the text wins over the field.
- The level comes first, then the chip tags in chip order, then the other tags as typed. A level typed in the tags field gives way to the one picked, so a task gets one.

A task without text isn't added. An estimate that isn't a positive whole number, or a project that matches no open project or more than one, gives a notice and leaves the modal open.

## Where the code is

- `src/tasks/newtask/`: `modal.ts` (the modal), `taskline.ts` (the line and reading the fields, tested), `findproject.ts` (the project a typed name stands for, tested), `places.ts` (the notes the modal adds to, the heading a typed name stands for and the heading suggestions, tested), `headingfield.ts` (the heading field), `fieldsuggest.ts` (what the project and heading suggestions share), `projectsuggest.ts`, `headingsuggest.ts`, `addtask.ts`, `urihandler.ts`, and `index.ts`, which registers the command, ribbon icon and URI.
- The task manager tells the place of its one target with `taskManagerPlace` (`manager/index.ts`), and `n` opens the modal from its list.
- The a/s/d/f letters are `letter` in `GTD_NOTES` (`tasks/gtdnotes.ts`), shared with the GTD switcher.

## Projects and the dependency rules

Which projects are active rests on the project statuses, a setting of `projects/`, and `tasks/` may not import from another feature. So `main.ts` passes `activeProjectsOf(plugin)` from `projects/` to `registerTaskFeatures`, the way it passes the tab history. (Since task manager 0.6 that is `projectSourceOf(plugin)`, whose `active`, since 2026-12-12 `open`, the modal uses.) Without it the modal has no project field, so `tasks/` stays separable.

## Templates

Templates, the notes in the folder of the core Templates plugin (`9-sjablonen`), are never offered as a suggestion: not as a project in this modal, nor in the project link pickers, the note picker of **Move lines to note**, the backlink search, the time records, the project search or recent notes. `templateMatcher` in `shared/vault.ts` tells them. The tab switcher and the outgoing link search still show them, because they list what is open or linked.
