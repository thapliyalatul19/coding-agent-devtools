---
description: Check which Claude Code and Codex hooks are set up here, why some never fire, and (if asked) run them against sample events
argument-hint: "[check | match <event> [tool] | lint | run [sample...] | test [spec]]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *)
---

Arguments: `$ARGUMENTS`

If the arguments start with `run` or `test`, those subcommands execute the user's hook commands.
The user typed them, so run them. Otherwise run only the read-only form; never add `run`, `test` or
`init` yourself.

Run this with the Bash tool and read the output:

```bash
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" $ARGUMENTS --no-color
```

With no arguments this lists every hook and lints them without running any.

Label check, list, match, lint and samples **Read-only**. Label run and test
**Runs real scripts with your user permissions**, even with sample input. Before executing either,
show the exact script paths/commands from a read-only list or run --dry-run preview first.

Then tell the user, in a few lines:

- how many hooks were found, and from which files;
- each ERROR and WARN lint finding, with its fix, starting with hooks that can never fire;
- any `bash-gap` finding: a guard on Edit/Write does not stop the same change made through Bash;
- for `run` or `test`: which samples were blocked, which went through, and any hook that crashed,
  timed out or printed invalid JSON.

Do not edit settings files or hook scripts unless the user asks. If they do, change only the file
the finding names, and re-run the same command to confirm the fix.
