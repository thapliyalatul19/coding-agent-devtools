---
description: Undo the file changes from the last agent turn (shell commands included), after you confirm
argument-hint: "[N turns | list | diff [id] | restore <id> | redo]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *), AskUserQuestion
---

The user wants to undo file changes. Arguments: `$ARGUMENTS`

First run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" status --no-color` and show capture status,
the latest snapshot time and whether rollback is available. Configured hooks alone do not prove capture.

1. Work out the command from the arguments:
   - empty or a number N: `undo N` (default 1)
   - `list`, `diff [id]`, `status`: run that command and summarise; nothing to confirm
   - `restore <id>` or `redo`: that command
2. For `undo`, `restore` or `redo`, first show the plan without changing anything:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" <command> --dry-run --no-color
   ```

   Show the user exactly which files would be put back, recreated or removed, and ask them to
   confirm. Mention that the current state is saved first, so `redo` can bring it back.
3. Only after the user says yes in this conversation, run the same command with `--yes`:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" <command> --yes --no-color
   ```

   Then report what changed and the safety snapshot id from the output. Offer **Redo** and **Done**
   immediately with AskUserQuestion (or those words in chat). Redo is another write: show its dry-run
   preview, name the paths, and apply only after the user confirms. Done changes nothing.

Do not run with `--yes` without the user's confirmation, and do not undo anything they did not ask for.
If the output says there are no snapshots yet, tell them the plugin's hooks take snapshots from the
next turn on, and that `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" snapshot` takes one now.
