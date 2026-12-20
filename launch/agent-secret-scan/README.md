<!-- launch-top -->
[![Agent Secret Scan: Catch secrets before they leak.](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md#install)

# Agent Secret Scan

**Catch secrets before they leak.** Your coding agent saves the commands you approve. Some contain passwords and API keys.

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md#install) · [npm](https://www.npmjs.com/package/agent-secret-scan) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/agent-secret-scan/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-secret-scan) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md#what-it-detects) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md#quick-start) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md#install) [![npm](https://img.shields.io/npm/v/agent-secret-scan?label=npm)](https://www.npmjs.com/package/agent-secret-scan) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

**Catch secrets before they leak.**

When you share a debug log with a teammate, a saved command can expose a credential you then have to replace. **Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.**

**How this differs** The scanner understands saved permission rules, command arguments and agent transcripts, including files outside the Git working tree.

<img src="icon.png" width="24" height="24" alt=""> **Agent Secret Scan** by Atul Thapliyal · 0.1.0 · Node.js 22+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 35.9 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/commands/secret-scan.md)

## Example

**One token, two locations**

The scan finds the same sample token in a saved rule and an MCP setting. The preview proposes one edit. With backups on, Agent Secret Scan fixes the rule. A rescan of the same files flags the MCP setting and counts one skipped backup separately.

[![Agent Secret Scan · One token, two locations](../../launch-media/agent-secret-scan/walkthrough.gif)](../../launch-media/agent-secret-scan/wide.mp4)

[Command-line video · 35.9 s](../../launch-media/agent-secret-scan/wide.mp4) · [Timestamped transcript](../../launch-media/agent-secret-scan/transcript.md) · Sample data

<details>
<summary>Command-line screenshots</summary>

[![The preview proposes one edit to settings.local.json and none to .mcp.json.](../../launch-media/agent-secret-scan/primary.png)](../../launch-media/agent-secret-scan/primary.png)

[![The result lists one fix and one manual edit, then shows recovery options.](../../launch-media/agent-secret-scan/secondary.png)](../../launch-media/agent-secret-scan/secondary.png)

</details>

## Features

<img src="../ui/find.svg" width="26" height="26" alt=""> &nbsp; **Choose the scope**

The guided project check excludes home files. A broader legacy scan may read personal settings and history.

<img src="../ui/fix.svg" width="26" height="26" alt=""> &nbsp; **Review each edit**

Look at the masked finding, file path and edit count. Excluding a file or changing the inputs requires a new preview.

<img src="../ui/bell.svg" width="26" height="26" alt=""> &nbsp; **Check what remains**

Approve the preview to apply supported edits and rescan the same selection. Read Fixed, Skipped, Unresolved and Needs manual edit separately.

## Install

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-secret-scan@coding-agent-devtools
```

**First run in Claude Code**

```text
/agent-secret-scan:secret-scan
```

Choose **Project files only** for recognized project settings and rules, **Check what I'm about to commit** for staged additions and changes, or **Check a log I want to share** for one file.

**npm**

```sh
npx agent-secret-scan@0.1.0 preview --scope project-files
```

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; The CLI checks selected files locally without contacting credential providers. The scan flags likely matches. Some findings need a manual edit. Local cleanup cannot revoke a key. Recovery copies still contain the originals. Preview and cancellation create no new backup.

## Uninstall and undo setup

Edits and recovery copies remain. Before removing the plugin, use `recover --run <directory>` to select a backup and preview Restore or Delete. Confirm only after checking the path. Remove any separate .bak copies and optional `agent-secret-scan-v1.json` cache when no longer needed.

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall agent-secret-scan@coding-agent-devtools
```

## Questions

<details>
<summary>Where are my originals?</summary>

Guided cleanup keeps private recovery copies outside the project by default. Use the run ID to keep, restore or delete a verified copy. Changed copies and later edits can prevent recovery. Legacy redact uses numbered backups beside the file.

</details>

<details>
<summary>Does a staged scan update Git?</summary>

Cleanup edits the working copy. Check it and stage it again yourself. If the staged and working versions differ, resolve that difference before retrying.

</details>

<details>
<summary>I already shared a real key. Is removing it enough?</summary>

Revoke and replace the key with the provider, then update the apps that used it. Change any exposed password. Local cleanup cannot revoke credentials.

</details>

---

**Related tool** · [Permission Rules Debugger](../permission-rules-debugger/README.md) · Why would Claude Code ask for permission under my current rules?

## Help and feedback

[Report an issue](https://github.com/thapliyalatul19/coding-agent-devtools/issues/new) · [Security](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/SECURITY.md) · [Contribute](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/CONTRIBUTING.md) · [Apache-2.0](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) · [All tools](../README.md)

Use made-up data in bug reports. Include your operating system and the tool version.

These independent tools have no affiliation with or endorsement from Anthropic (Claude and Claude Code), OpenAI (Codex) or Anysphere (Cursor).

[Release evidence](../RC2-REPORT.md)

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
