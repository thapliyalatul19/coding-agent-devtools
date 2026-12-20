# Compatibility: what has actually been tested

## Current RC2 candidate

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. The [RC2 report](launch/RC2-REPORT.md) supersedes older release-readiness implications below. Current Windows run: **704 tests, 700 passed, 4 skipped, 0 failed**, all nine suites exited 0. All eight canonical Node rebuilds match committed dist. Node v26.15.0 / Python 3.13.17; this is synthetic local validation, not final cross-platform CI.

D17 focused Ubuntu/Node v24.22.1: **20/20**, including a file-symlink case that Windows cannot create with the available privilege. macOS confirmation remains pending.

CI run URL: TO BE FILLED BY LANE

CI result: TO BE FILLED BY LANE

Actual Claude Code 2.1.295 local plugin inventory listed all nine namespaced commands (and Too Many Skills run). This proves client registration, not a public marketplace install or a full interactive dialogue. Installed Diff Review 0.1.0 in VS Code 1.151.1 passed file/hunk Keep/Undo and repeat-visibility checks. The final release VSIX is agent-diff-review-0.1.0-rc2-final.vsix; its post-docs installed walk and SHA256 are in the final engineering hand-back. Store publication remains Pending submission.

All public distribution remains Scheduled for launch day or Pending submission. Too Many Skills is Python-only at the package level: no package.json, no npm package. Cursor six-kind coverage, actual help-cache paths and command/file fact handling are now locally verified. The manual Context Loss Check hook lifecycle is blocked on Claude 2.1.295 event ordering and absent persisted boundary identity. Permission Rules Debugger controls stop before model calls because no existing user deny matches the harmless witness catalog; its warning and full-tested list remain unchanged.

## Earlier compatibility record (historical)

The following table and source footnotes describe earlier observations, not the final candidate's CI result. Do not promote them to new platform/version coverage. In particular, old npm wording does not make Too Many Skills an npm package, and old source-only Cursor claims do not replace the final six-kind fixture evidence.

"tested" here means a real run is recorded in the tool's own `listing-evidence/` folder (`CLAIMS.md` or `REAL-RUN.md`) and the footnote names where. `CI only` means automated tests in CI and no live agent run. `partial` quotes the limit. `not tested` means no source shows it. `n/a` means the tool does not claim it. Evidence files are under `tools/<tool>/listing-evidence/`; "row N" is the claim number in that tool's `CLAIMS.md`.

| Tool | Claude Code | Codex | Cursor | VS Code | OS: Windows / macOS / Linux | Install: plugin marketplace / built checkout / npm |
| --- | --- | --- | --- | --- | --- | --- |
| agent-lockfile | tested [5] | tested [5] | partial [5] | n/a | tested [2] / CI only [1] / CI only [1] | not tested [3] / tested [2] / not published [4] |
| agent-hooks-test | tested [6] | partial [6] | n/a [6] | n/a | tested [2] / CI only [1] / CI only [1] | partial [6] / tested [2] / not published [4] |
| agent-diff-review | partial [7] | not tested [7] | n/a | partial [7] | tested [2] / CI only [1] / CI only [1] | not tested [3] / tested [2] / not published [4] |
| codex-undo | partial [8] | partial [8] | n/a | n/a | tested [2] / CI only [1] / CI only [1] | not tested [3] / tested [2] / not published [4] |
| agent-secret-scan | tested [9] | tested [9] | partial [9] | n/a | tested [2] / CI only [1] / CI only [1] | not tested [3] / tested [2] / not published [4] |
| mcp-oauth-doctor | not tested [11] | n/a [11] | n/a [11] | n/a | tested [2] / CI only [1] / CI only [1] | not tested [3] / tested [2] / not published [4] |
| permission-rules-debugger | tested [12] | n/a [12] | n/a [12] | n/a | tested [2] / CI only [1] / CI only [1] | not tested [3] / tested [2] / not published [4] |
| context-loss-check | tested [10] | n/a [10] | n/a [10] | n/a | tested [2] / CI only [1] / CI only [1] | not tested [3] / tested [2] / not published [4] |
| too-many-skills | tested [13] | n/a [13] | n/a [13] | n/a | tested [13] / not tested [13] / not tested [13] | not tested [3] / tested [13] / not published [4] |

"Built checkout" is `node dist/cli.js` for the eight Node tools and `python too-many-skills.py` for too-many-skills.

## Footnotes

