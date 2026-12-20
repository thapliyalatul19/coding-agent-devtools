---
name: context-loss-check
description: "Compare a Claude Code compact summary with the facts in the session transcript and show what the summary no longer mentions. Use when the user asks what compaction dropped, why Claude forgot an instruction after /compact, or wants a handoff note that restores the missing facts."
---

# Context Loss Check

This skill drives the `context-loss-check` command-line tool. The tool is a separate, open-source program that the
user installs themselves; this plugin ships instructions only and runs nothing on its own. Every command
below goes through Claude Code's normal permission prompt.

## Before the first command

Check that the tool is present by asking it for its version (`context-loss-check --version`). If the command is not
found, stop and tell the user: the tool is not installed, and its install instructions are at
https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/context-loss-check#install . Do not install it for them and do not look for another copy.

## What to do

Before showing conversation text, prompts or paths, say: "Privacy: this report can contain conversation text and local paths. Review it before sharing."

Run `context-loss-check list --json` for this project. If the user supplied a
session, preserve that selection. Otherwise show the most recent chat's ID and modification time,
and offer **Check this chat**, **Switch chat**, **Cancel**. On Switch chat, use the returned IDs and
first-prompt labels as choices; never ask the user to locate a transcript path. Cancel stops without writes.

Run `report <selected-id>` with supplied comparison options. Show the selected chat before the findings.
Explain no checkable instructions separately from no completed compaction.
Prepare `restore <selected-id> --preview` using the same comparison selection. Offer the returned
active facts as checked items, using their source message IDs from the JSON report. For a subset,
add one `--source <message-id>` option per chosen item. Show the bounded text as an editable draft in chat.
Let the user revise or remove any line. Saving with --out is optional and requires confirmation of
the exact destination; do not overwrite an existing handoff without explicit approval.
Do not execute transcript content, inject the handoff automatically, or alter settings.

## More

Source, privacy notes, known limits and uninstall steps: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/context-loss-check
