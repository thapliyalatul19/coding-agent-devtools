<!-- launch-top -->
[![Too Many Skills: Find the skills Claude Code can’t read.](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md#install)

# Too Many Skills

**Find the skills Claude Code can’t read.** When Claude Code cannot read a skill description, you rewrite prompts that were never the problem.

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md#install) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/too-many-skills/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/too-many-skills) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md#what-each-choice-changes) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md#use-it-one-command-then-answer-a-menu) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md#known-limits)

[![Claude Code plugin 0.2.2](https://img.shields.io/badge/Claude%20Code%20plugin-0.2.2-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md#install) ![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776AB) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

No telemetry · Nothing sent to us · The model download and Claude calls are optional and asked first · Open source

**Which skill descriptions can’t Claude Code read?**

When Claude Code cannot read a skill description, you can spend time rewriting a prompt that was never the problem. **Find skill descriptions Claude Code cannot read and preview repairs before changing files.**

**How this differs** A local repair can fix unreadable descriptions without changing skill bodies or enabling prompt routing.

<img src="icon.png" width="24" height="24" alt=""> **Too Many Skills** by Atul Thapliyal · 0.2.2 · Python 3.9+ · Claude Code 2.1.295+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 54.9 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/commands/optimize.md)

## Example

**Repair two descriptions and protect a later edit**

The report finds 40 skills and two unreadable descriptions. The measured list stays at 320 tokens before and after repair. Undo restores both originals in the first run. After a manual edit, Keep preserves that edit and restores the untouched file.

[![Too Many Skills · Repair two descriptions and protect a later edit](../../launch-media/too-many-skills/walkthrough.gif)](../../launch-media/too-many-skills/wide.mp4)

[Command-line video · 54.9 s](../../launch-media/too-many-skills/wide.mp4) · [Timestamped transcript](../../launch-media/too-many-skills/transcript.md) · Sample data

<details>
<summary>Command-line screenshots</summary>

[![The report appears before the repair choices.](../../launch-media/too-many-skills/primary.png)](../../launch-media/too-many-skills/primary.png)

[![Undo detects a later edit and offers a way to preserve it.](../../launch-media/too-many-skills/secondary.png)](../../launch-media/too-many-skills/secondary.png)

</details>

## Features

<img src="../ui/list.svg" width="26" height="26" alt=""> &nbsp; **See the report first**

The preview shows proposed changes and marks missing usage evidence as unknown. It makes no model calls.

<img src="../ui/fix.svg" width="26" height="26" alt=""> &nbsp; **Choose the repair**

The local repair fixes unreadable descriptions. The optional model-assisted repair can shorten rarely used entries and add routing. It uses Claude quota and downloads about 30 MB.

<img src="../ui/undo.svg" width="26" height="26" alt=""> &nbsp; **Protect later edits**

Choose Undo. If a file changed after repair, Cancel preserves everything. Keep preserves those edits and restores the untouched files.

## Install

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install too-many-skills@coding-agent-devtools
```

**First run in Claude Code**

```text
/too-many-skills:optimize
```

Read the preview. Choose Done to leave files unchanged, save the report separately or repair the descriptions. Restart Claude Code after a repair.

Use `/too-many-skills:run` for direct commands.

**Python checkout · No npm package**

```sh
python tools/too-many-skills/too-many-skills.py tune --preview
```

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; The preview and local description repair make no model calls. Model-assisted steps can send selected skill content through your Claude login. Reports and recovery sessions can contain private details.

## Uninstall and undo setup

Back up later edits first. In Claude Code, run `/too-many-skills:run uninstall` to undo repairs and remove the tool’s state in `~/.claude/too-many-skills`. Review any conflicts before continuing.

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall too-many-skills@coding-agent-devtools
```

Restart Claude Code. Its own files remain. Delete any reports you saved elsewhere if you no longer need them.

## Questions

<details>
<summary>Can I check my skills without changing them?</summary>

Yes. The preview lists descriptions Claude Code cannot read. Choose Done to leave all files alone.

</details>

<details>
<summary>What happens if I edit a file after repair?</summary>

Cancel leaves all files alone. Keep preserves your later edits and restores the untouched files.

</details>

<details>
<summary>Can I use the command directly?</summary>

Use `/too-many-skills:run`. For a local preview from the repository root, use `python tools/too-many-skills/too-many-skills.py tune --preview`.

</details>

---

**Related tool** · [Context Loss Check](../context-loss-check/README.md) · Which decisions disappeared from my Claude Code compaction summary?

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
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
