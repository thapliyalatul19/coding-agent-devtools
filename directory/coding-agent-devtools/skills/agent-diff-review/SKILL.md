---
name: agent-diff-review
description: "Show what a terminal agent changed since a baseline snapshot so the user can keep or undo each file. Use when the user asks to review the changes an agent made, wants a per-file comparison, or wants to start a baseline before a risky task."
---

# Diff Review

This skill drives the `agent-diff-review` command-line tool. The tool is a separate, open-source program that the
user installs themselves; this plugin ships instructions only and runs nothing on its own. Every command
below goes through Claude Code's normal permission prompt.

## Before the first command

Check that the tool is present by asking it for its version (`agent-diff-review --version`). If the command is not
found, stop and tell the user: the tool is not installed, and its install instructions are at
https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-diff-review#install . Do not install it for them and do not look for another copy.

## What to do

Run `agent-diff-review status --json` in the intended project.
If a baseline exists, run `diff` immediately and show the available comparison; reuse that baseline.
If none exists, offer **Start baseline** and **Cancel**. Start baseline runs `baseline` only after the
user chooses it. Name the store that receives the snapshot. Cancel writes nothing.
The editor panel opens an available comparison when visited. Its empty view offers Start baseline;
if hunk actions are hidden, use its shortcut to the `diffEditor.codeLens` setting.
Reading changes writes no project files. Do not infer who made a change from the diff.

## More

Source, privacy notes, known limits and uninstall steps: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-diff-review
