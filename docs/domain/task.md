# Task

## Definition

A task is something to do, written as a checkbox list item in a task note (see [gtd.md](gtd.md)). Only list items count, and only in task notes. A checkbox elsewhere isn't a task in this sense: in a project note it is a milestone ([project.md](project.md)), in any other note it is just a checkbox.

## Representation

```markdown
- [ ] Offerte opvragen [[2612-verbouwing]] \20 #p1 #werk ^abc123
```

In this order, as **New task** writes it:

| Part | Example | Meaning |
|---|---|---|
| Checkbox | `[ ]` | The task's state, see below |
| Text | `Offerte opvragen` | What to do. Other links may stand in it |
| Project link | `[[2612-verbouwing]]` | The project the task belongs to, see [interactions.md](interactions.md) |
| Estimate | `\20` | Minutes it will take. Counts only when nothing but tags and a block id follows it |
| Tags | `#p1 #werk` | Properties, see below |
| Block id | `^abc123` | Names the line, so other notes can link to it |

## States

A task is open or closed, nothing in between (decided 2026-12-12). Richer states are for milestones in project notes ([project.md](project.md)), not for tasks.

| Marker | State | Open or closed |
|---|---|---|
| `[ ]` | open | open |
| `[x]`, `[X]` | done | closed |
| `[-]` | cancelled: decided not to do it | closed |
| anything else | an accident: the cycle never writes it | closed |

So the one rule is: `[ ]` is open, any other marker is closed (`isClosedMarker` in `src/shared/taskline.ts`). The rule holds in task notes only; a checkbox in another note isn't a task.

**Lifecycle**: captured (in inbox) → clarified (in a list, tagged, perhaps linked to a project) → planned (in today) → done or cancelled → archived in klaar. A task note's subfolder is an archive too: notes there are no task notes.

A task can be reopened: `[x]` or `[-]` back to `[ ]`.

**The checkbox cycle** (**Toggle checkbox status advanced**): plain bullet → `[ ]` → `[x]` → `[-]` → plain bullet. An unknown marker starts over at `[ ]`.

**Archiving**: **Move finished tasks to klaar** takes every closed subtree out of a note, done and cancelled alike, wherever it sits: at the top level, under a plain bullet or under an open task. A closed task with open work below it stays until that work is closed too.

## Structure

The terms of `src/tasks/index.ts`:

- A **subtask** is a task indented under another list item.
- A **task hierarchy** is a top-level task with all of its nested subtasks. It always starts at a top-level task.
- A **subtree** is any task with all of its descendants.
- A **leaf task** has no subtasks.
- A **closed subtree** is a closed task with no open checkbox anywhere below it.

Plain bullets may sit between tasks. They are no tasks, but they pass their tags and links on and count for depth.

**Inheritance**: a task carries its own tags and links, and inherits those of every list item it hangs under, plain bullets included. A subtask under `- [ ] Verbouwing voorbereiden [[2612-verbouwing]]` belongs to that project too.

A hierarchy is **finished** when every checkbox in it, the top-level one included, is closed.

## Properties

| Property | Written as | Meaning |
|---|---|---|
| Level | `#p0`, `#p1`, `#p2` | How soon it should be done, see below |
| Context | `#buiten`, `#thuis`, `#computer` | Where or with what it can be done |
| Estimate | `\20` | Minutes, a positive whole number |
| Project | a link to a project note | See [interactions.md](interactions.md) |

Tags only count in task notes. A tag in prose or frontmatter isn't a property of a task.

Within a section, the order of the tasks is their order of importance: on top goes first.

### Level

How soon a task should be done, and how much it matters that it is:

| Level | Meaning |
|---|---|
| `#p0` | Very soon, and not optional |
| `#p1` | Today or tomorrow |
| `#p2` | Wants attention in the coming period, such as a week |
| none | No urgency stated. Not the same as a fourth level |

- **Vague on purpose.** A level is an intent, not a deadline. It says how urgent the task was when it was last looked at; a review keeps it current. A level doesn't expire, and the plugin never changes one on its own.
- **One at most.** A task has no level or one. Setting a level replaces any other.
- **Inherited.** A subtask without a level of its own has its parent's. Its own level wins: the first level among its tags, own ones first, then its ancestors' nearest first.
- **Independent of the lists.** A level is information for filtering, not a place: a `#p0` task can sit in overview. Planning a task for today means moving it to the today list ([gtd.md](gtd.md)).

The levels replace `#prio` (importance), `#vandaag` and `#week` (timing), dropped on 2026-12-12. `#week` was too vague about what it promised (by the end of this week, or within seven days?), and `#vandaag` rolled forward unnoticed when it wasn't taken off. A level is just as relative, but it claims nothing about a date, so a stale one is out of date rather than false.

## Rules

- A task always moves with its subtasks. A subtask moved without its parent becomes a top-level task where it lands.
- Tag edits touch list items only, never prose or frontmatter.
- A tag the line already has isn't added again.
- Setting a level (the toggle commands, the task manager's tag modal, **New task**) replaces any other level on the line.
- The plugin writes at most one project link on a task line. It reads whatever is there.
- Closed tasks don't count: not in a project's open-task count, not in the estimate total, not in the task manager's list.
- A move or delete doesn't rewrite links to a block id on the moved lines; the plugin says how many blocks are linked.

## Invariants

| # | Invariant | Kept by | Checked for hand edits |
|---|---|---|---|
| T1 | Every checkbox in a task note is `[ ]`, `[x]` or `[-]` | The checkbox cycle | No: another marker counts as closed |
| T2 | A task has at most one project link of its own | **New task**, task manager `p` | No |
| T3 | An estimate is a positive whole number of minutes, at the end of the text | **New task** | No |
| T4 | Moving never separates a task from its subtasks | Every move (`reorder.ts`, `listblocks.ts`, `manager/moves.ts`) | Not applicable |
| T5 | A task has at most one level of its own | `setLevel` in `tasks/levels.ts`, used by **Toggle #p0 tag** (and p1, p2), the tag modal and **New task** | No: with two by hand, the first one counts |

## Binding

- **Task notes folder** (`taskFolder`): which notes hold tasks.
- **Task filter tags** (`taskFilterTags`): the tags offered as chips, each with a type (`context`, `other`). The levels have a chip row of their own and don't belong in this list.
- Fixed: the markers, the `\` of the estimate, and the level tags `p0`, `p1`, `p2` (`LEVELS` in `src/tasks/levels.ts`).

## Where the code differs

- **Move finished tasks to klaar** works in any note, so it applies the task rule to checkboxes outside task notes too, such as milestones in a project note.
- `TaskItem.done` (`tasks/taskitems.ts`) means closed; the name stays because the `done` URI parameter of Search tasks matches it.
- A task has three shapes in code (`ListLine`, `TaskItem`, `KeyedTask`), and a milestone a fourth (`TaskHierarchy`). The task shapes all read open and closed through `isClosedMarker`; the milestones read `isDoneMarker`.

