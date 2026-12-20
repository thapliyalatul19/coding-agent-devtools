# Agent Lockfile: what was run on real data

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 64 tests, 63 passed, 1 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Help prints the actual selected snapshot folder using the same defaultCacheDir function as snapshot storage, with a privacy warning. Five cases cover the plain default, Windows LOCALAPPDATA, XDG precedence, explicit home and explicit cache. Cursor skills, subagents, commands, hooks, plugins and AGENTS.md changes are proven by native invented lock/check/diff runs; all six kinds were flagged. The real Cursor-only home inventory retained counts only: skill 0, agent 0, command 0, hooks 0, plugin 0, rule 0, MCP 0. Cursor CLI 3.35.4 was present; empty real inventories do not prove live use of each kind.

Primary test: [`test/help-cache.test.mjs`](../test/help-cache.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/agent-lockfile:lock-check`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

## Real-data run
- Source: the author's own Claude Code and Codex folders, read-only, with no writes.
- Result: 64 of 173 real inventory entries read in the checked run.
- Cursor support = it reads Cursor MCP servers (`.cursor/mcp.json`), project rules (`.cursor/rules`), skills, subagents, commands, hooks (`hooks.json`), the project `AGENTS.md` and plugins (`.cursor-plugin/plugin.json` under `~/.cursor/plugins`), in the project and the home folder. Scratch runs on 12-19 (synthetic project, scratch home): `list` showed every kind; after one edit per kind, `check` exited 1 naming each changed item and `diff` showed it; two plugins with the same name got separate ids that stayed the same between runs. Real run on the author's machine: Cursor is installed but nothing of these kinds is configured, so 0 Cursor items were found and 0 were expected; the Claude Code (61) and Codex (3) results were byte-identical before and after the Cursor change.

## First output
- 76 ms for `list`, measured piped (not a terminal) on Windows. Slow runs print one stderr progress line; the median on a real home folder was 1579 ms.

## Continuous integration
- CI: 18 of 18 jobs green on Windows, macOS and Linux with Node 22 and Node 24 (the run also carries a few Python jobs), and the CI also checks that a fresh build equals the committed dist.

## Named residuals
- Not read for Cursor, on purpose: `~/.cursor/skills-cursor` (Cursor's own bundled skills) and `~/.cursor/projects/*/mcps` (stubs Cursor manages). `~/.agents/skills` is counted once, as Codex skills.
