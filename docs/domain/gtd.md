# Lists

## Definition

Tasks live in **task notes**: the notes directly in the task folder that have `type: taken` in their frontmatter (decided 2026-12-12). Both must hold: a note in a subfolder isn't one, so a subfolder serves as an archive (klaar has `type: taken` but sits in `1-taken/archief`), and a note in the folder without the type isn't one either.

Four task notes have a role, a **list** in GTD terms. The list a task is in says how far you've committed to it:

| List | Meaning | A task goes here when |
|---|---|---|
| inbox | Captured, not yet clarified | It's written down quickly. **New task** adds here unless another list is picked |
| today | Committed to, for today | You plan it for today |
| overview | Committed to, not for today | It's clarified and you mean to do it |
| someday | Not committed to | You might do it, later or never; see [interactions.md](interactions.md) |

Other task notes have no role. They hold tasks too, are searched and shown in the task manager, and come after the four lists, by name.

The list order everywhere (chips, cards, keys a, s, d, f) is today, overview, inbox, someday.

## Places that aren't lists

- **klaar**: the archive of closed tasks, done and cancelled. **Move finished tasks to klaar** appends every closed subtree of a task note there under a heading that links the day's daily note.
- **Later**: the first heading named "Later" in today. Its tasks stay in today but aren't for now; clearing today leaves them alone.
- **Uit vandaag [[date]]**: the heading in overview under which tasks left over from today land.

## Next action

Not a concept of the system (decided 2026-12-12). The lists are enough: an open task in today or overview is one you've committed to.

## Rules

- A task's list is the note it is in.
- A list has no tag. Moving a task to another list is done in the task manager (`v`, with Alt+A/S/D/F for the lists) or with **Move line(s) to …**. See [interactions.md](interactions.md).
- Renaming the task folder or a list's note updates the settings; a list's note leaving the folder gives a warning.

## Invariants

| # | Invariant | Kept by | Checked for hand edits |
|---|---|---|---|
| G1 | A list's note is a task note | Settings (only task notes are offered); the warning when it leaves the folder | Warned |
| G2 | No two lists share a note | Nothing | No |

## Binding

- **Task notes folder** (`taskFolder`).
- Fixed: the type value `taken` (`TASK_NOTE_TYPE` in `src/shared/tasknotes.ts`).
- Per list, a note: `todayNote`, `overviewNote`, `inboxNote`, `somedayNote`.
- Fixed: the note name `klaar`, the heading "Later", the heading "Uit vandaag".

In code, `GTD_NOTES` (`src/tasks/gtdlist.ts`) mixes the layers: `id` and `name` are domain, `key` binding, `icon` and `letter` presentation.

## Open questions

- Is `klaar` a list of its own (a fifth role, set in settings like the others), or fixed as it is?
