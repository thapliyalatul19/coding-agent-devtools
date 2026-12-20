# permission-rules-debugger README claims (pack 939f154, dist 0.1.0, Node v26.15.0, Windows 11)

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 95 tests, 95 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

The installed-version warning remains unchanged and truthful. Claude Code 2.1.295 answered a native print readiness prompt. The exact live --controls-only invocation stopped with exit 3 before any matrix model call: No known user deny matched the finite harmless synthetic control catalog. Isolation is unproven; no model call launched. Consequently 0/151 cases were scored, false-ALLOW is unmeasured, and no version was added to the fully tested list. No host permission rule was changed to force the control to pass.

Primary test: [`test/transcript-evidence.test.mjs`](../test/transcript-evidence.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/permission-rules-debugger:why-prompted`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.
Checked against the README before commits 917f6fa, 4ddb49c and a43661c; every claim marked FALSE here was corrected in those commits.

Method: a scratch fixture built by the pack's own `scripts/fixture.mjs` (81 synthetic calls, 2 settings files); settings were passed only through `--home`/`--cwd`/`--settings`, and the author's real settings were never read. `node --test` (no rebuild): "tests 93 / pass 93 / fail 0".

| # | claim | verdict | evidence |
|---|---|---|---|
| 1 | Replays a tool call against settings allow/deny rules and shows the deciding rule | TRUE | `check "git push origin main"` -> "Prediction: DENY ... rule: Bash(git push *) (deny, extra settings: ...rules.json)". |
| 2 | `npx permission-rules-debugger@0.1.0 check "npm test"` style command | TRUE (cli) / npx CANNOT-VERIFY | `node dist/cli.js check "npm test"` -> "Prediction: ALLOW ... rule: Bash(npm test *)". `--version` = 0.1.0; package not published, npx not run. |
| 3 | Runs locally, changes nothing by default | TRUE | fx tree stayed 3 files across `report`, `blocked`, `lint`, `rules`, `check`, `test-rule`; no settings written. |
| 4 | Listed commands: report, blocked, check "npm run build && npm test", check "PowerShell(gci .)", test-rule "Bash(npm test *)", lint, rules --explain | TRUE | All ran rc=0 (examples below). `check "npm run build && npm test"` -> "REQ ... 1 of 2 parts of this compound command have no allow rule / not covered: npm run build". |
| 5 | Node 22+, zero runtime deps | TRUE (declared) | package.json devDependencies only; ran on 26. |
| 6 | `--json`, `--markdown`, `--no-color`/`NO_COLOR`, `--cwd`, `--days`, `--all-projects` | TRUE (exist) | `--json` printed `{ "version":"0.1.0","project":... }`, `--markdown` printed indented preformatted block; all in `--help`. `--days`/`--all-projects` accepted; fixture timestamps are "now" so filtering effect not demonstrated (CANNOT-VERIFY for effect). |
| 7 | Progress and compatibility warnings go to stderr | TRUE | "Claude Code 2.1.295 is untested by this implementation; live-tested versions: none." and "Reading transcripts: ..." appear on stderr stream (2>&1 needed to see them). Oddity: progress line says "Reading transcripts: 0 files, 0 entries" although 1 file/81 calls are then reported. |
| 8 | `check` never executes the supplied call | TRUE | a `touch` command passed to `check` -> REQ, no file created. |
| 9 | Predicts ALLOW, REQ, DENY, AUTO_DENY, UNAVAILABLE or UNKNOWN | PARTIAL | Seen: ALLOW, REQ, DENY, UNKNOWN (PowerShell), AUTO_DENY (`check "Edit(a.ts)" --mode plan` / dontAsk). UNAVAILABLE never produced: CANNOT-VERIFY. |
| 10 | Auto-classifier not predicted | TRUE | `--mode auto` -> "Prediction: UNKNOWN  auto classifier outcomes are recorded, never predicted". |
| 11 | PowerShell aliases normalized | TRUE | `check "PowerShell(gci .)"` -> "not covered: Get-ChildItem ." |
| 12 | PowerShell dynamic invocation, interpolation, script blocks are UNKNOWN | TRUE | `Get-ChildItem "$x"`, `gci \| % { $_.Name }`, `& $cmd`, `iex "ls"` -> "UNKNOWN PowerShell script block, invocation, expansion or incomplete expression: not analysed further". (Plain `PowerShell(Get-ChildItem .)` is also UNKNOWN: "PowerShell default classification has not been established by live conformance".) |
| 13 | Plan-mode results documented, not measured | CANNOT-VERIFY | Plan mode gives ALLOW/AUTO_DENY predictions; "documented" not checked. |
| 14 | `report` four categories: approval decisions unknown; refusals by evidence kind; current-rule replay; unknown historical context, auto/bypass excluded | TRUE | Output: "Observed approval events: unknown ...", "Observed refusal evidence: 4 user rejection; 1 unknown refusal.", "What this rule would allow today: 55 of 81 eligible calls would prompt under your current rules. Today's settings are not assumed to be historical settings.", "Unknown historical context: ... Excluded from this replay: 0 auto/bypass calls." |
| 15 | `blocked` groups deny/unattended-refusal/user-rejection/hook/execution-error evidence; does not invent a deciding rule; counts unknown shapes, malformed lines, unreadable files, duplicates | PARTIAL | `blocked` -> "4 user rejection; rule not recorded / 1 unknown refusal; rule not recorded / Coverage: 0 unknown entries; 1 malformed lines; 0 unreadable files." Other kinds (hook, unattended, deny) not in fixture: CANNOT-VERIFY. |
| 16 | `test-rule` separates newly covered, already allowed, still blocked, remaining, unknown | TRUE | `test-rule "Bash(npm test *)"` -> "What this rule would allow today: 14 newly covered; 25 already allowed; 2 still blocked by higher rules; 40 still refused or needs approval; 0 unknown." |
| 17 | `rules --explain` shows sources and path anchors; deny > ask > allow | TRUE | "deny (1) checked first ... source: ...; path anchor: ...; precedence: deny > ask > allow". |
| 18 | Physical settings files and extra directories deduplicated | CANNOT-VERIFY | Not constructed (a guard blocks passing a project settings path as `--settings`). |
| 19 | No command edits settings | TRUE | None did. |
| 20 | Rule-assessment table (families and Lower/Conditional/Review/High) | PARTIAL | Observed in output: npm test "high risk", git add+commit "review", curl "high risk", rm "high risk", `Edit(src/)` "low risk", mcp read "low risk". Table rows for pwd/echo/ls/sed/find/xargs etc. not exercised. Note `git status`/`git log`/`git diff` "Conditional" vs output not checked. |
| 21 | Broad interpreter/package-runner and protected-folder suggestions suppressed; explicit `test-rule` rules still evaluated and linted | PARTIAL | `Bash(npx:*)` was flagged "HIGH  ... downloads and runs any package" by `lint`; "Candidate rules" list excluded npm test/npx/rm/curl/git. Protected-folder case not exercised. |
| 22 | Caching opt-in and writes local files; `--cache-dir`; `cache clear --cache-dir` | TRUE | After `report --cache-dir cache`: one file `prd-aggregate-ea77...json`. `cache clear` -> "Removed 1 aggregate cache files." and a foreign `foreign.txt` remained. |
| 23 | Cache stores outcomes, counts, labels, file metadata and digests; no raw inputs or commands | TRUE | Cache JSON has `"size","mtime","inode","digest"` and `"input":{}`; grep for "npm test", "api.example", "rm -rf", "src/orders" -> 0 matches. |
| 24 | Cached reports omit argument/path detail and proposed rules | TRUE | Cached run shows "e.g. [command text not cached]" and "aggregate cache omits arguments, paths and proposed rules; rerun without --cache-dir for detail"; no Candidate-rules block. |
| 25 | Appends resume after the saved complete line; changed prefix/truncation/parser/option changes invalidate; clear removes older schema | CANNOT-VERIFY | Not exercised. |
| 26 | `report --bundle ./diagnostics.json` writes a counts-only bundle without prompt text, commands, paths, rule text or secrets; default writes no cache | TRUE | bundle.json keys: schema, version, sessions, toolCalls, counterfactualCalls, needsApproval, observed{...counts}; grep for "npm", "secret", "shop-api" -> 0. Default report created no cache. |
| 27 | `npm run conformance -- --offline --records ...`; missing records fail | TRUE | `conformance --offline --records <nonexistent>` -> "Cannot read conformance records." rc=2. A valid records file not available: pass path CANNOT-VERIFY. |
| 28 | Live mode needs explicit consent, prints budget (max 199 calls); `--quota-file` stops at >80 percent or unreadable | PARTIAL | `conformance --live --out X` without flag -> "Live conformance spends Claude quota. Add --yes-i-know-this-costs to authorize calls." rc=2. Source: `Math.min(199, ...)` and `fiveHourPct ... > 80` quota check. Live runs not executed (cost). |
| 29 | Runner plans 151 synthetic cases across files, shell forms, PowerShell, local MCP, subagents, settings sources, hooks and six modes | TRUE | `planCases().length` = 151; modes: default, acceptEdits, plan, dontAsk, auto, bypassPermissions; tools include Write, Read, NotebookEdit, Bash, PowerShell, Agent, mcp__echo__ping, WebFetch. |
| 30 | Two additional isolation cases; `--controls-only` runs default-mode check + the two | PARTIAL | `--controls-only` is in `--help` as "run only the three isolation checks"; flag is consistent (1+2=3) but live run not executed. |
| 31 | Matrix has not yet been exercised live; CLI warns when live-tested version set is empty | TRUE | stderr "Claude Code 2.1.295 is untested by this implementation; live-tested versions: none." |
| 32 | Plugin: skill and `/why-prompted` run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" $ARGUMENTS --no-color`; no fetch at run time | TRUE | commands/why-prompted.md contains exactly that line; allowed-tools `Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *)`. |
| 33 | "See `INSTALL-HERE.md`" for local plugin install | FALSE (file absent) | README sentence: "Build a local checkout with `npm ci` and `npm run build` before installing it. See `INSTALL-HERE.md`." No INSTALL-HERE.md in the tool folder or pack (excluded at import). |
| 34 | "The intended public marketplace is `<account>/permission-rules-debugger`" (README names the pack's GitHub account) | CANNOT-VERIFY | Not published; no external check. `claude plugin validate .` passes but warns "This README has no line that installs "permission-rules-debugger" from a marketplace ... a marketplace install line" (validator finding, not a README claim). |
| 35 | "Local results and unresolved release gates are retained in the private hardening report" | CANNOT-VERIFY | Private file not in pack. |
| 36 | Development commands: `npm ci`, `npm test`, `npm run demo`, `npm pack --dry-run`, `claude plugin validate .`, `claude plugin validate .claude-plugin/plugin.json` | PARTIAL | `claude plugin validate .` -> "Validation passed" (with the README warning above). Others not run (they rebuild dist) except tests via `node --test` (93/93). |
| 37 | `npm run demo` prints an invented project; `docs/demo.svg` and `docs/demo.txt` exist; demo does not read real sessions | TRUE | files exist; `scripts/demo.mjs` builds its own fixture in a temp dir. Demo not re-run (needs build). |
| 38 | Answers: no network by default; supports Claude Code settings/JSONL only; "Does not change settings or execute my check command" | PARTIAL | No-change/no-execute TRUE (see 3, 8). Network: CANNOT-VERIFY (no capture). |
| 39 | "Alongside `claude-permission-doctor`, this tool separates observed transcript evidence from replay ..." (comparison) | CANNOT-VERIFY | External tool, not checked. |
| 40 | CI configured for Node 22/24 on Windows, macOS, Linux | CANNOT-VERIFY | Not read in detail (workflow file present). |
| 41 | `--mode` options default, acceptEdits, plan, dontAsk, bypassPermissions; auto not predicted | TRUE | `--mode bypassPermissions`: Edit -> ALLOW; plan/dontAsk Edit -> AUTO_DENY; acceptEdits Edit -> ALLOW. (README body does not list `--mode`; only `--help` does.) |

## FALSE claims for the repair author
1. Sentence: "Build a local checkout with `npm ci` and `npm run build` before installing it. See `INSTALL-HERE.md`." Truth: INSTALL-HERE.md is not shipped in the folder or pack. Remove the reference or replace with the pack route.

## Observations (not claims)
- `check` joins extra words into the call; unquoted args with spaces (e.g. a `--home` path) are swallowed into extra "calls" (each printed as its own REQ block). Quote the call.
- README never mentions `--mode`, `--settings`, `--limit`, `--home`; they exist in `--help`.

Install route `claude plugin install permission-rules-debugger@coding-agent-devtools`: NOT named in this README.

## Still in README
None. The single FALSE row (claim 33, the reference to `INSTALL-HERE.md`) no longer appears in the current README (working tree on top of pack fc3771d); the plugin section now reads "Build a local checkout with `npm ci` and `npm run build` before installing it." with no file reference.
Note (not FALSE): claim 35, "Local results and unresolved release gates are retained in the private hardening report", is still in the README and remains CANNOT-VERIFY because that report is not public.
Note: claim 31's warning is still emitted and is now explained in the README as a named residual (see REAL-RUN.md).
