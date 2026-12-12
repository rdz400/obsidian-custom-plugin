# Plugin van Ronald

## Project overview

- A personal Obsidian plugin (TypeScript → bundled JavaScript) for one vault, used on desktop and phone. It is not released or published to the community catalog; it is deployed straight into the vault with `to-vault.sh`.
- Entry point: `src/main.ts`, bundled to `main.js` in the project root. Obsidian loads `main.js`, `manifest.json` and `styles.css` from the vault's plugin folder.
- It runs on mobile (`isDesktopOnly: false`): no Node or Electron APIs in `src/`.
- Keep the plugin small. Avoid large dependencies. Prefer browser-compatible packages.

## Environment & tooling

- Node.js: use current LTS. The tests need Node 22.18 or later, which runs TypeScript without a build step.

### Tests

```bash
npm test
```

- Unit tests use Node's own runner (`node:test`), no test framework. A test sits next to the module it tests, named after it: `convention.ts` → `convention.test.ts`.
- Only code that runs without Obsidian can be tested this way: a module may import types from `obsidian` (`import type`), but no values. Keep logic like that in files of its own (`convention.ts`, `estimate.ts`, `reorder.ts`) and test it there.
- Code that reads Obsidian's metadata cache takes a cache built from a note's text by `cacheOf` in `shared/testcache.ts`.
- `test-resolve.mjs` lets Node resolve the extensionless imports in `src/`; the build doesn't use it, and test files are never bundled into `main.js`.
- Add or change tests with a change to that logic, and run `npm test` before deploying.
- `npm test` also runs the tests in `scripts/`, among them one that fails while `docs/commands.md` is out of date.

### Lint

```bash
npm run lint
```

- Run it before committing; nothing runs it automatically. It also enforces the dependency rules below.
- Existing code already has some problems. Don't add new ones: compare the count before and after a change.

### Commands overview

```bash
npm run commands
```

- Writes `docs/commands.md`, a table of every command with its feature, name, ID, icon and ribbon icon, read from the source by `scripts/commandsdoc.ts`. Commit it with the change that adds, renames or removes a command or ribbon icon.
- A command made in a loop is one row with a placeholder (`open-{note.id}`). A ribbon icon is matched to the command with the same name, or else to the one in the same file with the same callback; keep it that way, or it gets a row of its own.

## File & folder conventions

- Source lives in `src/`, organised by feature. Each feature folder has an `index.ts` with one `register…(plugin)` function that adds its commands, ribbon icons, URI handlers and status bar items. `main.ts` only loads the settings, holds state that several features share (the tab history) and calls those functions. `scripts/` holds Node scripts for development, never bundled.
- **Settings per feature**: a feature with settings has a `settings.ts` with its settings interface, defaults and settings tab sections. `settings/index.ts` combines the interfaces into `RonaldSettings` and the defaults into `DEFAULT_SETTINGS`; `settings/tab.ts` lists each feature's sections. All keys are stored side by side in one `data.json`, so a key must be unique across features. Code inside a feature takes its own settings type (`TaskSettings`), not `RonaldSettings`.
- **Dependency rules**:
    - `shared/` never imports from a feature folder.
    - Every feature uses only `shared/`, never another feature. That keeps each feature separable; `tasks/` in particular could become a plugin of its own later.
    - What two features both need (such as telling a task line, finding the task notes, or the tab history) belongs in `shared/`.
    - When one feature needs an answer only another can give, because it rests on that feature's settings, `main.ts` passes it in as a function, as it passes the tab history: `registerTaskFeatures` takes a `ProjectSource` (the active projects, and whether a note is a project) from `projectSourceOf` in `projects/`. The feature works without it, so it stays separable.
    - `settings/` imports each feature's `settings.ts`, and nothing else from the features.
    - Importing the `RonaldPlugin` type from `main.ts`, and `settings/section.ts` from a feature's `settings.ts`, is fine everywhere.
    - `npm run lint` enforces these rules (`no-restricted-imports`, set up from the `FEATURES` list in `eslint.config.mts`). A change to the rules is made there and here together.
- **Where new code goes**:
    - New functionality for an existing feature goes in that feature's folder, registered from its `index.ts`.
    - Something that doesn't fit any feature gets a new feature folder: an `index.ts` with an overview and a `register…(plugin)` function, and one call to it in `main.ts`. Decide its dependency rule, add it to the list above and add the folder to `FEATURES` in `eslint.config.mts`; a folder missing there isn't checked.
    - Code moves to `shared/` only once a second feature needs it, and it stays free of feature knowledge (no commands, no feature settings).
