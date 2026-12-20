# Changelog

## RC2 final engineering

Help prints the actual selected snapshot folder using the same defaultCacheDir function as snapshot storage, with a privacy warning. Five cases cover the plain default, Windows LOCALAPPDATA, XDG precedence, explicit home and explicit cache. Cursor skills, subagents, commands, hooks, plugins and AGENTS.md changes are proven by native invented lock/check/diff runs; all six kinds were flagged. The real Cursor-only home inventory retained counts only: skill 0, agent 0, command 0, hooks 0, plugin 0, rule 0, MCP 0. Cursor CLI 3.35.4 was present; empty real inventories do not prove live use of each kind.

Runtime versions are unchanged; no publication is implied.

## 0.1.0

- Compare supported Claude Code, Codex and Cursor extension configuration with a reviewable lockfile.
- List inventory, record hashes, check for changes and inspect item-level diffs.
- Review risks such as unpinned MCP launches and high-risk configuration additions.
- Includes a pull-request action and a Claude Code plugin that reports observed lockfile drift.
