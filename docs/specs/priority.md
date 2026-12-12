# Priority

> **Superseded on 2026-12-12.** `#prio` is dropped; the levels `#p0`, `#p1` and `#p2` (how soon a task should be done) take its place, with chips of their own. See `docs/domain/task.md`. Kept for the reasons it gives on order and one level, which still hold.

Mark the tasks that matter most, and put them first. Priority is one tag, `#prio`, which already exists as a filter chip, an insert tag and the command **Toggle #prio tag**. This spec makes it quicker to use in the task manager. Proposed on 2026-12-06, not agreed yet; the code would go in `src/tasks/manager/`.

## What priority means

- `#prio` marks a task as **important**. It says nothing about **when**: that is what `#vandaag` and `#week` are for.
- One level, no `#prio/1`…`#prio/3`. More levels go stale faster and need rules to keep them exclusive. If one level proves too coarse, see "Later" below.
- Within a note, **order** is priority: what's on top goes first. The view isn't sorted; the note itself is reordered (`u` below), so the order also shows in the editor and on the phone.
- Like every other tag here, it only counts in the task notes.

## Toggle priority (`p`)

- `p` toggles `#prio` on the selected tasks, or on the cursor task when nothing is selected, the same targets as `t`.
- When some of them have it, `p` adds it to the rest; only when all have it does it remove it. Same as Mod+L for ticking off.
- It changes only the tasks' own lines, the way `t` does. Subtasks inherit it as a faint pill.
- The notice says what happened: "Prio on 3 tasks" / "Prio off 1 task". Mod+Z undoes it.

## Move to top (`u`)

- `u` moves the selected tasks, or the cursor task, to the top of their **section** in the note. A section runs from a heading of any level to the next heading. Tasks above the first heading go to the top of the body, after the frontmatter.
- The top is just before the section's first list item. Text between the heading and that item stays above the moved tasks.
- A task moves with its subtasks and the notes under it, as with `v`. A subtask selected without its parent ends up at the top level, as with `v`.
- Several tasks in one section keep their order relative to each other, and each goes to the top of its own section.
- The cursor stays on the moved task, so `u` twice changes nothing. Mod+Z undoes it.
- Tasks in a quote or callout are left alone, as with `v`.

## How it shows

- The `#prio` pill in the task manager gets the primary colour (terracotta), so important tasks stand out without a mark of their own. This includes the faint inherited pill.
- No sorting, no extra icon, no coloured bar: the bar on the left already means "selected".

## On the phone

The bar that floats while tasks are selected gets two icon buttons: **Prio** (`flag`) and **To top** (`arrow-up-to-line`).

## Docs to update

- `docs/taskmanager.md`: both keys under "Working on tasks", the phone bar, "Keys at a glance".
- The overview in `manager/index.ts`, and the hint line if it has room.

## Not in this change

- **Levels.** If needed later: nested tags `#prio/1`…`#prio/3`. The `prio` chip already matches them. `p` would then ask for 1, 2, 3 or 0 and replace the old level.
- **Clearing.** `#prio` stays on when `c` clears today, because importance doesn't end with the day. To clear it in bulk, add `prio` to **Tags to clear from task notes**.
