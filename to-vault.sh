#!/usr/bin/env bash

# Stop at the first failure, so a build that fails deploys nothing.
set -e

plugin_dir="$VAULT_OBSIDIAN/.obsidian/plugins"
sample_plugin="$plugin_dir/plugin-van-ronald"

echo $sample_plugin

npm run build

cp main.js "$sample_plugin"/
cp styles.css "$sample_plugin"/
cp manifest.json "$sample_plugin"/

# Reload in the vault deployed to, not in whichever vault was focused last.
# The CLI has no plugin:reload any more, so switch the plugin off and on.
obsidian vault="$(basename "$VAULT_OBSIDIAN")" eval code="(async () => { await app.plugins.disablePlugin('plugin-van-ronald'); await app.plugins.enablePlugin('plugin-van-ronald'); return 'reloaded'; })()"

if [[ "${1:-}" == "restart" ]]; then obsidian restart; fi
