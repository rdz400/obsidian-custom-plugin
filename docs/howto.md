# How to

Step by step, the common changes to the plugin. `AGENTS.md` has the rules these follow.

## Add a command to a feature

In the feature's `index.ts`, inside its register function, with the logic in a file of its own:

```ts
plugin.addCommand({
    id: 'do-the-thing',
    name: 'Do the thing',
    icon: 'sparkles',
    callback: () => doTheThing(plugin.app, plugin.settings.someSetting),
});
```

Then add the command to the "How to use it" part of the overview at the top of the file, and run `npm run commands` to update `docs/commands.md`.

## Add a feature

`src/reading/index.ts`:

```ts
/**
 * Reading
 * =======
 *
 * What the feature is for, in a few sentences.
 *
 * How to use it
 * -------------
 * - "Do the thing" does …
 *
 * Where the code is
 * -----------------
 * - dothething.ts   the command
 */

import type RonaldPlugin from '../main';
import { doTheThing } from './dothething';

/** Register the reading features. */
export function registerReading(plugin: RonaldPlugin): void {
    plugin.addCommand({ /* … */ });
}
```

Call `registerReading(this)` in `onload` in `main.ts`, add the folder to the dependency rules under **File & folder conventions** in `AGENTS.md`, and add `reading` to `FEATURES` in `eslint.config.mts`.

## Add a setting

In the feature's `settings.ts` (create it if the feature has none yet):

```ts
export interface ReadingSettings {
    /** What the setting does. */
    readingFolder: string;
}

export const DEFAULT_READING_SETTINGS: ReadingSettings = {
    readingFolder: '',
};

export function readingSettingSections({ plugin, save }: SettingSectionContext): SettingDefinitionItem[] {
    return [/* … */];
}
```

For a feature's first setting, also add `ReadingSettings` to `RonaldSettings`, `DEFAULT_READING_SETTINGS` to `DEFAULT_SETTINGS` (both in `settings/index.ts`) and `readingSettingSections` to `settings/tab.ts`.

## Register listeners safely

```ts
plugin.registerEvent(
	plugin.app.workspace.on('file-open', (f) => {
		/* ... */
	}),
);
plugin.registerDomEvent(activeWindow, 'resize', () => {
	/* ... */
});
plugin.registerInterval(
	window.setInterval(() => {
		/* ... */
	}, 1000),
);
```
