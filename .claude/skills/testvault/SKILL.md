---
name: testvault
description: Deploy a change of this plugin to the TestVault and check it there with the Obsidian CLI, before it goes to the main vault. Use after changing the plugin's code or styles, when asked to test, try out or verify a change in Obsidian, and after moving code to confirm the commands stayed the same.
---

# Checking a change in the TestVault

Every change is checked in the TestVault (vault name `TestVault`, path in `$VAULT_TEST`) before it is deployed to the main vault. `$VAULT_OBSIDIAN` points at the main vault, so never deploy without overriding it until the change works in the TestVault.

## Deploy

Run `npm test` first, then:

```bash
VAULT_OBSIDIAN="$VAULT_TEST" ./to-vault.sh           # build, copy, reload the plugin
VAULT_OBSIDIAN="$VAULT_TEST" ./to-vault.sh restart   # also restart Obsidian, after a change to manifest.json
```

If `$VAULT_TEST` isn't set, ask for the TestVault's path rather than guessing it.

## What's in the TestVault

The main vault's folders, with notes made to exercise each feature: task notes and GTD notes in `1-taken`, projects with every status, notes to rename in `0-inbox`, and more. `0-werkruimte/testvault-handleiding.md` in it says what to try where; add a section there for a new feature. `make-testvault.sh` (local, not in git) creates the notes again and skips notes that exist, so delete a note first to reset it.

Changing test data in the TestVault is fine. Never read or change the main vault.

## Check with the Obsidian CLI

Always put `vault=TestVault` first. Never run `obsidian help`: it freezes.

- Run a command: `obsidian vault=TestVault eval code="app.commands.executeCommandById('plugin-van-ronald:search-tasks')"`
- Read the result from the DOM (with `eval`) or from the note on disk.
- Look for errors: `obsidian vault=TestVault dev:errors`

The `obsidian-cli` skill, if available, has the other CLI commands (screenshots, DOM inspection).

Two quirks of the TestVault:

- It doesn't focus new tabs. Open a note with `app.workspace.getLeaf(false).openFile(…)` before running a command on the active note.
- The `editor:undo` command does nothing while the editor has no focus. Undo a move with `app.workspace.activeEditor.editor.undo()`.
- Close a modal with an Escape `keydown` on its input; clicking `.modal-close-button` from `eval` can leave it open. A modal left open survives a plugin reload with the old code, and `document.querySelector('.modal-container')` then finds that one first: check that `document.querySelectorAll('.modal-container').length` is 0 before a test, and `location.reload()` when it isn't.

## After moving code

When a change moves code without meaning to change behaviour, compare the plugin's commands before and after:

```bash
obsidian vault=TestVault eval code="Object.keys(app.commands.commands).filter(id => id.startsWith('plugin-van-ronald:')).sort().join('\n')"
```

## Then the main vault

Only once the change works in the TestVault does it go to the main vault, with plain `./to-vault.sh` (or `./to-vault.sh restart`). Say which checks you did in the TestVault.
