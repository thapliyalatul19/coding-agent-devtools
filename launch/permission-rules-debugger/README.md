<!-- launch-top -->
[![Permission Rules Debugger: See which permission rule decided.](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md#install)

# Permission Rules Debugger

**See which permission rule decided.** Claude Code asked, blocked or allowed a command, and you can’t tell which rule did it.

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md#install) · [npm](https://www.npmjs.com/package/permission-rules-debugger) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/permission-rules-debugger/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/permission-rules-debugger) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md#what-do-the-results-mean) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md#what-can-i-run) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md#install) [![npm](https://img.shields.io/npm/v/permission-rules-debugger?label=npm)](https://www.npmjs.com/package/permission-rules-debugger) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

**Why would Claude Code ask for permission under my current rules?**

When Claude Code interrupts you for permission, guessing at a fix can give the next command more access than you intended. **See how today’s Claude Code permission rules would handle a recorded command.**

**How this differs** Replay separates recorded decisions from predictions under current rules, so a past decision can stay unknown.

<img src="icon.png" width="24" height="24" alt=""> **Permission Rules Debugger** by Atul Thapliyal · 0.1.0 · Node.js 22+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 27.1 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/commands/why-prompted.md)

## Example

**A rejected push and an unknown decision**

The sample history marks a force push as previously rejected. The past decision for git status is unknown. Replay predicts what today’s rules would do. The example inspects a deny rule and an ask rule without running the commands or changing permissions.

[![Permission Rules Debugger · A rejected push and an unknown decision](../../launch-media/permission-rules-debugger/walkthrough.gif)](../../launch-media/permission-rules-debugger/wide.mp4)

[Command-line video · 27.1 s](../../launch-media/permission-rules-debugger/wide.mp4) · [Timestamped transcript](../../launch-media/permission-rules-debugger/transcript.md) · Sample data

<details>
<summary>Command-line screenshots</summary>

[![The force-push inspection separates rejected calls from unknown past decisions.](../../launch-media/permission-rules-debugger/primary.png)](../../launch-media/permission-rules-debugger/primary.png)

[![A proposed rule is evaluated against sample calls under current settings.](../../launch-media/permission-rules-debugger/secondary.png)](../../launch-media/permission-rules-debugger/secondary.png)

</details>

## Features

<img src="../ui/trace.svg" width="26" height="26" alt=""> &nbsp; **Choose a recorded call**

Select an ID from recent calls or check a quoted command as text. Inspection does not execute that command.

<img src="../ui/check.svg" width="26" height="26" alt=""> &nbsp; **Trace today’s decision**

Look for the matching rule and settings file. Missing historical decisions stay unknown.

<img src="../ui/list.svg" width="26" height="26" alt=""> &nbsp; **Preview a rule**

Where supported, inspect a narrow exact-match proposal and its effect on other recorded calls. Previously rejected examples appear first.

## Install

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install permission-rules-debugger@coding-agent-devtools
```

**First run in Claude Code**

```text
/permission-rules-debugger:why-prompted
```

Ask to inspect a recent call or supply a quoted example such as `check "git status"`. Choose a recorded call to review its rule and source where available. Cancel leaves settings unchanged.

**npm**

```sh
npx permission-rules-debugger@0.1.0 recent
```

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; Default diagnostics read selected local settings and transcripts. Reports can contain commands and paths. A separate live comparison can use Claude quota.

## Uninstall and undo setup

If you enabled caching, run `permission-rules-debugger cache clear --cache-dir <directory>` with the directory you chose.

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall permission-rules-debugger@coding-agent-devtools
```

Delete any exported diagnostic bundle. Your original permission rules and conversation files remain.

## Questions

<details>
<summary>Does replay prove what I approved last week?</summary>

Replay applies current rules. Only recorded evidence can tell you about an earlier refusal or approval.

</details>

<details>
<summary>Will it edit my permissions?</summary>

Ordinary inspection only proposes changes. Review any broader effect before changing your settings manually.

</details>

<details>
<summary>What does UNKNOWN mean?</summary>

Evidence can be missing or the command form may be unsupported. Treat replay results as predictions.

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
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
