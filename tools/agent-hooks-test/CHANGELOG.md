# Changelog

## RC2 final engineering

Inspection remains read-only; run/test explicitly execute selected scripts with user permissions. Case-only matcher corrections show a simulated effect without executing scripts. Physical duplicate settings files are deduplicated while provenance and policy scopes remain visible.

Runtime versions are unchanged; no publication is implied.

## 0.1.0

- List, check, match and lint supported Claude Code and Codex hook definitions.
- Run hooks against sample events or test a `hooks.test.json` spec only when requested.
- Report matcher decisions, lint findings, hook results and timeouts.
- Includes a Claude Code plugin with the `/agent-hooks-test:test-hooks` command and skill.
