# Task manager

The task manager is a tab that lists every open task in your task notes, so you can sort, tag, link to a project, edit, tick off and delete them from one screen, mostly with single keys. It stays open while you work and keeps itself up to date: change a task in a note, or let Sync bring in a change, and the list follows without a refresh.

Your notes are the only place your tasks live. The task manager doesn't keep a copy or a database of its own. Each change it makes is written straight into the task's line in its note.

## Opening it

- Run **Open task manager** from the command palette, or select the clipboard icon in the ribbon.
- It opens in a new tab called **Tasks**. If it's already open, the command brings that tab forward instead of opening a second one.
- You can drag the tab to a sidebar. It works there too, with the chips scrolling sideways to save room.
- Your search, the active chips, the heading filter and the project filter are kept when you close and reopen Obsidian. The selection isn't.

### From a link

`obsidian://ronald-task-manager` opens the task manager from a link in a note or from a shortcut outside Obsidian. Add filters to open it filtered:

```
obsidian://ronald-task-manager?tags=p0&notes=today&heading=Werk
```

- `query`: the text in the search field. Write a space as `%20`.
- `tags`: tag chips to switch on, separated by commas: `tags=thuis,p0`. A level (`p0`, `p1`, `p2`) switches on its chip in the level row.
- `notes`: GTD note chips to switch on: `today`, `overview`, `inbox`, `someday`.
- `heading`: the heading to filter on: `heading=Werk`.
- `project`: the project to filter on, by its note's name: `project=2612-verbouwing`. Use `project=-` for the tasks without a project.

A link with filters replaces the filters you had, so the same link always shows the same list. A link without any filters keeps them, just like the command.

## What you see

```
┌─ Tasks ───────────────────────────────── ⊘ ☼ ⤓ ↶ ┐   clear filters, to overview, to Later, undo
│ Search tasks…                                    │
│ (#buiten 2) (#thuis 3) (#project 5)              │   tag chips
│ (#p0 2) (#p1 6) (#p2 4)                          │   level chips
│ [today 6] [overview 14] [inbox 5] [someday 9]    │   GTD note chips
│ › Werk ✕  ▢ 2612-verbouwing ✕                    │   heading and project filter (only when set)
├──────────────────────────────────────────────────┤
│ ☀ today                                          │   one card per note
│ ──────────────────────────────────────────────── │
│   Bel Jan over de tuin                      p0   │
│   ↳ Nummer opzoeken                         p0   │   subtask; faint tag = inherited
│   Werk                                           │   heading of the note
│  ▌Offerte sturen                       werk p1   │   selected
│  ▌▢ 2612-verbouwing                              │   its project
│   Tandarts bellen                         p1 ⛓   │   ⛓ = block id
│   Thuis                                          │   heading without tasks
│ ──────────────────────────────────────────────── │
├──────────────────────────────────────────────────┤
│ 1 selected                                       │   selection count (desktop)
└──────────────────────────────────────────────────┘
```

- **Cards.** One card per task note that has open tasks, or headings (see **Heading lines**). Each card has the note's name above it, or its GTD role with an icon (today, overview, inbox, someday). The GTD notes come first, then the other task notes by name, the same order as **Search tasks**.
- **Task lines.** A task's text, with links in place, and its tags as pills on the right. A subtask starts with an arrow and is set in by its depth.
- **Own and inherited tags.** A normal pill is a tag on the task's own line. A faint pill is a tag the task inherits from a parent. You can remove only own tags here; to remove an inherited tag, remove it from the parent.
- **Heading lines.** The headings of the note, in bold on a darker tab with a coloured mark on the left, as the `kleur` snippet shows headings in a note, so you can see at a glance which section a task is in.
  - **Without a filter**, every heading shows, also one with no open tasks under it. You see the whole structure of your notes, and a note with headings but no tasks gets a card too. The GTD chips don't count as a filter here: with only `a` on, you see all of today's headings.
  - **With a search, a tag or level chip, or the heading filter**, only headings with tasks in the list show.
  - Press **Shift+H** to hide the headings without tasks, and again to show them. The task manager remembers it.
