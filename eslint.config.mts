import tseslint from 'typescript-eslint';
import obsidianmd from 'eslint-plugin-obsidianmd';
import globals from 'globals';
import { globalIgnores } from 'eslint/config';

/**
 * The feature folders in src/, and which other features each may import
 * (none, for now). These are the dependency rules in AGENTS.md; a new feature
 * folder is added here too.
 */
const FEATURES: Record<string, string[]> = {
	tasks: [],
	projects: [],
	links: [],
	navigation: [],
	editing: [],
	timerecord: [],
	naming: [],
	canvas: [],
};

const RULES_MESSAGE = 'See AGENTS.md → Dependency rules.';

/** An import of one of `folders` in src/, from anywhere below src/. */
const importOf = (folders: string[]) => `^(\\.\\./)+(${folders.join('|')})(/|$)`;

/** `no-restricted-imports` with the given patterns, for the files in `glob`. */
function restrict(glob: string, patterns: { regex: string; message: string }[]) {
	return {
		files: [glob],
		rules: { 'no-restricted-imports': ['error', { patterns }] },
	};
}

const dependencyRules = [
	// Shared code knows nothing of the features, the settings or the plugin.
	restrict('src/shared/**/*.ts', [
		{
			regex: importOf([...Object.keys(FEATURES), 'settings', 'main']),
			message: `shared/ must not import from a feature, settings/ or main.ts. ${RULES_MESSAGE}`,
		},
	]),
	// A feature imports shared/ and the features it is allowed; from settings/
	// only the section helpers, since its own settings live in the feature.
	// One rule per folder depth, with exactly as many "../" as lead back to
	// src/: from tasks/newtask/, "../settings" is the feature's own settings.ts.
	...Object.entries(FEATURES).flatMap(([feature, allowed]) => {
		const others = Object.keys(FEATURES).filter(
			(other) => other !== feature && !allowed.includes(other),
		);
		return [1, 2, 3, 4].map((depth) =>
			restrict(`src/${feature}/${'*/'.repeat(depth - 1)}*.ts`, [
				{
					regex: importOf(others),
					message: `${feature}/ must not import from ${others.join(', ')}. ${RULES_MESSAGE}`,
				},
				{
					regex: `^(\\.\\./){${depth}}settings(/(?!section$).*)?$`,
					message: `Features import only settings/section from settings/. ${RULES_MESSAGE}`,
				},
			]),
		);
	}),
	// The settings combine each feature's settings.ts and need nothing else.
	restrict('src/settings/**/*.ts', [
		{
			regex: `^\\.\\./(${Object.keys(FEATURES).join('|')})/(?!settings$)`,
			message: `settings/ imports only the features' settings.ts. ${RULES_MESSAGE}`,
		},
	]),
];

export default tseslint.config(
	globalIgnores([
		'node_modules',
		'dist',
		'esbuild.config.mjs',
		'test-resolve.mjs',
		'version-bump.mjs',
		'versions.json',
		'main.js',
		'package.json',
		'package-lock.json',
		'tsconfig.json',
	]),
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ['eslint.config.mts', 'manifest.json'],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: ['.json'],
			},
		},
	},
	...obsidianmd.configs.recommended,
	...dependencyRules,
	// Tests and the scripts in scripts/ run in Node, never in Obsidian: they
	// import Node's own modules, and node:test's `test()` returns a promise the
	// runner tracks.
	{
		files: ['src/**/*.test.ts', 'scripts/**/*.ts'],
		rules: {
			'import/no-nodejs-modules': 'off',
			'@typescript-eslint/no-floating-promises': 'off',
		},
	},
);
