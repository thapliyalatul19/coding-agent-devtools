<!-- launch-top -->
[![Agent Lockfile: See what changed in your agent’s setup.](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md#install)

# Agent Lockfile

**See what changed in your agent’s setup.** A skill can pick up a new script without a version change. Reviewing versions alone misses it.

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md#install) · [npm](https://www.npmjs.com/package/agent-lockfile) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/agent-lockfile/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md#what-does-the-policy-check) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md#how-do-i-record-and-review-an-update) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md#install) [![npm](https://img.shields.io/npm/v/agent-lockfile?label=npm)](https://www.npmjs.com/package/agent-lockfile) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

**Which plugins, skills and MCP servers changed since my last review?**

When your team updates an agent, a skill can pick up a new script without a version change. Reviewing versions alone can miss it. **Compare plugins, skills and MCP servers with your last reviewed configuration.**

**How this differs** Alongside package versions, the lockfile tracks local agent files by content so a changed script can surface under the same version.

<img src="icon.png" width="24" height="24" alt=""> **Agent Lockfile** by Atul Thapliyal · 0.1.0 · Node.js 22+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 39.3 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/commands/lock-check.md)

## Example

**Review a changed release-notes skill**

The inventory lists 16 items and three unpinned MCP servers. A later review flags a new server and changes to the release-notes skill. The example accepts the skill separately. A second run with --no-snapshot saves no new text copies.

[![Agent Lockfile · Review a changed release-notes skill](../../launch-media/agent-lockfile/walkthrough.gif)](../../launch-media/agent-lockfile/wide.mp4)

[Command-line video · 39.3 s](../../launch-media/agent-lockfile/wide.mp4) · [Timestamped transcript](../../launch-media/agent-lockfile/transcript.md) · Sample data

<details>
<summary>Command-line screenshots</summary>

[![Review the sample configuration and its lockfile.](../../launch-media/agent-lockfile/primary.png)](../../launch-media/agent-lockfile/primary.png)

[![Inspect the sample changes and the local cache guidance.](../../launch-media/agent-lockfile/secondary.png)](../../launch-media/agent-lockfile/secondary.png)

</details>

## Features

<img src="../ui/find.svg" width="26" height="26" alt=""> &nbsp; **Record a baseline**

Review the supported Claude Code, Codex and Cursor configuration. Saving the list records versions and hashes.

<img src="../ui/eye.svg" width="26" height="26" alt=""> &nbsp; **See what changed**

Text snapshots let you inspect changed lines. The session-start check stays quiet until a lock exists.

<img src="../ui/check.svg" width="26" height="26" alt=""> &nbsp; **Decide one item at a time**

Choose Accept this item or Keep pending. Done leaves the remaining changes open.

## Install

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-lockfile@coding-agent-devtools
```

**First run in Claude Code**

```text
/agent-lockfile:lock-check
```

Review the first inventory. Choose **Save reviewed list** to create `agent-lock.json`, or **Cancel**. Later reviews show pending changes.

**npm**

```sh
npx agent-lockfile@0.1.0 review
```

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; The checker reads local configuration and files without starting MCP servers. Saved text can contain private instructions. Review paths that point outside the selected folder.

## Uninstall and undo setup

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall agent-lockfile@coding-agent-devtools
```

The project keeps `agent-lock.json` and the local cache can contain text snapshots. Delete the lockfile only if you intend to discard the shared baseline. Remove the saved copies from the cache path printed by the tool.

## Questions

<details>
<summary>What belongs in Git?</summary>

Review the lockfile before committing it. Keep the private text cache out of Git. Both save and accept report the cache location.

</details>

<details>
<summary>Can I compare without saving text?</summary>

Use `--no-snapshot` when creating or accepting a lock. Hashes still reveal changes, but you lose the new text copy needed for line comparisons.

</details>

<details>
<summary>Does a matching hash prove a plugin is safe?</summary>

It only tells you that the recorded content matches. A lock cannot establish trust or reverse an installation.

</details>

---

**Related tool** · [Agent Hooks Test](../agent-hooks-test/README.md) · Why didn’t my Claude Code hook fire?

## Help and feedback

[Report an issue](https://github.com/thapliyalatul19/coding-agent-devtools/issues/new) · [Security](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/SECURITY.md) · [Contribute](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/CONTRIBUTING.md) · [Apache-2.0](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) · [All tools](../README.md)

Use made-up data in bug reports. Include your operating system and the tool version.

These independent tools have no affiliation with or endorsement from Anthropic (Claude and Claude Code), OpenAI (Codex) or Anysphere (Cursor).

[Release evidence](../RC2-REPORT.md)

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
