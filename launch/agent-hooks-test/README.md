<!-- launch-top -->
[![Agent Hooks Test: Why didn’t my hook fire?](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md#install)

# Agent Hooks Test

**Why didn’t my hook fire?** One wrong letter in a hook matcher leaves commands unchecked, and nothing tells you.

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md#install) · [npm](https://www.npmjs.com/package/agent-hooks-test) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/agent-hooks-test/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-hooks-test) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md#what-it-checks) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md#quick-start) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md#install) [![npm](https://img.shields.io/npm/v/agent-hooks-test?label=npm)](https://www.npmjs.com/package/agent-hooks-test) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

**Why didn’t my Claude Code hook fire?**

If you rely on a hook to check shell commands, a single letter in the matcher can leave commands unchecked. **See why a hook missed an event and test its matcher without running the script.**

**How this differs** Beyond listing loaded hooks, you can try a sample event and see which part of the matcher missed.

<img src="icon.png" width="24" height="24" alt=""> **Agent Hooks Test** by Atul Thapliyal · 0.1.0 · Node.js 22+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 27.7 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/commands/test-hooks.md)

## Example

**Why lowercase bash misses Bash**

The matcher uses lowercase bash. The read-only check predicts that changing it to Bash would match the event. The dry run leaves the marker file absent. After the spelling fix, an explicit test runs the harmless script and creates the file.

[![Agent Hooks Test · Why lowercase bash misses Bash](../../launch-media/agent-hooks-test/walkthrough.gif)](../../launch-media/agent-hooks-test/wide.mp4)

[Command-line video · 27.7 s](../../launch-media/agent-hooks-test/wide.mp4) · [Timestamped transcript](../../launch-media/agent-hooks-test/transcript.md) · Sample data

<details>
<summary>Command-line screenshots</summary>

[![The matcher misses Bash and suggests the corrected spelling without saving it.](../../launch-media/agent-hooks-test/primary.png)](../../launch-media/agent-hooks-test/primary.png)

[![The test prints the script command before execution and reports a pass.](../../launch-media/agent-hooks-test/secondary.png)](../../launch-media/agent-hooks-test/secondary.png)

</details>

## Features

<img src="../ui/trace.svg" width="26" height="26" alt=""> &nbsp; **Inspect settings**

List supported hook definitions and lint them for issues such as missing scripts. Codex matching is approximate.

<img src="../ui/find.svg" width="26" height="26" alt=""> &nbsp; **Test a spelling change**

Compare the original matcher and the suggested correction against a sample event without running the script.

<img src="../ui/check.svg" width="26" height="26" alt=""> &nbsp; **Know what will run**

Read the command paths before choosing execution. The run and test modes execute real scripts with your user permissions.

## Install

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-hooks-test@coding-agent-devtools
```

**First run in Claude Code**

```text
/agent-hooks-test:test-hooks check
```

Start with the read-only check. Try `/agent-hooks-test:test-hooks match PreToolUse Bash --why` to inspect the match without executing the hook.

**npm**

```sh
npx agent-hooks-test@0.1.0 check
```

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; Inspection reads local configuration. Only execute scripts you trust. Agent Hooks Test cannot undo a script’s effects.

## Uninstall and undo setup

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall agent-hooks-test@coding-agent-devtools
```

Read-only checks leave no setup files. Delete any generated `hooks.test.json` or JUnit output you no longer need. If you used `--evidence`, remove `agent-hooks-test/evidence-v1.json` from your local cache (Windows LocalAppData, macOS Library/Caches or Linux XDG cache).

## Questions

<details>
<summary>Does a match prove my hook fired?</summary>

A match predicts which settings apply. Confirm actual delivery in the running client.

</details>

<details>
<summary>Can a sample event change my files?</summary>

Inspection does not execute hooks. A script invoked by run or test can change files or contact services even with sample input.

</details>

<details>
<summary>Does it fix my matcher automatically?</summary>

You decide whether to edit the setting. Rerun the same match after changing it.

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
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
