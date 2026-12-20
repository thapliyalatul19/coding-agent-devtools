---
name: agent-hooks-test
description: "Find out why a Claude Code or Codex hook does not fire: list every hook, lint them and, only if asked, run them against sample events. Use when the user says a hook is not running, never triggers, or wants to test a hook before relying on it."
---

# Hook Tester

This skill drives the `agent-hooks-test` command-line tool. The tool is a separate, open-source program that the
user installs themselves; this plugin ships instructions only and runs nothing on its own. Every command
below goes through Claude Code's normal permission prompt.

## Before the first command

Check that the tool is present by asking it for its version (`agent-hooks-test --version`). If the command is not
found, stop and tell the user: the tool is not installed, and its install instructions are at
https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-hooks-test#install . Do not install it for them and do not look for another copy.

## What to do

If the arguments start with `run` or `test`, those subcommands execute the user's hook commands.
The user typed them, so run them. Otherwise run only the read-only form; never add `run`, `test` or
`init` yourself.

Run this with the Bash tool and read the output:

```bash
agent-hooks-test <the options the user asked for> --no-color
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

## More

Source, privacy notes, known limits and uninstall steps: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-hooks-test
