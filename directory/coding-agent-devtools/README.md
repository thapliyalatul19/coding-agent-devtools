# Coding Agent Devtools for Claude

Eight skills that let Claude drive the open-source Coding Agent Devtools command-line tools for you.

**What this plugin is.** Instructions only: Markdown skills, no hooks, no scripts and no bundled programs.
Each skill tells Claude which command of an already-installed tool to run and how to read its output.
Every command goes through Claude Code's normal permission prompt.

**What you install separately.** Each tool is its own small program. Install only the ones you want,
from the tool's own page. A skill whose tool is missing stops and points you to that page.

| Skill | What it does | Tool |
|---|---|---|
| `agent-lockfile` | Review which Claude Code, Codex or Cursor skills, plugins and MCP servers changed since the last review. | [Install](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile#install) |
| `agent-secret-scan` | Find passwords, API keys and tokens saved in plain text in agent settings, transcripts and MCP configs, preview the exact edits and redact them. | [Install](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-secret-scan#install) |
| `agent-hooks-test` | Find out why a Claude Code or Codex hook does not fire: list every hook, lint them and, only if asked, run them against sample events. | [Install](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-hooks-test#install) |
| `codex-undo` | Undo the file changes from the last agent turn, shell-command changes included, from local snapshots and after the user confirms. | [Install](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/codex-undo#install) |
| `agent-diff-review` | Show what a terminal agent changed since a baseline snapshot so the user can keep or undo each file. | [Install](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-diff-review#install) |
| `context-loss-check` | Compare a Claude Code compact summary with the facts in the session transcript and show what the summary no longer mentions. | [Install](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/context-loss-check#install) |
| `mcp-oauth-doctor` | Diagnose why an MCP server sign-in fails by checking its public OAuth discovery and metadata, without signing in. | [Install](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/mcp-oauth-doctor#install) |
| `permission-rules-debugger` | Explain why Claude Code asked for permission or refused a tool call by replaying it against the current allow and deny rules in settings.json. | [Install](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/permission-rules-debugger#install) |

Ask in plain words, for example "what changed in my MCP servers since last week?", "why did Claude ask me
for permission just now?" or "undo what the agent just did". Claude picks the matching skill.

The full plugins, which also add slash commands and hooks, install from the pack's own marketplace:
https://github.com/thapliyalatul19/coding-agent-devtools#install

## Privacy

This plugin is text only. It collects nothing, sends nothing and has no server. The tools it drives
run on your computer; what each one reads and writes is listed in the Privacy section of that tool's page.

- **Reads:** local agent settings, hook and MCP configuration files, session transcripts and project files,
  depending on the skill. Transcripts and project files can hold personal text.
- **Stores, on your computer only:** Undo and Diff Review keep file snapshots in a local store; Secret Scan
  keeps backup copies of files it redacts; Agent Lockfile writes a lockfile and local text snapshots.
- **Sends off your computer:** one skill. MCP OAuth Doctor sends unauthenticated requests to the MCP server
  address you give it and to the sign-in metadata addresses that server names. It sends no credentials.
  No other skill opens a network connection.
- **Kept by the author:** nothing. There is no service and no telemetry.

License: Apache-2.0. Source and issues: https://github.com/thapliyalatul19/coding-agent-devtools
