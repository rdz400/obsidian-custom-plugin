# Interactions

Rules that involve more than one concept. Each concept's own rules are in its note.

## Tasks and projects

**Belonging.** A task belongs to a project when a link on its own line resolves to a project note (own), or a list item it hangs under has such a link (inherited). A display text, a path or a heading in the link still make it one; an embed doesn't.

- The plugin writes at most one project link on a task's line, after the text and before the estimate, tags and block id.
- Only open projects are offered when linking. A link to a closed project stays and still shows.
- A project's open-task count counts every open task in the task notes that belongs to it, own or inherited. A task linking to two projects counts for both.

**Milestones and tasks.** A milestone (a checkbox in the project note) is an outcome; a task (a checkbox in a task note) is a step. A task doesn't link to a milestone.

**Open question: closing a project with open tasks.** When a project closes, its open tasks keep linking to it, and are never offered for it again. Should closing a project:

- leave them alone, as now;
- cancel them (`[-]`);
- move them to someday; or
- only be flagged, by a consistency check?

## Tasks and lists

**The note decides.** A task's list is the note it is in, see [gtd.md](gtd.md). No tag says which list a task belongs in, and no tag moves it: moving is done in the task manager (`v`) or with **Move line(s) to …** (decided 2026-12-12).

**Today is the note.** A task is planned for today when it is in the today list (decided 2026-12-12). `#vandaag` is dropped, so there is no second form. A level ([task.md](task.md)) says how soon a task should be done, wherever it is; daily planning pulls `#p0` and `#p1` tasks into today, the plugin doesn't.

## Someday

A someday task (in the someday list) and a project with status `misschien` are the same concept at two levels: not committed to, out of the active lists until a review brings them back.

A someday task can grow into a someday project, when it needs room to collect information and thoughts: a project note with status `misschien`. There is no command for that yet.

**Open question:** when a task grows into a project, what happens to the task: removed, replaced by a link to the project, or kept as its first step?

## The day

1. **Plan**: tasks go to today (**Move line(s) to today**, Alt+A in **New task**, `v` in the task manager). The level chips help pick them: `q` and `w` in the task manager show what is due very soon or by tomorrow.
2. **Work**: tick tasks off. Tasks you keep for today but not for now go under Later (`b` in the task manager).
3. **Clear today**: **Move open tasks to overview**, or `c` in the task manager, moves every open hierarchy outside Later to the end of overview under `## Uit vandaag [[date]]`, tags and levels as they are. Finished hierarchies stay.
4. **Archive**: **Move finished tasks to klaar** moves the finished hierarchies to klaar under the day's heading.

What counts as open and finished here follows [task.md](task.md): a cancelled task is closed, so a cancelled hierarchy stays in today in step 3. Where it goes in step 4 is an open question of task.md.

**Where the code differs**: the editor command **Move open tasks to overview** doesn't know Later and moves its tasks too; only `c` in the task manager leaves them (`tasks/manager/clearing.ts`). Both still move `[-]` hierarchies.

## Notes and projects

A note that isn't a task or a project (meeting notes, reference) belongs to a project through its `project` frontmatter list. **Add project to frontmatter** adds a link to an open project, never a duplicate.

## Invariants across concepts

| # | Invariant | Kept by | Checked for hand edits |
|---|---|---|---|
| X1 | An open task doesn't belong to a closed project | Nothing (see the open question above) | No |
| X2 | Every link in a `project` frontmatter list goes to a project | **Add project to frontmatter** | No |

A **Check consistency** command could list the violations of these and of the invariants in the other notes, with a fix for each. Nothing checks them yet.
