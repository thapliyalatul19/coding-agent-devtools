---
name: codex-undo
description: Use when the user wants to undo, revert or roll back file changes an AI agent made (including changes made by shell commands), asks what the agent changed in the last turn, wants to restore files to an earlier point, says the agent deleted or broke files, or asks about codex-undo snapshots. Runs the codex-undo CLI, which keeps local snapshots taken before each change.
---

# Undo with codex-undo

`codex-undo` keeps snapshots of this project in `~/.codex-undo/` (not in git). The plugin's hooks take
one before every Bash, Edit, Write, MultiEdit, NotebookEdit and PowerShell call and mark the start of
each turn. Gitignored files, `.git` and `node_modules` are never snapshotted or touched.

## Look first (read-only)

```bash
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" list --no-color       # snapshots, newest first; "turn" marks turn starts
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" diff --no-color       # what changed since the last turn started
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" diff 12 --stat --no-color
```

## Undo (changes files: always confirm first)

1. Show the plan: `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" undo [N] --dry-run --no-color` (or `restore <id>`, or `redo`).
2. Tell the user which files would be put back, recreated or removed, and ask them to confirm.
3. Only after they say yes, run the same command with `--yes --no-color`.
4. Report the safety snapshot id from the output: `codex-undo redo` brings the previous state back.

Rules:

- Never run `undo`, `restore`, `redo` or `prune` with `--yes` unless the user confirmed that exact step.
- Undo is per turn: `undo 2` goes back two turns. For a single command, use `list` and `restore <id>`;
  each snapshot is the state just before the tool call named in its label.
- Files outside the project folder, gitignored files and files over the size limit are not covered;
  say so if the user expects them back.
