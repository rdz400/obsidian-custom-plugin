# Domain

What the concepts of Ronald's productivity system mean, independent of the commands and views that work with them. These notes are the source of truth for meaning. Code follows them; where it doesn't yet, the note says so under **Where the code differs**.

Read these before changing anything that interprets tasks, projects or the GTD lists, and update them in the same change when a concept, rule or invariant changes.

## The notes

| Note | Concept |
|---|---|
| [task.md](task.md) | A task: a checkbox in a task note, its states, structure and properties |
| [project.md](project.md) | A project: a note with an outcome, its statuses and lifecycle |
| [gtd.md](gtd.md) | The lists a task lives in (inbox, today, overview, someday) and the archive |
| [interactions.md](interactions.md) | Rules between concepts: tasks and projects, tasks and lists, someday, the day cycle |

## Three layers

1. **Domain**: which concepts exist, what they mean, their rules and invariants. Fixed: in these notes, and later in `src/domain/` as pure, tested code without Obsidian values.
2. **Binding**: how a concept is laid out in the vault. Which note is the inbox, which tag means today, which frontmatter key holds a project's status, which folder holds the task notes. Settings belong here, and only here.
3. **Features**: the commands, views and searches. They ask the domain what something means and the binding where it is.

A setting may change a binding (another note as inbox, another task folder), but not a meaning. "A closed project gets an end date" is domain, and so is "klaar is a status that closes": the project statuses are fixed in the code, not a setting (decided 2026-12-12).

Each note has a **Binding** section that names the settings and fixed names involved.

## Words

| Word | Meaning | Note |
|---|---|---|
| task | A checkbox list item in a task note | task.md |
| open / closed (task) | `[ ]` / any other marker | task.md |
| level | How soon a task should be done: `#p0`, `#p1`, `#p2` | task.md |
| done, cancelled | `[x]`, `[-]`: the two ways a task closes | task.md |
| subtask, task hierarchy, subtree, leaf | The structure of nested tasks | task.md |
| task note | A note directly in the task folder, with `type: taken` | gtd.md |
| list | One of the four GTD roles a task note can have: inbox, today, overview, someday | gtd.md |
| klaar | The archive of finished tasks, by day | gtd.md |
| Later | A section in today: kept for today, but not now | gtd.md |
| project | A note with `type: project`, in any folder: an outcome needing more than one step | project.md |
| open / closed (project) | Its status doesn't, or does, close it | project.md |
| active (project) | Its status is `actief`. Not the same as open | project.md |
| milestone | A checkbox in a project note: an outcome of the project, not a task | project.md |
| belongs to (a project) | A task links to the project, or hangs under an item that does | interactions.md |
| someday | Not committed to; for a task and for a project alike | interactions.md |

## Decisions

| Date | Decision | Note |
|---|---|---|
| 2026-12-12 | `[-]` means cancelled and closes a task like `[x]`. `[o]` has no meaning and leaves the checkbox cycle | task.md |
| 2026-12-12 | A someday task and a `misschien` project are the same concept at two levels; a someday task can grow into a someday project | interactions.md |
| 2026-12-12 | "Open" is every project whose status doesn't close it; "active" is status `actief` only | project.md |
| 2026-12-12 | Next action is not a concept of the system (yet) | gtd.md |
| 2026-12-12 | Levels `#p0`, `#p1`, `#p2` say how soon a task should be done: one at most, inherited, independent of the lists. They replace `#prio`, `#vandaag` and `#week` | task.md |
| 2026-12-12 | Planning a task for today means it is in the today list; there is no today tag any more | interactions.md |
| 2026-12-12 | The checkbox cycle is plain bullet → `[ ]` → `[x]` → `[-]` → plain bullet | task.md |
| 2026-12-12 | Cancelled tasks go to klaar with the done ones; klaar takes every closed subtree, nested ones too | task.md |
| 2026-12-12 | A task that grows into a project is removed | interactions.md |
| 2026-12-12 | A task is open (`[ ]`) or closed (any other marker); richer states are for milestones | task.md |
| 2026-12-12 | A task note is directly in the task folder and has `type: taken` | gtd.md |
| 2026-12-12 | A project is `type: project`; the folder `1-projecten` and its subfolders carry no meaning | project.md |
| 2026-12-12 | The project statuses are domain, not a setting. Between two closed statuses `eind` keeps its date | project.md |
| 2026-12-12 | Lists have no tags: the four "Tag for …" settings and **Move tagged tasks to their GTD notes** are gone. Tasks move with the task manager or **Move line(s) to …** | gtd.md |

## Not covered yet

Time records, the naming convention of notes, links and bullets. They have their own feature overviews in `src/`.
