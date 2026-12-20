<!-- launch-top -->
[![Codex Undo: Undo what the agent just did.](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#install)

# Codex Undo

**Undo what the agent just did.** Codex changed several files before your next commit. Which edits do you reverse?

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#install) · [npm](https://www.npmjs.com/package/codex-undo) · [Use it with Codex](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#use-it-with-codex) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/codex-undo/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/codex-undo) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#what-can-i-run) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#use-it-with-codex) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md#install) [![npm](https://img.shields.io/npm/v/codex-undo?label=npm)](https://www.npmjs.com/package/codex-undo) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

**How do I preview and undo Codex file changes?**

When Codex changes several files before your next commit, sorting out which edits to reverse can take longer than the original fix. **Preview which project files would change before restoring a local snapshot.**

**How this differs** Snapshots live outside Git and can include eligible untracked files without staging or stashing your work.

<img src="icon.png" width="24" height="24" alt=""> **Codex Undo** by Atul Thapliyal · 0.1.0 · Node.js 22+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 41.3 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/commands/undo.md)

## Example

**What happens to a later hand edit?**

After a snapshot, a manual edit changes example.txt and adds new.txt. The preview would restore the first file and remove the second. Cancelling leaves both files unchanged. The demo then applies Undo and uses Redo to bring back the hand-edited state.

[![Codex Undo · What happens to a later hand edit?](../../launch-media/codex-undo/walkthrough.gif)](../../launch-media/codex-undo/wide.mp4)

[Command-line video · 41.3 s](../../launch-media/codex-undo/wide.mp4) · [Timestamped transcript](../../launch-media/codex-undo/transcript.md) · Sample data

<details>
<summary>Command-line screenshots</summary>

[![The dry run lists new.txt for removal and example.txt for restoration.](../../launch-media/codex-undo/primary.png)](../../launch-media/codex-undo/primary.png)

[![Undo saves the previous state as snapshot 2. The Redo preview lists the changes.](../../launch-media/codex-undo/secondary.png)](../../launch-media/codex-undo/secondary.png)

</details>

## Features

<img src="../ui/file.svg" width="26" height="26" alt=""> &nbsp; **Verify capture**

Status distinguishes an observed capture from a configured hook. Without a saved snapshot, rollback is unavailable.

<img src="../ui/eye.svg" width="26" height="26" alt=""> &nbsp; **Preview before writing**

The default undo plan lists files to restore, recreate or remove. Cancelling leaves them untouched.

<img src="../ui/undo.svg" width="26" height="26" alt=""> &nbsp; **Return to the previous state**

Applying the plan saves a safety snapshot. Preview Redo before confirming a return to that state.

## Install

### Use it with Codex

Requires Node 22 or newer. 

Install globally. `npx` runs from a temporary cache, so Codex Undo refuses to install hooks from there.

```sh
npm install -g codex-undo@0.1.0
```

Preview the hook configuration. This writes nothing.

```sh
codex-undo install-codex
```

Add the hooks. Codex Undo backs up `hooks.json` first.

```sh
codex-undo install-codex --write
```

Start Codex, run `/hooks`, then [review and trust the new Codex Undo hooks](https://learn.chatgpt.com/docs/hooks). Codex skips hooks it has not trusted.

**First useful run**

```sh
codex-undo status
codex-undo snapshot --label "before changes"
codex-undo undo --dry-run
```

#### Uninstall the Codex hooks

```sh
codex-undo install-codex --remove
```

This removes only the Codex Undo hooks. The snapshot store at `~/.codex-undo` stays until you delete it.

### Use it with Claude Code

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install codex-undo@coding-agent-devtools
```

**Claude Code command**

```text
/codex-undo:undo
```

Check the last observed capture and latest snapshot time. Review the proposed paths, copy out any later edits you need, then confirm or cancel.

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; The local store holds compressed file contents and snapshot metadata. Review exclusions before capturing sensitive files. Retention limits can remove older snapshots.

## Uninstall and undo setup

[Uninstall the Codex hooks](#uninstall-the-codex-hooks)

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall codex-undo@coding-agent-devtools
```

## Questions

<details>
<summary>Will Undo preserve my later edits?</summary>

Undo restores included files as a group. It cannot merge your later edits into older versions.

</details>

<details>
<summary>How do I enable capture for Codex?</summary>

See [Use it with Codex](#use-it-with-codex) for setup and the trust step.

</details>

<details>
<summary>Can it undo a database update?</summary>

Restoring local files cannot reverse a remote action, database update or conversation. Ignored files are outside the snapshot.

</details>

---

**Related tool** · [Agent Diff Review](../agent-diff-review/README.md) · How do I keep one edit and undo another in VS Code?

## Help and feedback

[Report an issue](https://github.com/thapliyalatul19/coding-agent-devtools/issues/new) · [Security](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/SECURITY.md) · [Contribute](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/CONTRIBUTING.md) · [Apache-2.0](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) · [All tools](../README.md)

Use made-up data in bug reports. Include your operating system and the tool version.

These independent tools have no affiliation with or endorsement from Anthropic (Claude and Claude Code), OpenAI (Codex) or Anysphere (Cursor).

[Release evidence](../RC2-REPORT.md)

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
