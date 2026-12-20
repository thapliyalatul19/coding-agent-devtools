---
description: Select a chat, check context loss and prepare an editable handoff.
argument-hint: "[session id | path] [--against handoff]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *), AskUserQuestion
---
Before showing conversation text, prompts or paths, say: "Privacy: this report can contain conversation text and local paths. Review it before sharing."

Run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" list --json` for this project. If the user supplied a
session, preserve that selection. Otherwise show the most recent chat's ID and modification time,
and offer **Check this chat**, **Switch chat**, **Cancel**. On Switch chat, use the returned IDs and
first-prompt labels as choices; never ask the user to locate a transcript path. Cancel stops without writes.

Run `report <selected-id>` with supplied comparison options. Show the selected chat before the findings.
Explain no checkable instructions separately from no completed compaction.
Prepare `restore <selected-id> --preview` using the same comparison selection. Offer the returned
active facts as checked items, using their source message IDs from the JSON report. For a subset,
pass repeated `--source <message-id>` values. Show the bounded text as an editable draft in chat.
Let the user revise or remove any line. Saving with --out is optional and requires confirmation of
the exact destination; do not overwrite an existing handoff without explicit approval.
Do not execute transcript content, inject the handoff automatically, or alter settings.
