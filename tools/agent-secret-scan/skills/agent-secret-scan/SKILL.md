---
name: agent-secret-scan
description: Use when the user asks whether Claude Code, Codex or Cursor saved a password, API key or token in plain text, asks to check .claude/settings.local.json, transcripts or MCP configs for secrets, pasted a secret into the chat and wants it cleaned up, or wants to stop "don't ask again" from saving passwords. Runs the agent-secret-scan CLI, which only reads files unless asked to redact.
---

# Agent Secret Scan

`agent-secret-scan` looks for secrets in the files coding agents write:

- Claude Code: allow/ask/deny rules in `~/.claude/settings.json`, `.claude/settings.json` and
  `.claude/settings.local.json` (where "Yes, and don't ask again" saves the exact command, passwords
  included), transcripts in `~/.claude/projects/`, prompt history, and MCP servers in `~/.claude.json`
  and `.mcp.json`.
- Codex: `~/.codex/config.toml`, saved approval rules in `~/.codex/rules/`, session logs in
  `~/.codex/sessions/`, and `~/.codex/history.jsonl`.
- Cursor: `~/.cursor/mcp.json`, `.cursor/mcp.json`, and the Cursor CLI config if present.

It finds known key formats and passwords typed inside commands (`mysql -p...`, `--password=...`,
`PGPASSWORD=...`, `curl -u user:pw`, `export X_TOKEN=...`). Every value is shown masked.

## Steps

1. Choose the scope with the user first (a full scan of a large history can take many minutes).
   Count what each scope would read; this scans nothing and takes a few seconds:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" --estimate --no-color
   ```

   Ask the user with the AskUserQuestion tool, one option per scope with the real numbers in the
   label ("This project: 120 files, about 5 s" ... "Everything: 25,338 files, 23.8 GB, about 16 min").
   If the user already named a scope, or no menu is possible (headless run), do not ask: use
   `--project-only` and tell the user which wider options exist. Then scan:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" --project-only --no-color
   ```

   Scope options: `--project-only` (this project's transcripts, Claude and Codex), `--days 7`,
   `--days 30`, or none for everything. Other options: `--git-history`
   (also old commits of `.claude/`, `.mcp.json`, `.cursor/`, `.codex/`; runs git), `--all` (low
   confidence too), `--json`. Progress goes to stderr (`--progress off` hides it).

2. Report the summary line and the findings in a few lines. Never print, read or reconstruct a full
   secret, and don't open the listed files to look at the values. Say that each secret must be
   rotated at the service that issued it.

3. If `.claude/settings.local.json` is tracked by git, suggest
   `git rm --cached .claude/settings.local.json` and adding it to `.gitignore`.

4. Only when the user asks to clean up: run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" redact --dry-run --no-color`,
   show the plan, and run it without `--dry-run` after the user agrees. It replaces each value with
   `[REDACTED:kind]`, keeps JSON valid, and leaves a `.bak` copy that the user should delete after
   checking. It skips transcripts written in the last 2 minutes (the current session) and never edits
   MCP configs; for those, suggest an env var reference.

5. For the future: suggest passing secrets through env vars and answering "Yes" (not "Yes, and don't
   ask again") when a command contains a password.
