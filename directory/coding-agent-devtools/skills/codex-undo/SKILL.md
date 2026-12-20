---
name: codex-undo
description: "Undo the file changes from the last agent turn, shell-command changes included, from local snapshots and after the user confirms. Use when the user asks to undo, roll back or restore what Codex or Claude Code just changed, or to list or compare snapshots."
---

# Undo

This skill drives the `codex-undo` command-line tool. The tool is a separate, open-source program that the
user installs themselves; this plugin ships instructions only and runs nothing on its own. Every command
below goes through Claude Code's normal permission prompt.

## Before the first command

Check that the tool is present by asking it for its version (`codex-undo --version`). If the command is not
found, stop and tell the user: the tool is not installed, and its install instructions are at
https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/codex-undo#install . Do not install it for them and do not look for another copy.

## What to do

The user wants to undo file changes. First run `codex-undo status --no-color` and show capture status,
the latest snapshot time and whether rollback is available. Configured hooks alone do not prove capture.

1. Work out the command from the arguments:
   - empty or a number N: `undo N` (default 1)
   - `list`, `diff [id]`, `status`: run that command and summarise; nothing to confirm
   - `restore <id>` or `redo`: that command
2. For `undo`, `restore` or `redo`, first show the plan without changing anything:

   ```bash
   codex-undo <command> --dry-run --no-color
   ```

   Show the user exactly which files would be put back, recreated or removed, and ask them to
   confirm. Mention that the current state is saved first, so `redo` can bring it back.
3. Only after the user says yes in this conversation, run the same command with `--yes`:

   ```bash
   codex-undo <command> --yes --no-color
   ```

   Then report what changed and the safety snapshot id from the output. Offer **Redo** and **Done**
   immediately with AskUserQuestion (or those words in chat). Redo is another write: show its dry-run
   preview, name the paths, and apply only after the user confirms. Done changes nothing.

Do not run with `--yes` without the user's confirmation, and do not undo anything they did not ask for.
If the output says there are no snapshots yet, tell them the tool's own hooks (set up from its install page) take snapshots from the
next turn on, and that `codex-undo snapshot` takes one now.

## More

Source, privacy notes, known limits and uninstall steps: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/codex-undo
