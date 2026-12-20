---
description: Open the available comparison or offer a first baseline.
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *), AskUserQuestion
---
Run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" status --json` in the intended project.
If a baseline exists, run `diff` immediately and show the available comparison; reuse that baseline.
If none exists, offer **Start baseline** and **Cancel**. Start baseline runs `baseline` only after the
user chooses it. Name the store that receives the snapshot. Cancel writes nothing.
The editor panel opens an available comparison when visited. Its empty view offers Start baseline;
if hunk actions are hidden, use its shortcut to the `diffEditor.codeLens` setting.
Reading changes writes no project files. Do not infer who made a change from the diff.