1. CI. `REAL-RUN.md` of agent-lockfile, agent-hooks-test, agent-diff-review, codex-undo, agent-secret-scan, mcp-oauth-doctor and context-loss-check all say: "CI: 18 of 18 jobs green on Windows, macOS and Linux with Node 22 and Node 24 (the run also carries a few Python jobs), and the CI also checks that a fresh build equals the committed dist." permission-rules-debugger `REAL-RUN.md` says "CI passes 18 of 18 on Windows, macOS and Linux, each with Node 22 and Node 24." No source gives a run id or version. Automated tests are not a live run on that OS.
2. Windows and checkout. The first lines of each Node tool's `CLAIMS.md` give "build 0.1.0, Node v26.15.0, Windows 11" (permission-rules-debugger: "pack 939f154, dist 0.1.0, Node v26.15.0, Windows 11"). The committed `dist/cli.js` was run as-is. Node 22 and 24 were not run by hand; they are CI only.
3. Plugin marketplace route. The `CLAIMS.md` rows say the install was not run: agent-lockfile row 25 ("Install not run"), agent-secret-scan row 12, codex-undo row 14 ("Install itself not run"), context-loss-check row 35 ("Not installed"), mcp-oauth-doctor row 27 ("Repo not published: CANNOT-VERIFY"), permission-rules-debugger rows 34 and 36. `claude plugin validate .` passed for context-loss-check (row 33), mcp-oauth-doctor (row 27) and permission-rules-debugger (row 36); validation is not an install. agent-diff-review has no row for the plugin install.
4. npm. No source shows any of the nine on npm. permission-rules-debugger `README.md` line 19: "Not on npm yet." The `npx` rows in the `CLAIMS.md` files are CANNOT-VERIFY ("Unreleased").
5. agent-lockfile. `REAL-RUN.md`: read the author's own Claude Code and Codex folders, read-only; "the Claude Code (61) and Codex (3) results were byte-identical before and after the Cursor change". Limit: `CLAIMS.md` header says project `.claude` discovery (skills, commands, agents, plugins) was not exercised, "CANNOT-VERIFY here". Cursor: `REAL-RUN.md` shows scratch runs on 12-19 (synthetic project, scratch home) and "Cursor is installed but nothing of these kinds is configured, so 0 Cursor items were found and 0 were expected". No Claude Code or Codex version is given.
6. agent-hooks-test. `REAL-RUN.md`: "54 real hooks examined" from the author's own Claude Code and Codex hook settings, read-only. `CLAIMS.md` row 34: "A separate live slash-command walk of `/agent-hooks-test:test-hooks check` passed", with no agent version and "Install not run (would change the user's Claude settings)", so the marketplace cell is partial. Codex: `REAL-RUN.md` residual "The Codex hook states 'trusted' and 'changed since trusted' were not exercised against a real Codex install", and `README.md` line 302 "live Codex hook firing was not run for this release candidate". Cursor: `README.md` line 302 says the tool does not read Cursor's hooks.
7. agent-diff-review. Claude Code and Codex: the CLI (`baseline`, `status`, `diff`, `list`, `where`, `install-hooks` preview) ran on scratch projects (`CLAIMS.md` rows 17, 30); the preview "created no file" (row 13). No live agent session fed it. Row 14: "the validation walk says 'Codex needs /hooks trust, not done'", so Codex is not tested. VS Code: `REAL-RUN.md` "an independent validation walk of the packaged extension (a built .vsix whose dist matched the committed dist)"; `CLAIMS.md` rows 1, 4 and 8 say the editor UI was not driven in the claims run, and the Ctrl+Z recovery "was not proven in the editor UI". No VS Code version beyond the declared `^1.106.0` (row 5).
8. codex-undo. `REAL-RUN.md`: "a real restore was byte-identical to the original." `CLAIMS.md` header limit: "hooks were driven by hand-fed JSON on stdin, not by a live Claude Code or Codex session"; row 2 "A live shell-command session was not run"; row 15 `install-codex` preview ran against scratch Codex homes only.
9. agent-secret-scan. `REAL-RUN.md`: the author's own Claude Code and Codex folders, "25,338 files (23.78 GB) scanned, 1,036 findings". Limits in `CLAIMS.md`: the project file `.claude/settings.local.json` could not be created, so project-level Claude files were not exercised (rows 15, 19); hooks were fed JSON by hand, not run live (rows 13, 14). Cursor: only scratch fixtures (rows 21, 22: `.cursor/mcp.json` found; `.vscode/mcp.json`, Claude Desktop and Windsurf are CANNOT-VERIFY).
10. context-loss-check. `REAL-RUN.md`: "51 real compactions from the author's own Claude Code sessions, read-only", usable 51 of 51. Limits: retention accuracy "is still not measured"; `CLAIMS.md` row 31 real PostCompact/SessionStart hook lifecycle "CANNOT-VERIFY" (the shipped `hooks/hooks.json` registers nothing, row 28). The tool reads Claude Code transcripts only (row 1), so Codex and Cursor are n/a.
11. mcp-oauth-doctor. The tool checks MCP server URLs and talks to no coding agent. `REAL-RUN.md`: eight public MCP server hosts, unauthenticated, read-only. The `/mcp-auth-check` command and skill were not run in a live Claude Code session (row 27 checks the command text only), so Claude Code is not tested. Codex, Cursor and VS Code are n/a: nothing in the README claims them.
12. permission-rules-debugger. `REAL-RUN.md`: ten reference cases run once each in interactive Claude Code 2.1.295 and 2.1.353 (model claude-haiku-5-5, default mode); "matched 9 of 9 scored cases on both versions"; the tenth is reported unknown and not scored. Limit: "The full 151-case matrix has not run live." `README.md` line 122: "No Codex or Cursor permission-diagnosis claim."
13. too-many-skills. `REAL-RUN.md` line 4: 40 pinned public skills, v0.2.2, `claude-haiku-5-5`, Claude Code 2.1.295, Windows 11, measured 2026-12-19. Limits there: "One run, one model, one machine." The README says "On macOS and Linux use `python3` if `python` is not found" but no source records a run on either, and no CI line is given for this tool. The tool is Python; no sources claim Codex, Cursor or VS Code.

## How to report a result

If you ran one of these tools on an agent, editor or OS that shows `not tested` or `CI only`, open an issue in this repository and give the tool, version, agent and its version, OS, the exact command and what happened. Security problems go through [SECURITY.md](SECURITY.md) instead. Issues and pull requests are welcome (see [CONTRIBUTING.md](CONTRIBUTING.md)).
