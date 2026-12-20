<!-- launch-top -->
[![Agent Diff Review: Keep one edit. Undo the other.](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md#install)

# Agent Diff Review

**Keep one edit. Undo the other.** When an agent edits a file you’re working on, rolling back the whole file erases your own changes.

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md#install) · [npm](https://www.npmjs.com/package/agent-diff-review) · [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=thapliyalatul19.agent-diff-review) · [Cursor (Open VSX)](https://open-vsx.org/extension/thapliyalatul19/agent-diff-review) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/agent-diff-review/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-diff-review) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md#how-do-i-keep-or-undo-terminal-agent-edits-in-vs-code) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md#how-do-i-start) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md#install) [![npm](https://img.shields.io/npm/v/agent-diff-review?label=npm)](https://www.npmjs.com/package/agent-diff-review) [![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/thapliyalatul19.agent-diff-review?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=thapliyalatul19.agent-diff-review) [![Open VSX](https://img.shields.io/open-vsx/v/thapliyalatul19/agent-diff-review?label=Open%20VSX)](https://open-vsx.org/extension/thapliyalatul19/agent-diff-review) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

**How do I keep one edit and undo another in VS Code?**

When an agent edits a file you’re working on, rolling back the whole file can erase your own changes. **Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.**

**How this differs** A saved baseline can include uncommitted work you already had before the agent started, even when it edits files from a terminal.

<img src="icon.png" width="24" height="24" alt=""> **Agent Diff Review** by Atul Thapliyal · 0.1.0 · VS Code 1.106+ · Plugin CLI requires Node.js 22+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 29.8 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/commands/review-changes.md)

## Example

**Keep the quantity change and undo the page number**

Two edits appear in example.txt. Keep leaves the widget count at six. Undo restores the page number to 1 of 1. Cancelling the deletion warning leaves the new summary.txt file in place.

**VS Code setup** Turn on Diff Editor: Code Lens (`diffEditor.codeLens`) for Keep and Undo above each change in the side-by-side view.

[![Keep the quantity change and undo the page number](../../launch-media/agent-diff-review/editor/walkthrough.gif)](../../launch-media/agent-diff-review/editor/wide.mp4)

[VS Code video · 29.8 s](../../launch-media/agent-diff-review/editor/wide.mp4) · [Transcript](../../launch-media/agent-diff-review/editor/transcript.md) · Sample data

**Jump to a moment**

- [0:00](../../launch-media/agent-diff-review/editor/wide.mp4#t=0) — Start a baseline
- [0:08.6](../../launch-media/agent-diff-review/editor/wide.mp4#t=8.6) — The agent edits a file
- [0:09.9](../../launch-media/agent-diff-review/editor/wide.mp4#t=9.9) — Two separate changes to review
- [0:16](../../launch-media/agent-diff-review/editor/wide.mp4#t=16) — Keep the first change
- [0:21.5](../../launch-media/agent-diff-review/editor/wide.mp4#t=21.5) — Undo the second change
- [0:25](../../launch-media/agent-diff-review/editor/wide.mp4#t=25) — Undo File on a new file asks first

[Agent Changes list](../../launch-media/agent-diff-review/editor/primary.png) · [Per-change controls](../../launch-media/agent-diff-review/editor/secondary.png)

## Features

<img src="../ui/file.svg" width="26" height="26" alt=""> &nbsp; **Choose the starting point**

Start from a saved snapshot or capture the included files before work begins.

<img src="../ui/diff.svg" width="26" height="26" alt=""> &nbsp; **Inspect the comparison**

Review added, modified and deleted files and the lines that changed in text files.

<img src="../ui/check.svg" width="26" height="26" alt=""> &nbsp; **Check your own edits too**

The comparison includes manual and shell edits after the baseline. It cannot identify who wrote a line.

## Install

### VS Code extension

Available on the VS Code Marketplace and Open VSX under thapliyalatul19. For VS Code 1.106 or later, you can also download the same .vsix from the GitHub Release and choose Extensions: Install from VSIX.

Open Source Control → Agent Changes. Start a baseline before editing, then open a changed file.

Keep updates the baseline. Undo changes the file. Undoing a newly created file deletes it permanently if you confirm.

### Claude Code plugin

The plugin compares files in chat. Keep and Undo are editor controls.

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-diff-review@coding-agent-devtools
```

**First run in Claude Code**

```text
/agent-diff-review:review-changes
```

Run the command in your project. It reuses an available baseline. If none exists, choose **Start baseline** before the next edit, or **Cancel** to leave the project without a snapshot.

**npm**

```sh
npx agent-diff-review@0.1.0 status
```

### Plugin walkthrough

**A one-line change in notes.txt**

The plugin saves a baseline for two files. Claude changes the rate in notes.txt from 10 percent to 12 percent. The next review reuses baseline 1 and shows one line removed and one added. The diff cannot identify the author.

[![Agent Diff Review · A one-line change in notes.txt](../../launch-media/agent-diff-review/plugin/walkthrough.gif)](../../launch-media/agent-diff-review/plugin/wide.mp4)

[Claude Code plugin video · 32.6 s](../../launch-media/agent-diff-review/plugin/wide.mp4) · [Timestamped transcript](../../launch-media/agent-diff-review/plugin/transcript.md) · Sample data

**Jump to a moment**

- [0:00](../../launch-media/agent-diff-review/plugin/wide.mp4#t=0) — Run the review command
- [0:05.5](../../launch-media/agent-diff-review/plugin/wide.mp4#t=5.5) — No baseline yet
- [0:10.4](../../launch-media/agent-diff-review/plugin/wide.mp4#t=10.4) — Start baseline chosen
- [0:12.75](../../launch-media/agent-diff-review/plugin/wide.mp4#t=12.75) — Change a file
- [0:19.75](../../launch-media/agent-diff-review/plugin/wide.mp4#t=19.75) — Review again
- [0:25.1](../../launch-media/agent-diff-review/plugin/wide.mp4#t=25.1) — What changed since the baseline

<details>
<summary>Claude Code plugin screenshots</summary>

[![The plugin offers Start baseline and Cancel.](../../launch-media/agent-diff-review/plugin/primary.png)](../../launch-media/agent-diff-review/plugin/primary.png)

[![The prompt asks Claude to change the rate in notes.txt from 10 percent to 12 percent.](../../launch-media/agent-diff-review/plugin/secondary.png)](../../launch-media/agent-diff-review/plugin/secondary.png)

</details>

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; Snapshots use the local store shared with Codex Undo. A diff can contain private text. Check it before sharing.

## Uninstall and undo setup

If you installed the VS Code extension, choose Uninstall in Extensions. Restore your previous Diff Editor: Code Lens setting if you changed it.

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall agent-diff-review@coding-agent-devtools
```

Snapshots remain in the store shared with Codex Undo (default `~/.codex-undo`). Use `where` to locate the store. Delete only the verified project folder if neither tool needs its history.

## Questions

<details>
<summary>Can I review an edit that already happened?</summary>

Only if a snapshot predates it. Starting a baseline now covers future edits.

</details>

<details>
<summary>Does opening the comparison rewrite my files?</summary>

Viewing a diff and choosing Keep leave project files untouched. Undo changes the file.

</details>

<details>
<summary>Why is a file missing?</summary>

Check the ignore rules, file size and whether the path is a symbolic link. Capture also depends on supported hooks firing before changes.

</details>

---

**Related tool** · [Codex Undo](../codex-undo/README.md) · How do I preview and undo Codex file changes?

## Help and feedback

[Report an issue](https://github.com/thapliyalatul19/coding-agent-devtools/issues/new) · [Security](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/SECURITY.md) · [Contribute](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/CONTRIBUTING.md) · [Apache-2.0](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) · [All tools](../README.md)

Use made-up data in bug reports. Include your operating system and the tool version.

These independent tools have no affiliation with or endorsement from Anthropic (Claude and Claude Code), OpenAI (Codex) or Anysphere (Cursor).

[Release evidence](../RC2-REPORT.md)

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
