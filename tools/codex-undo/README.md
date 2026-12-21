<!-- launch-top -->
[![Codex Undo: Undo what the agent just did.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/banner.png)](#install)

# Codex Undo: Undo what the agent just did.

Preview which project files would change before restoring a local snapshot.

## How do I preview and undo Codex file changes?

When Codex changes several files before your next commit, sorting out which edits to reverse can take longer than the original fix.

**Install:** [Claude Code](#claude-code) · [npm](#npm) · [Use it with Codex](#use-it-with-codex)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/codex-undo/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/codex-undo)

**On this page:** [Demo](#demo) · [Features](#what-can-i-run) · [Getting started](#use-it-with-codex) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](#install) [![npm](https://img.shields.io/npm/v/codex-undo?label=npm)](https://www.npmjs.com/package/codex-undo) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

> Undo can overwrite your own later edits. Review the file list and copy anything you want to keep before confirming.

## What you can use it for

*The agent deleted a file you still need.*

- **A recovery point outside Git**
- **A preview before you write**
- **A way back after Undo**

**How this differs:** Snapshots live outside Git and can include eligible untracked files without staging or stashing your work.

## Install

### npm

Needs Node 22 or newer. [View package on npm](https://www.npmjs.com/package/codex-undo).

```sh
npm install -g codex-undo
```

### Codex

Install from npm, then follow [Use it with Codex](#use-it-with-codex).

### Claude Code

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install codex-undo@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### First useful result

After installing from npm, run `codex-undo snapshot` before a change. Once you have made an edit, run `codex-undo undo --dry-run`.

The preview lists files that would be restored or removed without changing them. Copy any later edits you want to keep before confirming Undo. Use [Codex hook setup](#use-it-with-codex) to capture supported turns automatically. In Claude Code, run `/codex-undo:undo` to inspect available rollback options.

Details, options and first run: [Install from the pack](#install-from-the-pack).

## Demo

[![Codex Undo — What would undo change?](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/codex-undo.png)](#demo)

### Preview what happens to a later hand edit

After a snapshot, a developer changes `example.txt` by hand and creates `new.txt`.

**Result:** The dry run lists what Undo would remove or restore without touching either file. Undo restores the snapshot, including rolling back the later hand edit. Redo brings the pre-Undo state back.

[![Preview what happens to a later hand edit · Command line · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/codex-undo/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/codex-undo/wide.mp4)

*Command line · Sample data* · [Watch 41.3 s](https://extensions.flowmarshal.ai/launch-media/codex-undo/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/codex-undo/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/codex-undo/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/codex-undo/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![The dry run would remove new.txt and restore example.txt. Neither file changes during the preview.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/codex-undo/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/codex-undo/primary.png)

*The dry run would remove new.txt and restore example.txt. Neither file changes during the preview.*

[![Undo saves the prior state as snapshot 2. The Redo preview lists the changes.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/codex-undo/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/codex-undo/secondary.png)

*Undo saves the prior state as snapshot 2. The Redo preview lists the changes.*

</details>

## How do I restore files after an agent changes or deletes them?

Save local project snapshots, including file changes made through shell commands when the hook is active.

Start with `codex-undo snapshot`, then inspect `codex-undo undo --dry-run`.

Runs locally and sends nothing. Snapshots write a local store; undo/redo/restore change project files after confirmation or an explicit `--yes`.

**How this differs:** the snapshot store is separate from Git and records project files, regardless of which supported command changed them. It restores files, not conversations, databases or remote services.

## What can I run?

```sh
codex-undo snapshot --label "before changes"
codex-undo list
codex-undo diff
codex-undo undo --dry-run
codex-undo undo
codex-undo redo
codex-undo restore 12
codex-undo status
```

`undo N` selects the earlier turn starts recorded by hooks, or snapshots when no turn markers exist. A restore saves the current supported files first, so `redo` can restore that saved state.

Undo returns the whole project to the snapshot, so edits you made by hand after the agent's turn are undone too; `redo` brings them back (tested). Inspect the proposed paths before applying.

`--cwd` selects the project; `--store` selects a separate local store for experiments.

Gitignored files, including an ignored `.env`, are excluded and remain unchanged; undo/redo/restore print that notice to stderr.

Codex Undo 0.1.0 is available on npm. The Codex and Claude Code install routes below use the published package or plugin and do not download packages when hooks run.

## Use it with Codex

Requires Node 22 or newer. Install the published package globally so the hook points at a stable install:

```sh
npm install -g codex-undo@0.1.0
codex-undo install-codex
codex-undo install-codex --write
```

The first `install-codex` command previews the configuration and writes nothing. The `--write` command adds the hooks and backs up `hooks.json` first.

Start Codex, run `/hooks`, and review and trust the new Codex Undo hooks before expecting them to run. See the [Codex hooks documentation](https://learn.chatgpt.com/docs/hooks) for the trust step.

The first useful run is:

```sh
codex-undo status
codex-undo snapshot --label "before changes"
codex-undo undo --dry-run
```

### Uninstall the Codex hooks

To uninstall the Codex hooks, run `codex-undo install-codex --remove`. It removes only Codex Undo hooks, preserves unrelated hooks, and leaves the snapshot store at `~/.codex-undo` (or the path selected by `--store` or `CODEX_UNDO_HOME`).

Delete that directory yourself when you no longer need the snapshots, for example `rm -rf ~/.codex-undo` on macOS/Linux or `Remove-Item -Recurse -Force "$HOME\.codex-undo"` in PowerShell.

The `/codex-undo:undo` slash command belongs to the Claude Code plugin below; Codex uses the `codex-undo` CLI commands shown here.

## Install from the pack

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install codex-undo@coding-agent-devtools
```

## How do I install the hooks?

Requires Node 22 or newer. Build a local plugin checkout with `npm ci --ignore-scripts` and `npm run build` first.

For Claude Code, add the pack marketplace `thapliyalatul19/coding-agent-devtools`, then install `codex-undo@coding-agent-devtools`. Its hooks and commands run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js"` with an explicit `--agent claude-code`; they do not fetch packages at hook time.

For Codex, install the package globally as described above. `codex-undo install-codex` previews the proposed configuration, and `install-codex --write` applies it with a backup and migrates recognized older registry or absolute-path codex-undo hook commands to the current bundled command, including commands mixed with unrelated hooks.

The generated command references the global install's absolute `dist/cli.js`, so rerun the installer if the installation moves.

Review and trust hooks through the client before expecting them to fire. No hook-trust bypass is supplied. `--codex-home` selects a scratch configuration for testing.

The hook listens for tool/turn events and takes snapshots before supported changes. Explicit agent flags are authoritative. Auto detection uses recognized provenance; ambiguous events are labeled `unknown` rather than attributed to an agent without evidence.

## How much disk space does it use?

Content is compressed and deduplicated. Automatic retention runs after manual snapshots, changed hook snapshots and applied restores. Defaults are 300 snapshots and a 1 GiB per-project budget; `--keep` and `--max-store-mb` adjust them. Hooks also accept `CODEX_UNDO_KEEP` and `CODEX_UNDO_MAX_STORE_MB`.

The newest snapshot and latest redo safety point are protected. If those protected bytes exceed the budget, they are retained and the tool reports the unmet budget (exit 3 for manual operations; stderr and error log for hooks).

This is a retention budget, not a strict filesystem quota. Different projects have separate budgets. Explicit `prune` can remove selected history; preview it with `--dry-run` first.

```sh
codex-undo prune --keep 100 --dry-run
codex-undo prune --older-than 30d --dry-run
```

## Which files are excluded?

Gitignore rules, `.codex-undo-ignore`, Git metadata, dependency directories and symlinks are excluded. The default per-file limit is 5 MiB, project content limit 500 MiB, and file-count limit 50,000. Size exclusions are reported. Nothing outside the selected project is restored.

A background process can keep changing files after a hook snapshot; it is captured only by a later snapshot.

An excluded file was never backed up by this tool. Keep separate backups for credentials, databases and other excluded data.

## What is stored?

The local store contains included file contents and metadata. It may contain private source code and any credentials in included files. Labels use heuristic redaction; this is not a secret scanner. No network is used by snapshot or restore operations.

## Development checks

Run `npm test` and `npm run demo`. The demo creates and removes an invented project. CI runs Node 22 and 24 on Windows, Linux and macOS. Windows skips POSIX executable-bit and symlink tests; platform-specific behavior needs its own environment.

## License

Apache-2.0. Copyright 2026 Atul.

## Known limits

Gitignored files, dependency directories and symlinks are excluded, and files beyond the documented limits are not snapshotted. The store may contain private source code or credentials in included files; its retention budget is not a strict filesystem quota.

Claude Code plugin command: `/codex-undo:undo`. Codex users install the package globally as described above and run the `codex-undo` CLI; hooks use the installed absolute path and never invoke `npx`.

The rollback path list warns that your own edits since the snapshot roll back too. Copy anything you want to keep first. After applying, Redo restores the state saved immediately before the rollback.

## Capture and recovery at a glance

`status` shows the latest snapshot time and whether automatic capture was observed. Configured
hooks without a captured turn are separate. `undo` shows this status and a rollback preview before
confirmation. The plugin offers Redo or Done after apply; Redo previews and asks before writing.
CLI users can run `codex-undo redo` directly.

## Workflow guidance

Successful hook observations are recorded even when content is unchanged. Snapshot and capture times use local offsets. Bare undo previews, warns about later human edits, and applied rollback offers Redo. Hand-fed hook evidence is distinct from a live client lifecycle.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Privacy

> The local store holds compressed file contents and snapshot metadata. Review exclusions before capturing sensitive files. Retention limits can remove older snapshots.

## Uninstall

[Uninstall the Codex hooks](#uninstall-the-codex-hooks)

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall codex-undo@coding-agent-devtools
```

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