- **Feature overviews**: each feature's `index.ts` starts with an explanation of the feature: what it is for, how to use it (commands, ribbon icons, URIs, settings), the terms its code uses, and which file does what. Read it before working on the feature, and update it in the same change as the feature: a new or renamed command, URI parameter, setting or file.
- **File names**: lower case, no separators (`tasknotes.ts`, `linecommands.ts`). The main file of a feature is `index.ts`; settings are in `settings.ts`; URI handlers in `urihandler.ts`; tests in `<module>.test.ts`.
- **Split large files**: when a file grows past about 250 lines, see whether it holds more than one responsibility, and if so, split it into smaller, focused modules. The size is a guideline, not a rule: a file that reads well as a whole stays whole. Don't split code where it doesn't divide naturally, scatter one concern over several files, or add indirection just to get the count down.

## Docs

- `docs/domain/`: what the concepts mean (task, project, the GTD lists, and the rules between them), with their invariants and decisions. The source of truth for meaning: read it before changing code that interprets tasks, projects or lists, and update it in the same change.
- `brainstorm/`: git-ignored ideas and evaluations that aren't decided yet. Never committed; what gets decided moves to `docs/`.
- `docs/howto.md`: step by step, how to add a command, a feature or a setting, and how to register listeners.
- `docs/searchcards.md`: the design of search results as cards (see below).
- `docs/taskmanager.md`: the user guide of the task manager.
- `docs/specs/`: the specs some features were built from (clear today, new task, priority, task manager, time record search), with their decisions and the reasons for them. Look there when a change touches the design of one of those features.
- `docs/commands.md`: generated, see **Commands overview**.

## Testing & deployment

- `to-vault.sh` builds the plugin, copies `main.js`, `manifest.json` and `styles.css` into `<Vault>/.obsidian/plugins/plugin-van-ronald/`, with the vault taken from `$VAULT_OBSIDIAN`, and reloads the plugin in Obsidian. With the `restart` argument it also restarts Obsidian, which a change to `manifest.json` needs.
- `$VAULT_OBSIDIAN` points at the main vault. **Test in the TestVault first**, and deploy to the main vault only once the change works there. How to deploy to the TestVault and check a change there with the Obsidian CLI is in `.claude/skills/testvault/SKILL.md`.

## Commands & settings

- Add commands with `plugin.addCommand(...)` in the feature's `register…` function, never in `main.ts`.
- Read settings when a command runs (`plugin.settings.x` inside the callback), not when it is registered, so a change in settings needs no reload. Where that isn't possible (one command per list entry), say in the setting's heading that a reload is needed.
- Persist settings with `plugin.saveSettings()`.
- Use the `plugin.register*` helpers for every listener and interval, so the plugin unloads without leaks.
- **Stable identifiers**: these are referenced from outside the code and must not be renamed:
    - Setting keys: they are the keys in `data.json`.
    - URI actions (`ronald-tasks`, `ronald-new-task`, `ronald-task-manager`, `ronald-projects`, `ronald-timerecord`, `ronald-timerecord-search`, `ronald-tijdsregistratie`) and their parameters: links in notes and shortcuts use them.
    - CSS classes (`ronald-…`): `styles.css` and snippets use them.
    - Moving code between folders never requires changing any of these.
- **Command IDs** may change, but not lightly: a hotkey bound to the old ID stops working. Ask Ronald before changing one, and say in the commit which IDs changed.
- **Removing a setting**: drop it from the feature's interface and defaults. Its key stays in the user's `data.json` (settings are loaded with `Object.assign`), so say in the commit that the old key can be removed.

## Manifest rules (`manifest.json`)

- Never change `id` (`plugin-van-ronald`): it names the plugin folder in the vault, where `data.json` lives, and it prefixes every command ID, so hotkeys depend on it.
- Keep `minAppVersion` accurate when using newer APIs.

## Versions & tags

- There are no releases: the vault always runs what `to-vault.sh` last deployed. `version` in `manifest.json` stays as it is unless asked to change it.
- Milestones in the history get an annotated git tag with a descriptive name and a message saying what it marks, such as `reorganisation-2026-10`. List them with `git tag -n`.

## UX & copy guidelines (for UI text, commands, settings)

- Prefer sentence case for headings, buttons, and titles.
- Use clear, action-oriented imperatives in step-by-step copy.
- Use **bold** to indicate literal UI labels. Prefer "select" for interactions.
- Use arrow notation for navigation: **Settings → Community plugins**.
- Keep in-app strings short, consistent, and free of jargon.
- Obsidian's style guide: https://help.obsidian.md/style-guide

## Search results as cards

A search modal shows its results in cards, not as rows that each float on their own: one card per group with a sticky title line ("Search projects", "Search tasks", "Search bullets linking to this note", "Search project milestones"), or one card without a title for ungrouped results ("Search links in this note", "Search notes linking to this note"). `docs/searchcards.md` describes the design: how the rows draw the card, the lines, the group titles and how cells line up. Follow it for a new search modal, and add the modal's selectors to the shared rules in `styles.css` (the block that starts with "Bullets linking to this note") instead of copying them.
