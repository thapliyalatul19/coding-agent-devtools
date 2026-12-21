<!-- launch-top -->
[![Agent Diff Review: Keep one edit. Undo the other.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/banner.png)](#install)

# Agent Diff Review: Keep one edit. Undo the other.

Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.

## How do I keep one edit and undo another in VS Code?

When an agent edits a file you’re working on, rolling back the whole file can erase your own changes.

**Install:** [Claude Code](#claude-code) · [npm](#npm) · [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=thapliyalatul19.agent-diff-review) · [Cursor (Open VSX)](https://open-vsx.org/extension/thapliyalatul19/agent-diff-review)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/agent-diff-review/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-diff-review)

**On this page:** [Demo](#demo) · [Features](#how-do-i-keep-or-undo-terminal-agent-edits-in-vs-code) · [Getting started](#how-do-i-start) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](#install) [![npm](https://img.shields.io/npm/v/agent-diff-review?label=npm)](https://www.npmjs.com/package/agent-diff-review) [![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/thapliyalatul19.agent-diff-review?label=VS%20Code%20Marketplace)](https://marketplace.visualstudio.com/items?itemName=thapliyalatul19.agent-diff-review) [![Open VSX](https://img.shields.io/open-vsx/v/thapliyalatul19/agent-diff-review?label=Open%20VSX)](https://open-vsx.org/extension/thapliyalatul19/agent-diff-review) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

> Keep and Undo are VS Code controls. Enable **Diff Editor: Code Lens** to see them above each change. The Claude Code plugin shows the diff in chat.

## What you can use it for

*Keep the discount calculation. Drop the formatting change.*

- **One view for shell and editor changes**
- **Keep a useful edit**
- **Undo only the lines you reject**

**How this differs:** A saved baseline can include uncommitted work you already had before the agent started, even when it edits files from a terminal.

## Install

### VS Code and Cursor

Install the editor extension for interactive Keep and Undo controls:

- [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=thapliyalatul19.agent-diff-review)
- [Open VSX for Cursor](https://open-vsx.org/extension/thapliyalatul19/agent-diff-review)

The Claude Code plugin below is optional and shows diffs in chat.

### Claude Code

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-diff-review@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### npm

Needs Node 22 or newer. [View package on npm](https://www.npmjs.com/package/agent-diff-review).

```sh
npm install -g agent-diff-review
```

### First useful result

In VS Code, open **Source Control → Agent Changes**. Start a baseline if none exists, make an agent edit, and open the comparison.

You can Keep or Undo individual edits after inspecting the diff. Enable **Diff Editor: Code Lens** to see the controls. 

In Claude Code, `/agent-diff-review:review-changes` shows the diff in chat. From npm, `agent-diff-review status` checks the local review store.

Details, options and first run: [Install from the pack](#install-from-the-pack).

## Demo

[![Agent Diff Review — Keep one edit. Undo the other.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/agent-diff-review.png)](#demo)

### Keep the quantity edit and undo the page number

An agent changes both a quantity and a page number in the same file.

**Result:** Keep accepts the quantity of six. Undo restores just the page number. Cancelling the deletion prompt also leaves the new file in place. You review each change instead of rolling back the entire file.

[![Keep the quantity edit and undo the page number · VS Code extension · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/agent-diff-review/editor/wide.mp4)

*VS Code extension · Sample data* · [Watch 29.8 s](https://extensions.flowmarshal.ai/launch-media/agent-diff-review/editor/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/agent-diff-review/editor/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/agent-diff-review/editor/vertical.mp4)

<details>
<summary>View 3 screenshots at full size</summary>

[![Agent Changes lists two additions and one deletion in example.txt.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/primary.png)

*Agent Changes lists two additions and one deletion in example.txt.*

[![Each edit has its own Keep and Undo controls.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/secondary.png)

*Each edit has its own Keep and Undo controls.*

[![The file now has six units and reads “Page: 1 of 1”.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/secondary-after.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/secondary-after.png)

*The file now has six units and reads “Page: 1 of 1”.*

</details>

**VS Code reference** · [Code Lens setting](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/extra-required-setting.png) · [Undo File warning](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/extra-undo-file-warning.png) · [Undo All warning](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/editor/extra-undo-all-warning.png)

<details>
<summary>Also watch the Claude Code plugin demo · 32.6 s</summary>

### Review the change to notes.txt

The second review reuses the saved baseline and reveals the rate change from 10% to 12%.

**Result:** You can inspect the exact change before deciding what to keep. The diff cannot identify who made it.

[![Review the change to notes.txt · Claude Code plugin · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/plugin/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/agent-diff-review/plugin/wide.mp4)

*Claude Code plugin · Sample data* · [Watch 32.6 s](https://extensions.flowmarshal.ai/launch-media/agent-diff-review/plugin/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/agent-diff-review/plugin/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/plugin/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/agent-diff-review/plugin/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![Start a baseline or cancel without saving.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/plugin/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/plugin/primary.png)

*Start a baseline or cancel without saving.*

[![After saving the baseline, Claude receives the request to change the rate.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/plugin/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-diff-review/plugin/secondary.png)

*After saving the baseline, Claude receives the request to change the rate.*

</details>

</details>

## How do I keep or undo terminal-agent edits in VS Code?

Review included file changes since a saved baseline, then Keep or Undo each file or hunk.

Open **Source Control → Agent Changes**. Use the available comparison, or click Start in the empty view.

Runs locally. Viewing and Keep leave project files unchanged; Undo edits files through VS Code.

**How this differs:** it reads shared Codex Undo snapshots, so a baseline can include changes made by terminal tools and shell commands. Native editor review and rewind features overlap; this view is for a common baseline across terminal agents.

## Install from the pack

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-diff-review@coding-agent-devtools
```

## How do I start?

Install the packaged `.vsix` through **Extensions: Install from VSIX**. Requires VS Code 1.106 or later. The CLI requires Node 22 or later.

1. Open a project folder and **Source Control → Agent Changes**. With no baseline, click Start.
2. Make a small change, then open **Source Control → Agent Changes**.
3. Click a file for the saved baseline and current text. Use Keep or Undo in the tree, editor title, or hunk lenses. Hunk lenses in the side-by-side diff appear only when the VS Code setting `diffEditor.codeLens` is on (it is off by default).

Keep accepts the current content into a review sidecar without changing the original Undo snapshot. Undo applies an editor edit and saves by default.

Created files require confirmation before deletion. Deleting a file created since the baseline asks for confirmation first, and the deletion cannot be recovered with this tool's Undo. Keep All and Undo All also ask first. **Review Changes Since…** selects an older retained baseline.

## How do I capture agent turns?

An existing Codex Undo hook writes the shared snapshots this view reads.

Alternatively, run **Agent Diff Review: Set Up Claude Code and Codex Hooks** to copy a command that previews the bundled hook configuration. The preview writes nothing; `--write` applies it with a backup. Codex hooks also need the client's normal trust step. Hook invocation uses the installed CLI, with no package download.

Capture depends on supported hook events actually firing. A shell edit is visible only when a baseline existed before the edit. Human edits made after that baseline also appear; the tool does not attribute each changed line to an agent.

## Where are my snapshots?

The default is `CODEX_UNDO_HOME` or `~/.codex-undo`, shared with Codex Undo. `agentDiffReview.storePath` and CLI `--store` select another root. `AGENT_DIFF_REVIEW_HOME` remains a compatibility override when `CODEX_UNDO_HOME` is absent.

Old independent `~/.agent-diff-review` baselines are left untouched and are not migrated automatically; that old store is separate from the old `.agent-diff-review-ignore` project rule file.

If `.agent-diff-review-ignore` exists in a project, capture and current-state reads stop with a migration notice. Merge the rules you intend to keep into `.codex-undo-ignore`, inspect the resulting exclusions, and remove `.agent-diff-review-ignore` yourself before continuing. Diff Review never edits or deletes either project ignore file automatically.

Gitignored files, symlinks and files above configured limits are excluded from snapshots. Oversized files appear with a limit notice when detectable. Binary and non-UTF-8 content has whole-file operations only.

There is no merge against concurrent edits: refresh and inspect the current diff before Undo. An agent pruning the shared store may remove an older review baseline.

## Can I use the command line?

From the installed package, run `node dist/cli.js status`, `diff`, `list`, `baseline`, or `where`. `install-hooks` previews setup. `prune --keep N` deletes old shared snapshots while preserving the current review pointer and last redo point.

These commands operate on the same project store as the panel.

## What settings can I change?

`baselineMode` selects unreviewed, latest prompt, session start, latest manual or oldest. `autoRefresh`, `codeLens`, `saveAfterUndo`, `maxFileSizeMB`, and `storePath` control the panel. With auto refresh off, use Refresh. Review comments and terminal sending are outside this version.

## How do I build it?

Build from this repository with the sibling `codex-undo/src` tree present: `npm ci` then `npm test`.

The build bundles that single source implementation into the ESM CLI and CommonJS extension; it writes source hashes into `dist/undo-source-provenance.json`.

Packaged runtime files need no sibling checkout or runtime dependencies. Source releases must include both source folders.

## Known limits

Capture depends on supported hook events firing, and a shell edit is visible only if a baseline existed first.

The tool does not attribute changed lines to an agent; binary and non-UTF-8 files have whole-file operations only, and concurrent edits are not merged.

Installed plugin command: `/agent-diff-review:review-changes`. npm command (after npm release): `npx agent-diff-review@0.1.0`.

Undo and Undo All name files created since the baseline before deleting them. Cancel is offered first. This tool cannot bring a deleted new file back.

## Opening a review

An available comparison auto-opens once per window when you first visit Agent Changes. If you close it, repeat visibility leaves it closed; click a file to open it explicitly. The empty view offers Start baseline.
Returning reuses the snapshot. If hunk actions are hidden, use Open required setting to find
`diffEditor.codeLens`. The shortcut opens settings without changing them for you.

## Workflow guidance

Available comparisons auto-open once per window; explicit Open and Cancel-first deletion warnings remain.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Privacy

> Snapshots use the local store shared with Codex Undo. A diff can contain private text. Check it before sharing.

## Uninstall

If you installed the VS Code extension, choose Uninstall in Extensions. Restore your previous Diff Editor: Code Lens setting if you changed it.

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall agent-diff-review@coding-agent-devtools
```

Snapshots remain in the store shared with Codex Undo (default `~/.codex-undo`). Use `where` to locate the store. Delete only the verified project folder if neither tool needs its history.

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
