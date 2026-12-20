---
name: agent-diff-review
description: Inspect saved terminal-agent changes and point to the editor Keep/Undo view.
---
Run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" status --json` in the intended project. For detail use `diff` or `list`. Reading changes writes no project files. Keep/Undo is in the companion editor panel. A missing baseline requires an explicit manual baseline or a functioning capture hook. Do not infer agent attribution from a file diff. Comments and sending to terminals are deferred.
