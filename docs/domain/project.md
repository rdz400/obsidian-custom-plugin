# Project

## Definition

A project is an outcome that needs more than one step, with a note of its own: `type: project` in its frontmatter. That property is the one rule; the folder doesn't count. Notes in the templates folder are never projects. In code: `projectNoteMatcher` in `src/projects/projectnote.ts`.

Project notes are kept in `1-projecten` for order. Its subfolders (such as `archief` and `actief`) are history: the plugin reads neither the folder nor its subfolders, and a project's status says whether it is open.

## Representation

```yaml
---
type: project
status: actief
eind: 2026-12-12   # only while the status closes the project
---
```

- **Milestones** are the checkboxes in the project note itself. They stand for the project's outcomes, not for steps to take: the steps are tasks in the task notes that link to the project. Unlike a task, a milestone may carry more states than open and closed; which markers mean what is not defined yet. The plugin reads `[x]` as reached and any other marker as not reached (**Search project milestones**).
- **Tasks** belong to a project by linking to its note, see [interactions.md](interactions.md).
- **Other notes** belong to a project through a `project` frontmatter list of links.

## Statuses

Domain knowledge, fixed in `src/projects/statuses.ts` (decided 2026-12-12; until then a setting). A new status is a change to the code and this note together.

| Status | Open or closed | Meaning |
|---|---|---|
| `actief` | open, **active** | Being worked on now. The active projects are the work in progress (WIP), kept small |
| `backlog` | open | Could be started now, but the WIP of active projects is full |
| `wachten` | open | Waiting on something outside: a date, a person, an external dependency. Nothing to do on it now |
| `misschien` | open | Not sure it will be done: someday, see [interactions.md](interactions.md) |
| `klaar` | closed | Done: the outcome is reached |
| `geannuleerd` | closed | Stopped: the outcome won't be reached |

- **Open** means the status doesn't close the project. **Active** means the status is `actief`. The two are different: a backlog project is open but not active.
- A project without a status, or with one that isn't in the list, is open. `refining` and `nu` are legacy values, not in use.
- The order of the list is the order everywhere: the status picker, the search chips and results, and the project manager.

**Lifecycle**: created from the template in `0-inbox`, or with `n` in the project manager in `1-projecten` (status `backlog`) → moved to `1-projecten` → any open status, back and forth → closed, with `eind` set → reopened if needed, with `eind` removed.

## Rules

- Closing a project sets `eind` to today; moving between two closed statuses keeps its date; any open status removes it (`statusChange` in `statuses.ts`).
- A closed project is never offered when linking: not in **New task**, **Add project to frontmatter**, nor in the task manager's `p` and `P`. Where something already links to it, it still shows.
- A project's open-task count is the number of open tasks in the task notes that belong to it, own link or inherited.

## Invariants

| # | Invariant | Kept by | Checked for hand edits |
|---|---|---|---|
| P1 | A project's status is one from the list | **Set project status in frontmatter**, the project manager | The project manager marks an open project with an unknown status; an unknown status is treated as open |
| P2 | `eind` is set exactly when the status closes the project | **Set project status in frontmatter**, the project manager | The project manager marks an open project with `eind`; setting any open status removes it. Editing `status` by hand or in the projects base can still break it |
| P3 | The project template is never a project | `templateMatcher` | Not applicable |

## Binding

- No setting. The statuses, their order and which ones close a project are domain (above); each status's icon and its letter in the project manager are presentation, next to it in `statuses.ts`.
- Fixed: the keys `type`, `status`, `eind` and `project`; the value `project`; the base `0-werkruimte/bases/projecten.base`; the template's keys, which the project manager writes for a new project (`datum`, `type`, `links`, `gebieden`, `status`, `tags`, `eind`, `herinnering`). The folders `0-inbox` and `1-projecten` only matter to **Move "project" notes to 1-projecten folder** and to where the project manager puts a new project; nothing reads them.

## Open questions

- What happens to a project's open tasks when it closes? See [interactions.md](interactions.md).
