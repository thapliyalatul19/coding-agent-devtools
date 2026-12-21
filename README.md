<!-- launch-top -->
[![Coding Agent Devtools: see what your agent changed, decide what stays](launch/banner.png)](#which-tool-do-i-need)

# Coding Agent Devtools

**See what your coding agent changed. Decide what stays.**

Coding agents change files, settings and rules faster than you can check them. These nine small tools show you what happened: which edit to keep, why a hook never ran, which rule asked for permission, what a summary dropped, and whether a password was saved along the way.

For Claude Code, Codex and Cursor; support varies by tool.

**Get started:** [Which tool do I need?](#which-tool-do-i-need) · [Install](#install) · [Watch the demos](#demos)

**Learn more:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/) · [Your data stays yours](#your-data-stays-yours) · [Compatibility](COMPATIBILITY.md) · [All tools by the author](#all-tools-by-atul-thapliyal)

[![Claude Code plugin marketplace](https://img.shields.io/badge/Claude%20Code-plugin%20marketplace-D97757)](#install) [![Nine tools](https://img.shields.io/badge/tools-9-2f81f7)](#which-tool-do-i-need) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE) [![GitHub stars](https://img.shields.io/github/stars/thapliyalatul19/coding-agent-devtools?style=social)](https://github.com/thapliyalatul19/coding-agent-devtools/stargazers)

No account · No telemetry · Open source · [What leaves your machine](#your-data-stays-yours)

## Which tool do I need?

Start with your question.

<details>
<summary>Quick text-only tool list</summary>

- [Agent Secret Scan](tools/agent-secret-scan/README.md) — Did Claude Code or Codex save my password or API key?
- [Agent Diff Review](tools/agent-diff-review/README.md) — How do I keep one edit and undo another in VS Code?
- [Agent Hooks Test](tools/agent-hooks-test/README.md) — Why didn’t my Claude Code hook fire?
- [Agent Lockfile](tools/agent-lockfile/README.md) — Which plugins, skills and MCP servers changed since my last review?
- [Codex Undo](tools/codex-undo/README.md) — How do I preview and undo Codex file changes?
- [Context Loss Check](tools/context-loss-check/README.md) — Which decisions disappeared from my Claude Code compaction summary?
- [MCP OAuth Doctor](tools/mcp-oauth-doctor/README.md) — Where did MCP OAuth discovery fail before sign-in?
- [Permission Rules Debugger](tools/permission-rules-debugger/README.md) — Why would Claude Code ask for permission under my current rules?
- [Too Many Skills](tools/too-many-skills/README.md) — Which skill descriptions can’t Claude Code read?

</details>

<table>
<tr>
<td width="30%" valign="top"><a href="tools/agent-diff-review/README.md"><img src="launch/agent-diff-review/banner.png" alt="Agent Diff Review: Keep one edit. Undo the other."></a></td>
<td valign="top"><b><a href="tools/agent-diff-review/README.md">Agent Diff Review</a></b><br><i>How do I keep one edit and undo another in VS Code?</i><br><br>Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.<br><br><a href="tools/agent-diff-review/README.md#install">Install</a> · <a href="tools/agent-diff-review/README.md">Docs</a> · <a href="tools/agent-diff-review/README.md#demo">Demo ▶ 29.8 s</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="tools/agent-hooks-test/README.md"><img src="launch/agent-hooks-test/banner.png" alt="Agent Hooks Test: Why didn’t my hook fire?"></a></td>
<td valign="top"><b><a href="tools/agent-hooks-test/README.md">Agent Hooks Test</a></b><br><i>Why didn’t my Claude Code hook fire?</i><br><br>See why a hook missed an event and test its matcher without running the script.<br><br><a href="tools/agent-hooks-test/README.md#install">Install</a> · <a href="tools/agent-hooks-test/README.md">Docs</a> · <a href="tools/agent-hooks-test/README.md#demo">Demo ▶ 27.7 s</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="tools/agent-lockfile/README.md"><img src="launch/agent-lockfile/banner.png" alt="Agent Lockfile: See what changed in your agent’s setup."></a></td>
<td valign="top"><b><a href="tools/agent-lockfile/README.md">Agent Lockfile</a></b><br><i>Which plugins, skills and MCP servers changed since my last review?</i><br><br>Compare plugins, skills and MCP servers with your last reviewed configuration.<br><br><a href="tools/agent-lockfile/README.md#install">Install</a> · <a href="tools/agent-lockfile/README.md">Docs</a> · <a href="tools/agent-lockfile/README.md#demo">Demo ▶ 39.3 s</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="tools/agent-secret-scan/README.md"><img src="launch/agent-secret-scan/banner.png" alt="Agent Secret Scan: Catch secrets before they leak."></a></td>
<td valign="top"><b><a href="tools/agent-secret-scan/README.md">Agent Secret Scan</a></b><br><i>Did Claude Code or Codex save my password or API key?</i><br><br>Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.<br><br><a href="tools/agent-secret-scan/README.md#install">Install</a> · <a href="tools/agent-secret-scan/README.md">Docs</a> · <a href="tools/agent-secret-scan/README.md#demo">Demo ▶ 35.9 s</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="tools/codex-undo/README.md"><img src="launch/codex-undo/banner.png" alt="Codex Undo: Undo what the agent just did."></a></td>
<td valign="top"><b><a href="tools/codex-undo/README.md">Codex Undo</a></b><br><i>How do I preview and undo Codex file changes?</i><br><br>Preview which project files would change before restoring a local snapshot.<br><br><a href="tools/codex-undo/README.md#install">Install</a> · <a href="tools/codex-undo/README.md">Docs</a> · <a href="tools/codex-undo/README.md#demo">Demo ▶ 41.3 s</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="tools/context-loss-check/README.md"><img src="launch/context-loss-check/banner.png" alt="Context Loss Check: See what the summary forgot."></a></td>
<td valign="top"><b><a href="tools/context-loss-check/README.md">Context Loss Check</a></b><br><i>Which decisions disappeared from my Claude Code compaction summary?</i><br><br>Compare a Claude Code summary with the original chat and preview missing instructions to paste back.<br><br><a href="tools/context-loss-check/README.md#install">Install</a> · <a href="tools/context-loss-check/README.md">Docs</a> · <a href="tools/context-loss-check/README.md#demo">Demo ▶ 34.1 s</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="tools/mcp-oauth-doctor/README.md"><img src="launch/mcp-oauth-doctor/banner.png" alt="MCP OAuth Doctor: Find where MCP sign-in breaks."></a></td>
<td valign="top"><b><a href="tools/mcp-oauth-doctor/README.md">MCP OAuth Doctor</a></b><br><i>Where did MCP OAuth discovery fail before sign-in?</i><br><br>Find the failing step in MCP OAuth discovery before you try to sign in.<br><br><a href="tools/mcp-oauth-doctor/README.md#install">Install</a> · <a href="tools/mcp-oauth-doctor/README.md">Docs</a> · <a href="tools/mcp-oauth-doctor/README.md#demo">Demo ▶ 20.0 s</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="tools/permission-rules-debugger/README.md"><img src="launch/permission-rules-debugger/banner.png" alt="Permission Rules Debugger: See which permission rule decided."></a></td>
<td valign="top"><b><a href="tools/permission-rules-debugger/README.md">Permission Rules Debugger</a></b><br><i>Why would Claude Code ask for permission under my current rules?</i><br><br>See how today’s Claude Code permission rules would handle a recorded command.<br><br><a href="tools/permission-rules-debugger/README.md#install">Install</a> · <a href="tools/permission-rules-debugger/README.md">Docs</a> · <a href="tools/permission-rules-debugger/README.md#demo">Demo ▶ 27.1 s</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="tools/too-many-skills/README.md"><img src="launch/too-many-skills/banner.png" alt="Too Many Skills: Find the skills Claude Code can’t read."></a></td>
<td valign="top"><b><a href="tools/too-many-skills/README.md">Too Many Skills</a></b><br><i>Which skill descriptions can’t Claude Code read?</i><br><br>Find skill descriptions Claude Code cannot read and preview repairs before changing files.<br><br><a href="tools/too-many-skills/README.md#install">Install</a> · <a href="tools/too-many-skills/README.md">Docs</a> · <a href="tools/too-many-skills/README.md#demo">Demo ▶ 54.9 s</a></td>
</tr>
</table>

What has been tested on which agent, editor and operating system: [COMPATIBILITY.md](COMPATIBILITY.md).

## Demos

### Keep one change and undo another in VS Code

[![Agent Diff Review in VS Code with two changes to the same file](launch-media/agent-diff-review/editor/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/agent-diff-review/editor/wide.mp4)

*Sample data · The quantity stays at six. Undo restores the page number.* [Watch 29.8 s](https://extensions.flowmarshal.ai/launch-media/agent-diff-review/editor/wide.mp4) · [Transcript](launch-media/agent-diff-review/editor/transcript.md)

| [Agent Secret Scan](tools/agent-secret-scan/README.md#demo) | [Codex Undo](tools/codex-undo/README.md#demo) |
| --- | --- |
| [![Agent Secret Scan showing the cleanup result](docs/readme/agent-secret-scan.png)](tools/agent-secret-scan/README.md#demo) | [![Codex Undo showing a dry run](docs/readme/codex-undo.png)](tools/codex-undo/README.md#demo) |
| [Watch 35.9 s](https://extensions.flowmarshal.ai/launch-media/agent-secret-scan/wide.mp4) · Find one token in two locations. | [Watch 41.3 s](https://extensions.flowmarshal.ai/launch-media/codex-undo/wide.mp4) · Preview which files would change. |

## Install

Pick one route per tool. Installing the same tool twice gives you two copies of its commands.

### Claude Code

Add the marketplace once:

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
```

Then install the tools you want. Inside Claude Code the same lines work as `/plugin ...`.

| Tool | Install command |
| --- | --- |
| Agent Diff Review | `claude plugin install agent-diff-review@coding-agent-devtools` |
| Agent Hooks Test | `claude plugin install agent-hooks-test@coding-agent-devtools` |
| Agent Lockfile | `claude plugin install agent-lockfile@coding-agent-devtools` |
| Agent Secret Scan | `claude plugin install agent-secret-scan@coding-agent-devtools` |
| Codex Undo | `claude plugin install codex-undo@coding-agent-devtools` |
| Context Loss Check | `claude plugin install context-loss-check@coding-agent-devtools` |
| MCP OAuth Doctor | `claude plugin install mcp-oauth-doctor@coding-agent-devtools` |
| Permission Rules Debugger | `claude plugin install permission-rules-debugger@coding-agent-devtools` |
| Too Many Skills | `claude plugin install too-many-skills@coding-agent-devtools` |

### npm (the eight Node tools)

Needs Node 22 or newer.

```text
npm install -g agent-diff-review
npm install -g agent-hooks-test
npm install -g agent-lockfile
npm install -g agent-secret-scan
npm install -g codex-undo
npm install -g context-loss-check
npm install -g mcp-oauth-doctor
npm install -g permission-rules-debugger
```

Too Many Skills is a Python tool and installs through the Claude Code marketplace above.

### Codex

Codex Undo captures Codex changes through Codex hooks:

```sh
npm install -g codex-undo
```

Then follow [Use it with Codex](tools/codex-undo/README.md#use-it-with-codex).

Agent Hooks Test, Agent Secret Scan and Agent Lockfile read Codex files from the command line; see each tool's README for what was tested.

### VS Code and Cursor

Agent Diff Review has an editor extension:

- [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=thapliyalatul19.agent-diff-review)
- [Open VSX, for Cursor](https://open-vsx.org/extension/thapliyalatul19/agent-diff-review)

Its Claude Code plugin is a separate, optional install.

## Your data stays yours

- **No account, no telemetry, no analytics.** None of the nine tools reports anything to the author or to anyone else.
- **Seven tools make no network requests at all:** Agent Diff Review, Agent Hooks Test, Agent Lockfile, Agent Secret Scan, Codex Undo, Context Loss Check and Permission Rules Debugger. They read and write files on your machine only.
- **MCP OAuth Doctor** sends unauthenticated requests to the server address you give it, and nowhere else. It does not sign in and does not read saved credentials.
- **Too Many Skills** can download one model file and call Claude on your own login, only for the repair option that says so first. Its report and its safe repair do neither.
- **Open source, Apache 2.0.** Every claim above can be checked in the code. Each tool's README has a Privacy section that says what it reads, what it writes, and how to delete what it saved.

## All tools by Atul Thapliyal

These three install from their own stores, not from this marketplace.

<table>
<tr>
<td width="30%" valign="top"><a href="https://github.com/thapliyalatul19/chat-ribbon"><img src="https://raw.githubusercontent.com/thapliyalatul19/chat-ribbon/main/images/hero.png" alt="Chat Ribbon for Claude Code"></a></td>
<td valign="top"><b>Chat Ribbon for Claude Code</b><br>A searchable timeline of your Claude Code chat in the side bar, with the questions waiting on you.<br><br><a href="https://marketplace.visualstudio.com/items?itemName=thapliyalatul19.chat-ribbon">VS Code Marketplace</a> · <a href="https://open-vsx.org/extension/thapliyalatul19/chat-ribbon">Cursor (Open VSX)</a> · <a href="https://github.com/thapliyalatul19/chat-ribbon">GitHub</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="https://github.com/thapliyalatul19/claude-status-strip"><img src="https://raw.githubusercontent.com/thapliyalatul19/claude-status-strip/main/images/hero.png" alt="Status Strip for Claude Code"></a></td>
<td valign="top"><b>Status Strip for Claude Code</b><br>Claude Code usage limits, reset countdowns and context left, beside your chat.<br><br><a href="https://marketplace.visualstudio.com/items?itemName=thapliyalatul19.claude-status-strip">VS Code Marketplace</a> · <a href="https://open-vsx.org/extension/thapliyalatul19/claude-status-strip">Cursor (Open VSX)</a> · <a href="https://github.com/thapliyalatul19/claude-status-strip">GitHub</a></td>
</tr>
<tr>
<td width="30%" valign="top"><a href="https://github.com/thapliyalatul19/agent-release-witness"><img src="https://raw.githubusercontent.com/thapliyalatul19/agent-release-witness/main/docs/images/hero.png" alt="Agent Release Witness"></a></td>
<td valign="top"><b>Agent Release Witness</b><br>Check an AI agent's work against real state: seven offline checks and one release decision.<br><br><a href="https://pypi.org/project/agent-release-witness/">PyPI</a> · <a href="https://github.com/thapliyalatul19/agent-release-witness">GitHub</a></td>
</tr>
</table>

## Like it?

A [star on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools) helps other developers find these tools.

- **Bugs and ideas:** [Open an issue](https://github.com/thapliyalatul19/coding-agent-devtools/issues).
- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md).
- **Private vulnerability reports:** See [SECURITY.md](SECURITY.md).

## Evidence and licence

What was tested, on which versions, and what was not: [COMPATIBILITY.md](COMPATIBILITY.md) and the [release report](launch/RC2-REPORT.md).

Screenshots and recordings use invented sample data.

Apache-2.0, see [LICENSE](LICENSE) and [NOTICE](NOTICE).

Independent tools: not made, endorsed or supported by Anthropic, OpenAI, Anysphere or Microsoft. Claude Code, Codex, Cursor and VS Code are names of their owners' products.
