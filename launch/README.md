# Coding Agent Devtools for Claude Code and Codex

Check a hook, review a diff or preview an undo. Choose the question you need answered and start with one tool.

| Tool | What it does | Claude Code command |
| --- | --- | --- |
| <img src="agent-lockfile/icon.png" width="26" alt=""> [Agent Lockfile](agent-lockfile/README.md) | Compare plugins, skills and MCP servers with your last reviewed configuration. | `/agent-lockfile:lock-check` |
| <img src="agent-hooks-test/icon.png" width="26" alt=""> [Agent Hooks Test](agent-hooks-test/README.md) | See why a hook missed an event and test its matcher without running the script. | `/agent-hooks-test:test-hooks` |
| <img src="agent-diff-review/icon.png" width="26" alt=""> [Agent Diff Review](agent-diff-review/README.md) | Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code. | `/agent-diff-review:review-changes` |
| <img src="codex-undo/icon.png" width="26" alt=""> [Codex Undo](codex-undo/README.md) | Preview which project files would change before restoring a local snapshot. | `/codex-undo:undo` |
| <img src="agent-secret-scan/icon.png" width="26" alt=""> [Agent Secret Scan](agent-secret-scan/README.md) | Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them. | `/agent-secret-scan:secret-scan` |
| <img src="mcp-oauth-doctor/icon.png" width="26" alt=""> [MCP OAuth Doctor](mcp-oauth-doctor/README.md) | Find the failing step in MCP OAuth discovery before you try to sign in. | `/mcp-oauth-doctor:mcp-auth-check` |
| <img src="permission-rules-debugger/icon.png" width="26" alt=""> [Permission Rules Debugger](permission-rules-debugger/README.md) | See how today’s Claude Code permission rules would handle a recorded command. | `/permission-rules-debugger:why-prompted` |
| <img src="context-loss-check/icon.png" width="26" alt=""> [Context Loss Check](context-loss-check/README.md) | Compare a Claude Code summary with the original chat and preview missing instructions to paste back. | `/context-loss-check:what-did-compact-drop` |
| <img src="too-many-skills/icon.png" width="26" alt=""> [Too Many Skills](too-many-skills/README.md) | Find skill descriptions Claude Code cannot read and preview repairs before changing files. | `/too-many-skills:optimize` |

 Eight tools use Node.js. Too Many Skills uses Python.

## Installation

Pick one install route for Agent Hooks Test. Both examples require Node.js 22 or later.

**Claude Code plugin** · Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-hooks-test@coding-agent-devtools
```

Start a new Claude Code session and run `/agent-hooks-test:test-hooks`.

**Codex via the shell** · Install the CLI in the environment Codex uses.

```sh
npm install -g agent-hooks-test@0.1.0
```

Run `agent-hooks-test check` in your project shell.

[![The sample hook matches lowercase bash and misses Bash. The check suggests the correct spelling without running the script.](../launch-media/agent-hooks-test/primary.png)](agent-hooks-test/README.md#example)

<details>
<summary>Deployment layout</summary>

Serve the contents of `launch/` at `https://extensions.flowmarshal.ai/coding-agent-devtools/` with a trailing slash for each tool directory. Serve approved files from `launch-media/` at `https://extensions.flowmarshal.ai/launch-media/`, preserving the tool folders. These directories are siblings. From a tool page, `../../launch-media/` resolves to the same location as the social image.

Deploy only the public media referenced by the pages. Exclude original recordings, driver logs and manifests.

</details>

These independent tools have no affiliation with or endorsement from Anthropic (Claude and Claude Code), OpenAI (Codex) or Anysphere (Cursor).

[Release evidence](RC2-REPORT.md)