- **Projects.** A link to a project note (a note with `type: project`) isn't shown in the task's text. The project shows on a small line below the task instead, with a folder icon. A subtask belongs to its parent's project too; it shows that project, faint, only when the task right above it in the list doesn't already show it, for example when a filter hides the parent. Click a project to filter on it (see **Project filter**); Mod+click opens the project.
- **Block ids.** A block id at the end of a line (`^abc123`, which links like `[[inbox#^abc123]]` point to) isn't shown as text. A faint link icon after the tags says the task has one; hover over it to see the id.
- **The focused task** has a ring around it: the one keys like Enter and `o` act on. When the task manager opens, no task has the focus; press an arrow key to focus the first task.
- **Selected tasks** have a coloured bar on the left and a light tint.
- **The selection count** at the bottom (desktop only) shows how many tasks are selected, while any are. Press `?` to see every key.

## Finding tasks

### Search

Type in the search field to narrow the list. A task stays when its text, one of its tags (inherited ones too) or one of its links contains what you typed, ignoring case. A leading `#` is ignored, so `#thuis` and `thuis` find the same tasks.

Press `/` to go to the search field from the list. Press ↓, Enter or Escape to go back to the list; ↓ also focuses the first task.

### Tag chips

The first row of chips holds the tags in **Task filter tags** (in the plugin's settings). Select a chip, or press its number `1`…`9` while the list has the focus, to show only tasks with that tag. With several tag chips on, a task needs all of them. A chip for `thuis` also matches nested tags such as `#thuis/tuin`.

The number on each chip is how many tasks you would see if you pressed it now.

### Level chips

The second row holds the levels: how soon a task should be done.

- `#p0`: very soon, and not optional.
- `#p1`: today or tomorrow.
- `#p2`: the coming period.

Select one, or press `q`, `w` or `e` in the list, to show only tasks with that level. With several on, you see the tasks of each of them: `q` and `w` together show everything for today and tomorrow. A subtask without a level of its own has its parent's; one with its own level goes by that one.

### GTD note chips

The third row holds the GTD notes: today, overview, inbox and someday. Select one, or press `a`, `s`, `d` or `f` in the list, to show only that note's tasks. With several on, you see the tasks of each of them.

### Heading filter

Press `h` to filter on a heading. A list shows every heading name in your task notes once, with how many tasks it would show. Type to narrow it, then press Enter.

- The filter works by name across all notes: "Werk" shows the Werk section of today and the Werk section of overview together. Use the GTD chips to narrow it to one note.
- Subheadings count: "Werk" also shows the tasks under a `### Klanten` inside `## Werk`.
- While a heading filter is on, a chip "› Werk ✕" shows under the other chips. Select it to clear the filter. Pressing `h` and picking **All headings** clears it too.
- **Click a heading line** in the list to filter on that heading. Click it again to clear the filter. The heading you filter on is shown in the accent colour.
- One heading at a time: picking another one replaces the first.

### Project filter (`P`)

Press `P` (Shift+P) to show only the tasks of one project. A list shows **Without project** first, then the open projects your tasks belong to, each with how many tasks it would show. Type to narrow it, then press Enter.

- A task counts for a project when it links to it, or its parent does.
- **Without project** shows the tasks that belong to no project: handy for sorting the inbox.
- Finished projects (klaar, geannuleerd) aren't offered.
- While the filter is on, a chip with a folder icon and the project's name shows next to the heading chip. Select it to clear the filter, or press `P` and pick **All projects**.
- **Click a project** below a task to filter on it, and again to clear the filter. The project you filter on is shown in the accent colour.

Search, chips, heading filter and project filter all work together: a task has to pass every one of them.

### Clear every filter (`0`)

Press `0` in the list, or the ⊘ button at the top right of the tab, to clear the search, every chip, the heading filter and the project filter at once. The button is greyed out while there is nothing to clear. Your selection stays. On the phone the button is the quick way back to the whole list.

## Moving around

| Key | Does |
|---|---|
| ↓ or `j` | Next task |
| ↑ or `k` | Previous task |
| → or PageDown | One screen down |
| ← or PageUp | One screen up |

These keys move the focus, the ring around one task. When no task has the focus, any of them focuses the first task.

The focus skips heading lines and moves from one card to the next. → and ← move the focus a whole screen and scroll the list with it, so the focused task stays at the same place on screen. That's the quick way through a long list.

Clicking a task also focuses it.

The focus goes away, and your selection stays, when you:

- press Escape;
- click anywhere outside the focused task;
- go to another field, button or tab, for example with `/`, or when `o` opens a note. The modals of `v`, `t`, `p`, `h` and `P` keep it, so you can see which task they act on.

## Selecting tasks

Most actions work on **the selected tasks, or on the focused task when nothing is selected**. So for one task you don't need to select anything: focus it and press the key. With nothing selected and no task focused, they do nothing.

Focus and selection are separate: focusing a task doesn't select it, and dismissing the focus doesn't deselect anything.

| Key | Does |
|---|---|
| `x` | Select or deselect the focused task |
| Mod+A | Select every task in the list |
| Escape | Dismiss the focus; press it again to clear the selection |
| Mod+click | Select or deselect a task with the mouse |
| Shift+↓, Shift+↑ | Extend the selection down or up |
| Shift+→, Shift+← | Extend the selection a screen down or up (Shift+PageDown, Shift+PageUp too) |
| Shift+click | Extend the selection to the clicked task |

Shift+↓ and Shift+↑ select a range, as in a file list. With task 3 focused and nothing selected, Shift+↑ selects tasks 3 and 2 and moves the focus to 2; again, and task 1 joins. Go back the other way and the range shrinks again, but a task you had selected before you started stays selected. Only tasks you can see join: tasks a filter hides in between are left alone. With no task focused, Shift+↓ focuses and selects the first task.

The range starts at the task that had the focus. Moving the focus any other way, pressing `x`, or changing a filter ends it; the next Shift+↓ starts a new range from the focus, and keeps what you selected.

The selection survives searching and filtering. If you select a task and then search for something else, it stays selected, and the count at the bottom says so: "3 selected (1 hidden)". Actions still apply to hidden selected tasks, so check the count before you act.

## Working on tasks

### Move (`v`)

Press `v` to move the tasks to another note or heading. A list shows every task note, each followed by its headings.

- Type to narrow it. Every word you type has to appear in the note's name or the heading, so "ov uit" finds "overview › Uit vandaag".
- Press Enter to move. Picking a note puts the tasks at its end. Picking a heading puts them at the end of that section, above any blank lines before the next heading.
- **Alt+A, Alt+S, Alt+D, Alt+F** (Option on a Mac) move straight to the end of today, overview, inbox or someday.

What moves along:

- A task always moves with its subtasks and notes under it, also ones that the filter hides.
- A subtask you move without its parent ends up at the top level.
- If you select a task and also its subtask, they move once, nested as before.

The tasks are written to the new place first and only then removed from the old one, so they are never lost in between. Afterwards the selection is cleared and, if a task had the focus, the focus goes to the next task.

### Tag (`t`)

Press `t` to add or remove tags. A list shows tags with a checkbox each:

- **[✓]** every target task has this tag on its own line
- **[–]** some of them have it
- **[ ]** none of them has it

The list starts with the levels (`p0`, `p1`, `p2`), then your **Task filter tags**, then **Tags to insert at end of line**, then every other tag used in your task notes, most used first.

How to use it:

- **Space** (or a click) toggles the highlighted tag. A mixed tag `[–]` goes to ticked, then empty, then back to mixed. Leaving it at mixed means "leave it as it is".
- **A task has one level.** Ticking a level empties the other levels, and applying it replaces any other level on the tasks.
- **↑/↓** move the highlight. **Type** to narrow the list.
- After a toggle the search text is selected, so you can type the next tag right away: `t`, `p0`, Space, `thu`, Space, Enter adds `#p0` and `#thuis`.
- **Enter** (or **Apply**) writes all changes at once and closes the list. A ticked tag is added to tasks that don't have it yet; an empty one is removed from tasks that have it.
- **Quick tagging:** if you haven't toggled anything yet, Enter toggles the highlighted tag first. So `t`, `p1`, Enter tags in one go.
- **New tag:** type a tag that doesn't exist yet and an "Add #…" row appears at the bottom. Toggle it, or press Enter. A tag can hold letters, digits, `_`, `-` and `/`, but not only digits.
- **Escape** closes without changing anything.

Only the tasks' own lines change; subtasks inherit a parent's tags anyway. A new tag goes at the end of the line, before a block id (`^abc`) if there is one, so links to the task keep working. The selection stays, so you can tag again right away.

### Project (`p`)

Press `p` to link the tasks to a project. A list shows your open projects: the one you picked last first, then the ones with the most open tasks, then the rest by name. A ✓ marks the project all the tasks already have. Type a few letters and press Enter: `p`, `verb`, Enter.

- The link goes after the task's text, before its estimate, tags and block id, where **New task** puts it too: `- [ ] Bel Jan [[2612-verbouwing]] \20 #p0`. The estimate still counts.
- A task has one project. A link to another project on the line is taken out, wherever it stands, so picking a project replaces the old one. Other links stay.
- **No project**, at the bottom of the list, takes the project off. A task that is nothing but its project link (`- [ ] [[2612-verbouwing]]`) keeps it, so it isn't left empty. A project a subtask inherits from its parent can't be taken off here: change the parent.
- Finished projects aren't offered.
- The selection stays, so you can move the same tasks next with `v`. Mod+Z undoes it.

### Edit text (Enter)

Press Enter (or double-click a task) to edit its text in place. The field holds everything after the checkbox, as written in the note: links, tags and estimates included. For `- [ ] Bel [[Jan]] \20 #p0` you edit `Bel [[Jan]] \20 #p0`.

- **Enter** saves. Clicking elsewhere also saves.
- **Escape** cancels.
- The indentation, the `-` and the checkbox stay as they are.
- A block id (`^abc123`) isn't in the field. Saving puts it back at the end of the line, so a tag you type at the end goes before it, and links to the task keep working.
- Empty text isn't saved. To get rid of a task, delete it with `#`.
- If the task changed in its note while you were typing, nothing is written and your text is put on the clipboard, so you don't lose it.

Enter always edits the focused task, not the selection.

### Tick off (Mod+L)

Mod+L ticks the tasks off. They leave the list right away, and the focus, if a task had it, goes to the next task. Ticked by mistake? Mod+Z brings them back.

Open subtasks of a task you tick off stay in the list.

### Delete (`#`)

Press `#` (Shift+3 on most keyboards) to delete the tasks. There is no confirmation: like in Gmail, you undo it with Mod+Z.

### Tasks with a block id

Moving a task to another note, or deleting it, takes its block id along or away, and links to it (`[[inbox#^abc123]]`) still point at the old note. The task manager doesn't change those links, but the notice tells you: "links to 1 block still point to inbox", or after a delete "links to 1 block now lead nowhere". Mod+Z puts the task back and the links work again. Moving a task within its own note (`b`, or `v` to a heading in the same note) keeps its links working.

- A task is deleted with its subtasks and notes under it.
- The notice says what went: "Deleted 2 tasks with 3 subtasks". If hidden selected tasks were deleted too, it says how many: "(1 hidden)".
- Afterwards the focus, if a task had it, goes to the next task.

### Clear today (`c`, `b`)

At the end of the day, or whenever today gets too full, clear it task by task: you decide what leaves and what stays.

- **`c`** moves tasks in today to the end of overview, under a heading for the day: `## Uit vandaag [[20261206]]`, linking today's daily note. Press `c` again later the same day and the tasks join that heading instead of getting a new one.
- **`b`** moves tasks in today to its **Later** section: tasks you keep in today, but not for now. They go to the end of Later's own part, above any subheading under it.

What they act on:

- **With a selection:** the selected tasks in today. Selected tasks in other notes are left alone and stay selected; the notice counts them ("2 not in today, left alone").
- **Without a selection:** every open task in today that you can see, except those in Later. So the filters choose what goes: with no filter, all of today; with the heading filter "Werk", today's Werk section; with the `#thuis` chip, today's `#thuis` tasks. Unlike `v`, `t` and `#`, they never act on just the focused task.

**Later** is the first heading in today called "Later", at any level and in any case (`## Later`, `### later`). "Later vandaag" isn't it. Its section runs to the next heading of the same or a higher level, so its subheadings belong to it. When today has no Later, `b` adds `## Later` at the end of today.

- A task goes with its subtasks, as in a move.
- `c` leaves a task alone when it and all its subtasks are closed (any marker but `[ ]`): that's for **Move finished tasks to klaar**. `b` moves a selected finished task like any other.
- `b` leaves tasks that are already in Later where they are. If they all are, it says "Already in Later".
- Mod+Z puts everything back, a Later heading that `b` added included.

On every platform, the two buttons at the top right of the tab do the same: the sunset (☼) is `c`, the arrow down to a line (⤓) is `b`.

**Move open tasks to overview**, the command you run in today's editor, stays as it was: it moves all of today at once, Later included.

### Open a task's note

| Key | Does |
|---|---|
| `o` | Open the focused task's note at its line, in the tab you used last |
| Mod+Enter | The same, in a new tab |

- A click on a card's title opens that note.
- Mod+click on a heading line opens the note at that heading.

The task manager's own tab stays where it is, so you can switch back to it.

## Undo (Mod+Z)

Mod+Z, or the ↶ button at the top right of the tab, undoes the last change the task manager made: a move, tag, project, edit, tick or delete, or clearing today. Press it again to undo the one before, up to 20 changes back.

Undo is all-or-nothing. If a note it would change was edited since (by you, in another tab, or by Sync), it refuses and says which note changed, rather than undoing half a move. The undo history lasts while the tab is open.

If the note is open in an editor, the change also goes through that editor, so the editor's own undo works on it too.

## On the phone

On a phone the task manager works by touch, and it's laid out compactly:

- **Tap** a task to select or deselect it.
- **Long press** a task to open its note at its line.
- **Tap** a heading line to filter on it; **long press** it to open the note at that heading.
- **Tap** a project below a task to filter on it, without selecting the task.
- While tasks are selected, a bar floats at the bottom with the count and the buttons **Move**, **Tag**, **Project** (the folder icon), **Edit** (only with exactly one task selected), **Done** (✓), **Delete** (trash can) and **Clear** (✕).
- Undo is the ↶ button at the top of the tab. Next to it are the buttons that clear today: ☼ to overview (`c`) and ⤓ to Later (`b`). They work with or without a selection. The ⊘ button clears every filter.
- Headings without tasks show unless you hid them with Shift+H on a keyboard; the phone has no button for it.

## Keys at a glance

Press `?` (Shift+/) while the list has the focus to see all of them in an overlay; `?` again or Escape closes it. These keys work while the list has the focus. In the search field and the edit field, keys type as usual.

| Key | Does |
|---|---|
| ↓ / `j`, ↑ / `k` | Focus the next / previous task (the first, when none has the focus) |
| → / PageDown, ← / PageUp | One screen down / up |
| Shift+↓, Shift+↑ | Extend the selection down / up |
| Shift+→, Shift+← | Extend the selection a screen down / up |
| `x` | Select or deselect the focused task |
| Mod+A | Select every task in the list |
| Escape | Dismiss the focus, or with no task focused, clear the selection |
| `v` | Move |
| `t` | Tag |
| `p` | Set or remove the project |
| `#` | Delete |
| `c` | Move tasks in today to overview |
| `b` | Move tasks in today to its Later section |
| `n` | New task, at the focused task's place |
| Enter | Edit the focused task's text |
| Mod+L | Tick off |
| `o` | Open the task's note |
| Mod+Enter | Open the task's note in a new tab |
| Mod+Z | Undo |
| `/` | Go to the search field |
| `?` | Show every key |
| `h` | Filter on a heading |
| `P` | Filter on a project |
| `0` | Clear the search, every chip, the heading and the project filter |
| Shift+H | Hide or show the headings without tasks |
| `1`…`9` | Toggle a tag chip |
| `q`, `w`, `e` | Toggle the `#p0`, `#p1` or `#p2` chip |
| `a`, `s`, `d`, `f` | Toggle the today, overview, inbox or someday chip |

Mod is Cmd on a Mac and Ctrl elsewhere. The task manager doesn't use Mod+digit or Alt+digit, so Mod+1…9 switches tabs as usual, also while the task manager has the focus.

## Good to know

- **Always up to date.** A change made anywhere (in an editor, by another command, by Sync) shows within a moment. You never need to refresh. Obsidian saves what you type in an editor about two seconds after you stop; when you switch to the task manager sooner, it saves those notes first, so the list is current the moment you look.
- **Safe writes.** Each change first finds the task again in the note as it is now. If the task changed in the meantime, it's left alone and the notice says "not found (changed meanwhile)". Nothing is overwritten.
- **Which notes.** Only notes directly in the **Task notes folder** with `type: taken` in their frontmatter are listed, not notes in its subfolders. Closed tasks (any marker but `[ ]`) aren't listed.
- **Tasks in a quote or callout** can be tagged, edited and ticked off, but not moved or deleted from here: the notice says they were left alone.
- **Settings.** The task manager has no settings of its own. It uses **Task notes folder**, the GTD notes, **Task filter tags**, **Tags to insert at end of line**. Which projects are finished comes from the project statuses (klaar, geannuleerd), which are fixed. After changing the folder or the chip tags, close and reopen the tab.
