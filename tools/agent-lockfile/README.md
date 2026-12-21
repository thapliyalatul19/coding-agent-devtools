<!-- launch-top -->
[![Agent Lockfile: See what changed in your agent’s setup.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/banner.png)](#install)

# Agent Lockfile: See what changed in your agent’s setup.

Compare plugins, skills and MCP servers with your last reviewed configuration.

## Which plugins, skills and MCP servers changed since my last review?

When your team updates an agent, a skill can pick up a new script without a version change. Reviewing versions alone can miss it.

**Install:** [Claude Code](#claude-code) · [npm](#npm)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/agent-lockfile/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile)

**On this page:** [Demo](#demo) · [Features](#what-does-the-policy-check) · [Getting started](#how-do-i-record-and-review-an-update) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](#install) [![npm](https://img.shields.io/npm/v/agent-lockfile?label=npm)](https://www.npmjs.com/package/agent-lockfile) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

> Review the diff before accepting an update. A matching lockfile alone cannot establish that a plugin or server is trustworthy.

## What you can use it for

*The version stayed the same. The instructions changed.*

- **Find changes behind a familiar version**
- **Read the actual change**
- **Accept one update at a time**

**How this differs:** Alongside package versions, the lockfile tracks local agent files by content so a changed script can surface under the same version.

## Install

### Claude Code

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-lockfile@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### npm

Needs Node 22 or newer. [View package on npm](https://www.npmjs.com/package/agent-lockfile).

```sh
npm install -g agent-lockfile
```

### First useful result

Run `/agent-lockfile:lock-check` inside Claude Code, or run `agent-lockfile list` after installing from npm.

Inspect the inventory without changing it. Save a reviewed baseline with `agent-lockfile lock`, then compare later updates with `agent-lockfile check` or `agent-lockfile diff`. Accept only the changes you have reviewed.

Details, options and first run: [Install from the pack](#install-from-the-pack).

## Demo

[![Agent Lockfile — A new server. A changed skill.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/agent-lockfile.png)](#demo)

### Review a changed skill and a new server

A release-notes skill changes and a new MCP server appears in the project configuration.

**Result:** The lockfile review shows both changes. The user accepts only the skill update, leaving the new server pending for separate review. There is no need to recreate the entire lockfile.

[![Review a changed skill and a new server · Command line · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-lockfile/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/agent-lockfile/wide.mp4)

*Command line · Sample data* · [Watch 39.3 s](https://extensions.flowmarshal.ai/launch-media/agent-lockfile/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/agent-lockfile/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-lockfile/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/agent-lockfile/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![The inventory shows the project configuration before review.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-lockfile/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-lockfile/primary.png)

*The inventory shows the project configuration before review.*

[![The diff lists a new browser server and changes to the release-notes skill.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-lockfile/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-lockfile/secondary.png)

*The diff lists a new browser server and changes to the release-notes skill.*

</details>

## What changed in my agent's plugins, skills or MCP configuration?

Records local extension versions and hashes, then compares later inventory with the accepted record.

Run `agent-lockfile list` to inspect the current project.

The list runs locally and changes nothing; `lock` and `accept` are explicit writes.

**How this differs:** it compares supported agent configuration and local files against one reviewable lockfile. It does not replace dependency lockfiles or establish trust. This release includes supported Claude Code/Codex inventory and Cursor MCP configuration/project rules. Cursor skills, subagents, commands, hooks, plugins and project AGENTS.md are covered by the final six-kind lock/change/check/diff fixture. The real installed Cursor home inventory was read-only and contained zero recognized items; no client execution behavior is inferred from that empty inventory.

Requires Node 22+. Zero runtime dependencies.

> Where this README shows `agent-lockfile ...`, install it from npm (`npm install -g agent-lockfile`), or run `node dist/cli.js ...` from a built checkout of this folder (`npm ci && npm run build`), or use the plugin's slash command.

## Install from the pack

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-lockfile@coding-agent-devtools
```

## How do I record and review an update?

```sh
agent-lockfile list
agent-lockfile lock
agent-lockfile check
agent-lockfile diff
agent-lockfile accept claude:skill:project:release-notes
```

Commit `agent-lock.json`. `check` returns 1 for policy violations such as new, changed, removed or unpinned items; it never accepts them automatically.

`diff` shows changed filenames and, when a local text snapshot exists, changed lines and heuristic risk indicators. Review before accepting an exact ID. `accept --all` accepts all pending changes.

`lock` refuses an existing lock unless `--force` is supplied.

`lock` and `accept` also save local text snapshots unless `--no-snapshot` is supplied.

Where they go: `--cache-dir <dir>` if given; else, with `--home <dir>`, `<dir>/.cache/agent-lockfile`; else `$XDG_CACHE_HOME/agent-lockfile` if that variable is set; else on Windows `%LOCALAPPDATA%\agent-lockfile\cache`; else `~/.cache/agent-lockfile` (macOS and Linux). The `lock` output prints the folder it used.

## Why does my global list omit some skills?

`--global` defaults to installed plugins, marketplaces, synced or plugin-manifest-backed skills, hooks and MCP configuration. Unattributed home skills, commands and agents are omitted before their content is hashed. Unattributed does not mean owner-written. Use `--include-local` to include them.

Project inventories always include local policy files. A lock records its inventory choice; later checks retain that choice. Older locks without the field remain inclusive. Deliberately regenerate the smaller global inventory with `lock --global --force` and review the diff. README files in agent/command directories are documentation.

Global locks live under `~/.config/agent-lockfile/agent-lock.json`, or XDG_CONFIG_HOME when no explicit --home is given.

A human terminal receives progress before synchronous hashing; With `--json` stdout stays clean JSON; on large inventories one `agent-lockfile: hashing files...` progress line goes to stderr, even when output is piped.

## What does the policy check?

- Drift compared with the accepted lock.
- MCP launch pinning: exact npm/PyPI versions, Docker digest policy, configuration changes. Remote URL server versions cannot be pinned here.
- Local age evidence for eligible content from file/install times and prior observations. This is not proof of publication age or a security guarantee.
- Heuristic additions such as pipe-to-shell commands, secret environment reads, hooks and allowed tools. The list names high-risk patterns; warnings are review cues.

Override policy in `agent-lock.config.json`, for example `{"policy":{"minAgeDays":7,"requirePinnedMcp":true}}`. Inspect current policy/results with `check --json`.

Online registry age lookup and SARIF are deferred: former CLI flags return usage errors. npm/PyPI publication age remains unchecked. MCP servers are never started.

## How does the Claude Code plugin run?

Add the pack marketplace `thapliyalatul19/coding-agent-devtools` and install `agent-lockfile@coding-agent-devtools` (see Install above). A repository checkout needs `npm ci` and `npm run build` first.

SessionStart checks existing project/global locks using the installed plugin's bundled CLI. It downloads no package.

No lock means quiet; observed drift produces a nonblocking message. Missing dist/cli.js produces a setup warning on stderr. `/agent-lockfile:lock-check` and the skill also use the bundled file.

Manifest validation does not prove hook discovery, trust or execution.

The optional composite GitHub Action expects Node 22+ and a reviewed prebuilt dist/cli.js in its checkout; it never fetches a package automatically. Alternatively install a reviewed version explicitly in CI and invoke `agent-lockfile check`.

## What can it read or write?

It reads selected project/home configuration, declared extension locations and local files. Explicit `--home` ignores inherited Claude/Codex/plugin-cache roots for implicit discovery.

Paths declared in selected manifests/configuration may still point elsewhere: --home is not a filesystem sandbox. Without it, supported environment overrides remain active.

Environment/header values are omitted from lock entries; names remain.

Text diffs and local snapshots can contain extension content: treat them as local data and never commit the cache. The CLI makes no network requests.

`list`, `check`, `diff` do not write. `lock`, `accept` write the selected lockfile and optional snapshot cache. Client settings, installed extensions and permissions are unchanged.

## What has been checked?

Windows, Node 26.15.0: 51 tests, 50 pass, 1 deliberate Windows symlink skip. CI runs Node 22 and 24 on Windows, macOS and Linux. Real-data output, live plugin use, platforms and independent release review are separate gates.

Hash comparison detects differences within enumerated inventory. It does not prove origin, prevent later updates, deeply interpret instructions, observe remote server behavior, or eliminate filesystem races. Unsupported inventory is outside the claim.

## Commands and exits

`list` (default), `lock`, `check`, `diff [id...]`, `accept <id...>` (`update` alias). Common options: --global, --include-local, --cwd, --home, --lockfile, --json, --no-color, --verbose. Write options: --force, --no-snapshot, --cache-dir, --all.

Exit0 completed; exit1 check violations/refused write or selection; exit2 usage/missing or invalid lockfile. Advisory hook exits0.

## Known limits

Hash comparison reports differences in the enumerated inventory; it does not prove origin, prevent later updates, deeply interpret instructions or observe remote server behavior. Remote URL MCP server versions cannot be pinned.

Installed plugin command: `/agent-lockfile:lock-check`. npm command (after npm release): `npx agent-lockfile@0.1.0`.

After accepting an update, the output repeats the lockfile to commit and the local cache location. With --no-snapshot, no new text copies are saved; hashes can still be compared, but new line snapshots are unavailable.

## Review one change at a time

`agent-lockfile review` lists inventory without writing a missing lock. The plugin offers Save reviewed
list or Cancel. Later visits show pending changes only, with Accept this item, Keep pending or Done.
Acceptance uses the selected exact ID; it does not recreate the lock or accept the remaining items.

## Workflow guidance

Help prints the actual selected snapshot folder using the same defaultCacheDir function as snapshot storage, with a privacy warning. Five cases cover the plain default, Windows LOCALAPPDATA, XDG precedence, explicit home and explicit cache.

Cursor skills, subagents, commands, hooks, plugins and AGENTS.md changes are proven by native invented lock/check/diff runs; all six kinds were flagged.

The real Cursor-only home inventory retained counts only: skill 0, agent 0, command 0, hooks 0, plugin 0, rule 0, MCP 0. Cursor CLI 3.35.4 was present; empty real inventories do not prove live use of each kind.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Privacy

> The checker reads local configuration and files without starting MCP servers. Saved text can contain private instructions. Review paths that point outside the selected folder.

## Uninstall

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall agent-lockfile@coding-agent-devtools
```

The project keeps `agent-lock.json` and the local cache can contain text snapshots.

Delete the lockfile only if you intend to discard the shared baseline. Remove the saved copies from the cache path printed by the tool.

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
