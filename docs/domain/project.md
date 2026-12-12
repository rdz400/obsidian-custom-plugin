# Project

## Definition

A project is an outcome that needs more than one step, with a note of its own: `type: project` in its frontmatter. Notes in the templates folder are never projects (`templateMatcher` in `shared/vault.ts`).

## Representation

```yaml
---
type: project
status: actief
eind: 2026-12-12   # only while the status closes the project
---
```

- **Milestones** are the checkboxes in the project note itself. They stand for the project's outcomes, not for steps to take: the steps are tasks in the task notes that link to the project.
- **Tasks** belong to a project by linking to its note, see [interactions.md](interactions.md).
- **Other notes** belong to a project through a `project` frontmatter list of links.

## Statuses

The defaults; the list can be changed in settings.

| Status | Open or closed | Meaning |
|---|---|---|
| `actief` | open, **active** | Being worked on now |
| `backlog` | open | Committed to, not started |
| `misschien` | open | Not committed to: someday, see [interactions.md](interactions.md) |
| `wachten` | open | Waiting on someone or something else |
| `klaar` | closed | Done |
| `geannuleerd` | closed | Cancelled |

- **Open** means the status doesn't close the project. **Active** means the status is `actief`. The two are different: a backlog project is open but not active.
- A project without a status, or with one that isn't in the list, is open.
- The order of the list is the order everywhere: the status picker, the search chips and the search results.

**Lifecycle**: created from the template, in `0-inbox` → moved to `1-projecten` → any open status, back and forth → closed, with `eind` set → reopened if needed, with `eind` cleared.

## Rules

- Closing a project sets `eind` to today; any other status clears it.
- A closed project is never offered when linking: not in **New task**, **Add project to frontmatter**, nor in the task manager's `p` and `P`. Where something already links to it, it still shows.
- A project's open-task count is the number of open tasks in the task notes that belong to it, own link or inherited.

## Invariants

| # | Invariant | Kept by | Checked for hand edits |
|---|---|---|---|
| P1 | A project's status is one from the list | **Set project status in frontmatter** | No; an unknown status is treated as open |
| P2 | `eind` is set exactly when the status closes the project | **Set project status in frontmatter** | No: editing `status` by hand or in the projects base breaks it |
| P3 | The project template is never a project | `templateMatcher` | Not applicable |

## Binding

- **Project statuses** (`projectStatuses`): each row holds four things from different layers:
  - `value`: the frontmatter value (binding);
  - `closed`: whether the status closes the project (domain meaning, the value per status is configuration);
  - `icon` and `hidden`: how the project search shows it (presentation, not domain).
- Fixed: the keys `type`, `status`, `eind` and `project`; the value `project`; the folders `0-inbox` and `1-projecten`; the base `0-werkruimte/bases/projecten.base`.

## Where the code differs

- `activeProjects` (`projects/commands.ts`) and `ProjectSource.active` return the open projects. By the decision above they should be called `openProjects` and `open`.
- `frontmatter?.type === 'project'` is written out in five places (`projects/commands.ts` twice, `projects/taskmodal.ts`, `projects/search.ts`, `projects/index.ts`).

## Open questions

- What happens to a project's open tasks when it closes? See [interactions.md](interactions.md).
