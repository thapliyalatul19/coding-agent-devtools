<!-- launch-top -->
[![Context Loss Check: See what the summary forgot.](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md#install)

# Context Loss Check

**See what the summary forgot.** If Claude Code drops a constraint while summarizing a long chat, you correct the same mistake twice.

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md#install) · [npm](https://www.npmjs.com/package/context-loss-check) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/context-loss-check/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/context-loss-check) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md#how-are-verdicts-decided) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md#what-can-i-run-locally) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md#install) [![npm](https://img.shields.io/npm/v/context-loss-check?label=npm)](https://www.npmjs.com/package/context-loss-check) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

**Which decisions disappeared from my Claude Code compaction summary?**

If Claude Code drops a constraint while summarizing a long chat, you may have to correct the same mistake twice. **Compare a Claude Code summary with the original chat and preview missing instructions to paste back.**

**How this differs** You can check each flagged omission against a source message or compare the chat with a handoff you wrote yourself.

<img src="icon.png" width="24" height="24" alt=""> **Context Loss Check** by Atul Thapliyal · 0.1.0 · Node.js 22+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 34.1 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/commands/what-did-compact-drop.md)

## Example

**Switch chats and preview a handoff**

The current chat has no recorded compaction. The user switches to a sample payments chat and runs a manual check. The handoff preview lists two active facts with their source messages. Nothing is written to disk.

[![Context Loss Check · Switch chats and preview a handoff](../../launch-media/context-loss-check/plugin/walkthrough.gif)](../../launch-media/context-loss-check/plugin/wide.mp4)

[Claude Code plugin video · 34.1 s](../../launch-media/context-loss-check/plugin/wide.mp4) · [Timestamped transcript](../../launch-media/context-loss-check/plugin/transcript.md) · Sample data

**Jump to a moment**

- [0:00](../../launch-media/context-loss-check/plugin/wide.mp4#t=0) — Run the command
- [0:06.5](../../launch-media/context-loss-check/plugin/wide.mp4#t=6.5) — Privacy notice and chat menu
- [0:14.1](../../launch-media/context-loss-check/plugin/wide.mp4#t=14.1) — Switch to another chat
- [0:21.05](../../launch-media/context-loss-check/plugin/wide.mp4#t=21.05) — A chat is chosen
- [0:26.2](../../launch-media/context-loss-check/plugin/wide.mp4#t=26.2) — Restore draft, preview only

<details>
<summary>Claude Code plugin screenshots</summary>

[![The plugin lists two sample chats after Switch chat.](../../launch-media/context-loss-check/plugin/primary.png)](../../launch-media/context-loss-check/plugin/primary.png)

[![A privacy notice precedes Check this chat, Switch chat and Cancel.](../../launch-media/context-loss-check/plugin/secondary.png)](../../launch-media/context-loss-check/plugin/secondary.png)

</details>

## Features

<img src="../ui/file.svg" width="26" height="26" alt=""> &nbsp; **Pick a conversation**

The most recent project chat is offered first. Use the chat ID and first prompt to switch without searching for a transcript path.

<img src="../ui/diff.svg" width="26" height="26" alt=""> &nbsp; **Check the wording**

Review missing mentions, changed values and command or file references. English text matching can miss paraphrases.

<img src="../ui/undo.svg" width="26" height="26" alt=""> &nbsp; **Prepare a handoff**

Select source messages for a bounded preview. Save only with an explicit output path. Existing files require a separate overwrite choice.

## Install

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install context-loss-check@coding-agent-devtools
```

**First run in Claude Code**

```text
/context-loss-check:what-did-compact-drop
```

Check the suggested chat ID and time. Select **Check this chat**, **Switch chat** or **Cancel**. Read the original instruction alongside any flagged difference.

**npm**

```sh
npx context-loss-check@0.1.0 list
```

### Command-line walkthrough

[Optional CLI example · 29.7 s](../../launch-media/context-loss-check/wide.mp4) · [Transcript](../../launch-media/context-loss-check/transcript.md)

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; Reports can expose conversation text and local paths. A preview does not change the transcript. Check saved handoffs for private details before sharing.

## Uninstall and undo setup

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall context-loss-check@coding-agent-devtools
```

A manual preview saves no handoff. Delete files you explicitly saved with `--out` and any optional state you created in `--state-dir`. Leave your chat history in place.

## Questions

<details>
<summary>Does this restore context automatically?</summary>

No. Context Loss Check does not restore context automatically. Review what the summary may have dropped, then paste the instructions you still need back into the chat.

</details>

<details>
<summary>Why is there nothing to compare?</summary>

A missing completed summary is different from an empty set of checkable facts. Select another chat or compare with your own handoff using `--against`.

</details>

<details>
<summary>Can I tell what Claude remembers?</summary>

The report checks visible text. Review the original messages and any later corrections before carrying an instruction forward.

</details>

---

**Related tool** · [Too Many Skills](../too-many-skills/README.md) · Which skill descriptions can’t Claude Code read?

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
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
