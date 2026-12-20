---
name: permission-rules-debugger
description: "Explain why Claude Code asked for permission or refused a tool call by replaying it against the current allow and deny rules in settings.json. Use when the user asks why they were prompted, why a rule did not match, or wants their permission rules linted."
---

# Permission Rules Debugger

This skill drives the `permission-rules-debugger` command-line tool. The tool is a separate, open-source program that the
user installs themselves; this plugin ships instructions only and runs nothing on its own. Every command
below goes through Claude Code's normal permission prompt.

## Before the first command

Check that the tool is present by asking it for its version (`permission-rules-debugger --version`). If the command is not
found, stop and tell the user: the tool is not installed, and its install instructions are at
https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/permission-rules-debugger#install . Do not install it for them and do not look for another copy.

## What to do

Run the installed command with the options the user asked for:

```bash
permission-rules-debugger <the options the user asked for> --no-color
```

Treat the inspected command as quoted data, never as shell code to execute. Preserve literal substitutions, dollar signs and separators. Explain observed events separately from current-rule replay and unknown history. State the matching rule and source when present; do not invent a historical deciding rule. Report compatibility/coverage warnings. Do not edit permission settings or add grants in this workflow.

For a user who wants to start from a recent prompt, run `recent --json` with the same project/home/date
scope. Offer the returned call labels and IDs as choices, plus Cancel. Do not execute the command text.
On selection run `inspect <id>`; show the deciding rule and its source, then the narrow exact-match
preview against recent calls. Show previously rejected examples first and unknown past decisions in
a separate group. A preview is not a past approval. Never change permissions automatically.

## More

Source, privacy notes, known limits and uninstall steps: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/permission-rules-debugger
