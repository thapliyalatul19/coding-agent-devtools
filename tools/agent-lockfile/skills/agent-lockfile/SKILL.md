---
name: agent-lockfile
description: Use when the user asks whether their Claude Code skills, plugins, hooks or MCP servers (or Codex and Cursor MCP servers and skills) changed, updated silently, are pinned, or are safe to update; asks to lock, pin or hash agent extensions; asks what a plugin or skill update changed; or when a session-start warning from agent-lockfile says something no longer matches agent-lock.json. Runs the agent-lockfile CLI, which is read-only unless asked to lock or accept.
---

# Agent Lockfile

`agent-lockfile` keeps `agent-lock.json`: a hash and version for every agent extension it can see.

- Project mode (default) reads `.claude/skills`, `.claude/commands`, `.claude/agents`, hooks in
  `.claude/settings.json` and `.claude/hooks/`, plugins and marketplaces declared in
  `.claude/settings.json`, `.mcp.json`, `.codex/config.toml`, `.agents/skills`, `.cursor/mcp.json`
  and `.cursor/rules`. The lockfile is `./agent-lock.json`, meant to be committed.
- `--global` reads `~/.claude` (skills, commands, agents, hooks, installed plugins and
  marketplaces), `~/.claude.json` MCP servers, `~/.codex/config.toml`, `~/.agents/skills` and
  `~/.cursor/mcp.json`. Its lockfile is `~/.config/agent-lockfile/agent-lock.json`.

## Steps

1. See where things stand (read-only):

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" check --no-color        # add --global for home-level items
   ```

   With no lockfile yet, run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" list --no-color` and report what it
   found and which MCP servers are unpinned.

2. For anything new or changed, show what it adds:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" diff --no-color         # or: diff <id> to narrow it
   ```

3. Tell the user, briefly: what changed (with versions), each HIGH/MEDIUM flag with file and line,
   new hooks, new allowed tools, new MCP servers or hosts, unpinned servers, and minimum-age
   failures. Do not call something safe because no pattern matched; the patterns are hints.

4. Only when the user asks:
   - `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" lock` creates the lockfile (`lock --global` for home items).
   - `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" accept <id>` accepts the reviewed items they name. Never use
     `accept --all` unless they ask for exactly that.

Online registry checks and SARIF are deferred; do not pass their old CLI flags. Policy lives in
the lockfile's `policy` block or `agent-lock.config.json`. Global inventory omits unattributed
home skills/agents by default; use `--include-local` only when those files are wanted. A saved
lock retains its inventory choice. Missing bundled dist/cli.js requires building the reviewed
checkout; never substitute a registry download while running this skill.
