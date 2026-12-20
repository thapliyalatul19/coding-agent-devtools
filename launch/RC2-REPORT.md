# RC2 release evidence and launch handoff

This report describes the implemented product at **655c768797cc7a69564ca46132d7e44ccfe173ba**. It is evidence for launch-copy reconciliation, not publication approval. All examples and captures described below use invented data. Round 4 completes the authorized code/test items before this single documentation commit. F4/F5 live attempts and their exact blockers are retained.

## A. Final release identification

| Field | Value |
|---|---|
| Repository | `thapliyalatul19/coding-agent-devtools` |
| Branch | `rc2-1219` |
| Final product commit SHA | `655c768797cc7a69564ca46132d7e44ccfe173ba` |
| Rewritten base | `3a8ae78b751f8cf53c2a42fd09ee3b2537f8ea67` |
| Tier-1 tag (unchanged during rounds 3–4) | `1a6c98324a30e887ed5619e07579313e038c80b9` |
| Report commit | Separate Markdown-only commit after the product SHA; exact SHA is in the engineering hand-back. |
| Candidate for copy/recordings | Final local code candidate; F4/F5 live gates have exact blockers below. Lane re-check, CI and captures remain lane-owned. |
| CI run URL | [CI runs on main in this repository](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml?query=branch%3Amain) |
| CI result | 19 of 19 jobs green (Ubuntu, Windows and macOS) on 3211569, which carries both fixes below. Run 50668671239 and every earlier run ran in the private development repository; those runs are not public. The public CI run for the release commit is at the link above. |
| Release blockers | Lane review/CI and final captures; launch-day publication. F4 manual lifecycle and F5 full matrix are blocked on the measured native contracts below. macOS confirmation belongs to CI. |

Use the full product SHA above for every product/source/test release reference. Relative documentation links refer to this report revision, including the completed-work backlog. The report commit does not change runtime behavior. Nothing is published through a public package or editor store yet. Status must not be inferred from an install command or a repository URL.

### Changes after this report (2026-12-20): release head is now 8ff436f

Recording the RC2 replacement videos found two defects. Both are fixed on `rc2-1219`. **The release head is now `8ff436fc46a21ab517a0c2c1a7c653f21d9c00a2`.** Use it for every release reference from here on. The rest of this report still describes 655c768, and nothing else changed.

| Commit | Tool | What changed | Who sees it | CI |
|---|---|---|---|---|
| `09fdd96bbea19c62f471660c6d3bc69e5a16fbcf` | agent-secret-scan | The recovery folder is kept private without taking ownership of it. Before this, guided apply with backups on exited 2 ("Cannot read or write the selected files or Git index") when `--home` was outside the user profile. 3 files, one new test (`test/private-directory.test.mjs`). | Users whose home folder is outside their Windows profile. No screen text changed. | run 50668671239 (private development repository, not public), 19 of 19 green |
| `8ff436fc46a21ab517a0c2c1a7c653f21d9c00a2` | mcp-oauth-doctor | `npm run demo` expected exit 1 for a root-slash issuer that the tool now accepts. The demo uses a non-root issuer slash mismatch instead. Demo script and demo docs only; the CLI is unchanged. | Anyone running the demo. | run 50668671239 (private development repository, not public), 19 of 19 green |

The RC2 replacement recordings are on branch `media-rc2-1219` under `launch-media/`, one commit per tool, each with a `MANIFEST-<tool>.json` that names the product commit it was recorded at.
### Versions and local validation

All eight Node tools declare Node >=22. Too Many Skills declares Python >=3.9 and uses Claude Code >=2.1.295 for its agent integration. Diff Review declares VS Code ^1.106.0.

| Tool | Version | Tests | Passed | Skipped | Failed |
|---|---|---:|---:|---:|---:|
| agent-secret-scan | 0.1.0 | 88 | 87 | 1 | 0 |
| agent-diff-review | 0.1.0 | 62 | 62 | 0 | 0 |
| codex-undo | 0.1.0 | 71 | 69 | 2 | 0 |
| too-many-skills | 0.2.2 | 94 | 94 | 0 | 0 |
| agent-hooks-test | 0.1.0 | 74 | 74 | 0 | 0 |
| agent-lockfile | 0.1.0 | 64 | 63 | 1 | 0 |
| mcp-oauth-doctor | 0.1.0 | 81 | 81 | 0 | 0 |
| permission-rules-debugger | 0.1.0 | 95 | 95 | 0 | 0 |
| context-loss-check | 0.1.0 | 75 | 75 | 0 | 0 |

Product-commit result: **704 tests, 700 passed, 4 skipped, 0 failed**, all nine suites exited 0 on Windows with Node v26.15.0 / Python 3.13.17. Eight canonical rebuilds left committed dist unchanged. Three skips predate D17; the fourth is a Windows file-symlink privilege limit. Ubuntu/Node v24.22.1 ran the focused guided suite **20/20**, including that file-symlink refusal. This is not a macOS pass. The old compiled artifact fails the new linked-ancestor positive test with the original refusal; the new artifact passes.

Evidence types below: **fixture** = automated synthetic inputs, including real subprocess hooks; **live client** = actual client registration or recorded agent behavior; **installed VSIX** = real VS Code host loading the installed package; **source audit** = inspection only. These are not interchangeable.

The two source request documents and recording audit were read from the preserved launch-draft reference. Launch drafts were not edited. Every requested engineering item is mapped below; repeated requests in the usability review have separate U rows. The final-round owner order supersedes the earlier 0.2.0 deferrals. Completed items and exact live blockers are separated below. A package's source existing is not evidence that its client integration or publication was verified.

## B. Implementation and verification matrix

Final status vocabulary: **Built and verified**, **blocked: native lifecycle**, **blocked: isolation control**, **rejected**, **lane: after CI**, **launch pages**. Verification is limited to the named instrument and result. No item is marked verified solely because code exists.

| Tool | Requested change | Status | Actual behavior | Acceptance test | Actual result | Evidence at product commit | Remaining limitations |
|---|---|---|---|---|---|---|---|
| Secret Scan | H-SS1: carry project/date/personal-file scope from scan through preview and apply | Built and verified | Guided staged/project-files exclude home files; log selects one explicit file. Legacy scope flags are preserved. | RC2 scope; CLI project-only/days/no-home tests | Project B and personal settings unchanged; older/unrelated transcript excluded | [tools/agent-secret-scan/test/rc2.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2.test.mjs) | Default legacy scan is broader than guided project-files; do not call every scan project-only. |
| Secret Scan | H-SS2: exact paths/counts, individual exclusion, stale/new-path protection | Built and verified | Preview prints edits and fingerprint; exclusions require a new preview; missing consent refuses. | RC2 guided stale/cancel/exclude; D11 edit-during-apply | Refusals preserve bytes; exact changed file gets a next step | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | Fingerprint approval is mandatory; not a filesystem sandbox or race-free guarantee. |
| Secret Scan | H-SS3: combined two-project/date/unreadable-header scenario | Built and verified | Same --project-only --days 7 scope through scan, redact --dry-run and redact; unreadable headers explicitly reported skipped. | F6 combined fixture | Project A recent files changed with backups; B, old transcript and unreadable file byte-identical | [tools/agent-secret-scan/test/combined-scope.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/combined-scope.test.mjs) | This proves the legacy transcript/date flow; guided staged/log/project-files cleanup remains a distinct workflow. |
| Secret Scan | H-SS4: default private per-run recovery outside project | Built and verified | Guided apply creates a per-run manifest and exact copies, outside the selected project. | RC2 private recovery; D17 linked root/home test | Windows ACL read-back and Linux mode checks pass; linked-root restore/delete exit 0 | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | Legacy redact retains numbered adjacent backups; neither mode changes Git settings. |
| Secret Scan | H-SS5: pair old/new backup names; identify copy after failed write | Built and verified | Adjacent .bak/.bak.1 copies are not overwritten; failed writes retain and name recovery copies. | RC2 failed-write; D3 injected one-of-three write failure | Two successful replacements reported; failed file and its .bak named | [tools/agent-secret-scan/test/rc2.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2.test.mjs) | Backup existence is not proof it is safe to share. |
| Secret Scan | H-SS6: Keep for now / Restore original / Delete this backup; exact verified deletion | Built and verified | Recovery IDs address manifest entries; preview precedes --yes; changed copies/later edits refuse. | Two runs, changed backup, later edit, cancel, restore/delete tests | Unrelated copies and later edits preserved; only selected verified copy deleted | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | No wildcard deletion; restore cannot silently overwrite later work. |
| Secret Scan | H-SS7: separate skipped backups from findings; no clean headline while copies remain | Built and verified | Human headline explains skipped recovery copies; JSON adds skippedBackups with exact paths. | RC2 backup scope + no-backup control | No secrets found absent with backups; original headline retained without backups | [tools/agent-secret-scan/test/rc2.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2.test.mjs) | Exit 0 still follows --fail-on, not backup removal; JSON existing summary fields retained. |
| Secret Scan | H-SS8: scan/preview make no copies; exercise --no-backup separately | Built and verified | Preview is read-only; --no-backup warns and creates no recovery folder. | Guided log/no-backup and stale/cancel/exclude | No recovery directory on preview/cancel; no-backup apply tested | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | No-backup is not the default and must not appear in the replacement cleanup demo. |
| Secret Scan | H-SS9: understandable fixed/skipped/unresolved/manual results; false-positive recovery | Built and verified | Separate result groups; exclusions separate in human output; MCP config left for manual editing. | Guided manual MCP, recovery round trip and failed-write cases | Manual file retained; restored bytes equal original; unresolved write reported | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | Detection is heuristic. A restore test does not measure false-positive rate. |
| Secret Scan | H-SS10: same file set in release cleanup footage | lane: after CI | Capture recipe E1 keeps the original configuration and MCP file throughout, with backups on. | Lane must record initial scan through same-scope rescan | lane: after CI — replacement recording | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | No new footage was made in this docs-only phase. |
| Diff Review | H-DR1: name newly created files in Undo/Undo All; Cancel first; state deletion limitation | Built and verified | Both prompts identify files and say the tool cannot bring a deleted new file back. | RC2 deletion prompts; actual installed Keep/Undo walk | Fixture Cancel preserves bytes; installed file/hunk Keep/Undo passed | [tools/agent-diff-review/test/extension.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/test/extension.test.mjs) | Prompt choice assertions are VS Code API fixtures; marketplace installs are pending. |
| Codex Undo | H-CU1: warn that rollback also removes subsequent human edits; immediate Redo | Built and verified | Warning sits beside path plan; apply saves a safety snapshot and names Redo. | Preview/cancel/apply/redo with manually changed files | Byte-identical redo; preview/cancel do not change project bytes | [tools/codex-undo/test/restore.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/test/restore.test.mjs) | No semantic merge or automatic preservation of later edits; user must copy wanted work first. |
| Too Many Skills | H-TM1: later-edit conflict detection before restore/delete; Cancel or Keep | Built and verified | Names affected paths; Cancel keeps all; Keep preserves changed files and undoes untouched files. | RC2 cancel/keep/restore and CLI cancellation tests | Later bytes retained; untouched file restored; no model call | [tools/too-many-skills/tests/test_rc2.py](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/tests/test_rc2.py) | F7 terminal Cancel now prints only the cancellation summary; real restore failures remain explicit. Exit 1 is unchanged. |
| Too Many Skills | H-TM2: Undo and Done distinct from numbered repairs | Built and verified | Repair 1/2; U Undo, D Done, S Save report. Post-repair prompt accepts U/D, not hidden numeric aliases. | D16 terminal/plugin menu contract and driven menu tests | Order and separate actions pass; terminal Done preserves files | [tools/too-many-skills/tests/test_tune.py](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/tests/test_tune.py) | Plugin question uses four primary choices; Save is offered separately by free text. |
| Hook Tester | H-HT1: read-only inspection versus explicitly running real scripts | Built and verified | check/list/match end Read-only: no hook script was run.; run/test announce full commands and permissions. | Marker-hook tests; D4 announcement observation | Inspection leaves marker absent; path observed before execution; explicit run creates marker | [tools/agent-hooks-test/test/rc2.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/test/rc2.test.mjs) | run/test really execute user code, including with sample input; not a sandbox. |
| Agent Lockfile | H-AL1: repeat cache/commit guidance after accept; explain no snapshots | Built and verified | Accept names lockfile and private cache; --no-snapshot explains hash-only comparison and saves no new text copies. | RC2 accept with and without snapshots | Guidance present; no new text snapshot under no-snapshot | [tools/agent-lockfile/test/lockfile.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/test/lockfile.test.mjs) | F1 now prints the actual cache path from the shared snapshot-location function; JSON output is unchanged. |
| MCP OAuth Doctor | H-OA1: credential URL refusal before requests; no value in errors; clean public example | Built and verified | Whole decoded credential names in query/fragment and credential-like values refuse; output strips query/fragment. | Counting-server D7/D8 cases and clean-server control | 89 refusal forms make zero requests; benign design/assignment/tokens_page reach server | [tools/mcp-oauth-doctor/test/rc2.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/test/rc2.test.mjs) | Public discovery does not prove login or end-to-end authorization. |
| Permission Rules Debugger | H-PR1: current-rule wording; rejected examples first; unknown history separate | Built and verified | What this rule would allow today labels replay; rejected calls precede unknown historical decisions. | report and transcript-evidence RC2 tests | Rejected examples remain rejected evidence, never relabelled historical approvals | [tools/permission-rules-debugger/test/report.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/test/report.test.mjs) | Replay is not native enforcement equivalence; full 151-case live matrix remains unrun. |
| Context Loss Check | H-CL1: check command/file facts and distinguish empty extraction from no compaction | Built and verified | Command/file observations are scored; only truly empty fact sets get the note. | F3 RED/GREEN and old/new compiled fixture comparison | 2 observation-only items scored; usable fixture compactions 3/5 to 4/5; 20 old facts retain old field values | [tools/context-loss-check/test/fact-observations.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/test/fact-observations.test.mjs) | Heuristic retention only; lane re-scores its 51 private real compactions. |
| Context Loss Check | H-CL2: privacy notice before raw reports/previews | Built and verified | Privacy: this report can contain conversation text and local paths. Review it before sharing. | RC2 selected-chat/list/JSON/preview CLI tests | Notice emitted before raw output; JSON remains parseable on stdout | [tools/context-loss-check/test/cli.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/test/cli.test.mjs) | Ordinary reports are not redacted diagnostic bundles; preview applies bounded redaction. |
| All Node tools | H-G1: usable plugin/checkout hints, exact npm identities and stable machine output | Built and verified | Namespaced plugin commands and built-checkout examples accompany intended npm commands. | Eight package manifests; actual client command inventory; round-1 compatibility checks | Eight name/version pairs confirmed; slash inventory captured on client 2.1.295 | [README.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/README.md) | npm/public marketplace publication is pending; local registration is not public-install proof. |
| All tools | H-G2: synthetic release inputs and refreshed changed screens | lane: after CI | Fixtures are synthetic; E lists changed assets and reproduction recipes. | Existing tests plus lane recording audit | Current behavior proven where stated; replacement assets not yet captured | [COMPATIBILITY.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) | All final-RC2 capture certification remains pending with the lane. |
| Secret Scan | U-SS1: Choose commit / log / project-files and disclose included files | Built and verified | Check what I'm about to commit; Check a log I want to share; Project files only. | Guided staged/log/project tests | Scope fixture checks pass | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | Model-rendered plugin menu not separately walked end to end. |
| Secret Scan | U-SS2: Affected rule/line, masked value and file-specific action first | Built and verified | Grouped findings name file/rule and masked snippet; unsupported edits become needs manual edit. | CLI locations/masks and manual-MCP tests | Location fields and masking pass | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | No guarantee that heuristics find every credential. |
| Secret Scan | U-SS3: Prepare/exclude/approve once and recheck automatically | Built and verified | Fingerprint gates apply; same selected files rescanned after writing. | Guided stale/exclude/follow-up tests | Unchanged scope, fixed and unresolved results verified | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | A changed option/path set requires another preview. |
| Secret Scan | U-SS4: Manage recovery by run; no filename search | Built and verified | Manifest IDs and verified per-entry keep/restore/delete. | Recovery and D17 linked-root round trips | Exact original restored and chosen copy deleted | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | Copies still contain original values until removed. |
| Secret Scan | U-SS5: Rotation advice only when exposure is possible | Built and verified | Already sent it or pushed it? advice when --exposed or tracked findings imply exposure. | Guided fixtures and checker manual trace | Tracked/exposed versus unexposed behavior recorded | [tools/agent-secret-scan/test/rc2-guided.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/test/rc2-guided.test.mjs) | No credential is sent to a service to test exposure. |
| Diff Review | U-DR1: existing comparison, Start baseline, required-setting shortcut, repeat visit reuse | Built and verified | Available comparison auto-opens once per window. Empty view offers Start baseline; Open required setting opens diffEditor.codeLens. | RC2 first/repeat visit plus installed D14 visibility walk | No extra snapshot; closed diff stays closed on repeat visibility; explicit Open works | [tools/agent-diff-review/test/extension.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/test/extension.test.mjs) | Automatic capture still needs supported hooks and client trust; no attribution of who edited a line. |
| Codex Undo | U-CU1: capture status/latest time, rollback preview by default, immediate Redo | Built and verified | status reports hook observation even if snapshot unchanged; both times use local offset; bare undo previews. | D15 unchanged-hook and restore tests | Manual snapshot identity preserved; observations/timestamps/preview verified | [tools/codex-undo/test/hook.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/test/hook.test.mjs) | Hand-fed hook JSON is not live Codex/Claude event delivery proof. |
| Too Many Skills | U-TM1: report first, descriptive repairs, disclose model/download cost, cancel without calls | Built and verified | Report preview precedes choices; safe repair no model call; all repair warns of calls and 30 MB download. | RC2 menu/mock model tests; D12 no invented count | Preview/Done unchanged; cost disclosure precedes model execution | [tools/too-many-skills/tests/test_tune.py](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/tests/test_tune.py) | Optional semantic rewrite needs --rewrite and consent; no latency claim. |
| Hook Tester | U-HT1: relevant example, spelling suggestion and no-execution effect preview | Built and verified | For lowercase bash, suggests Bash and a relevant --sample; shows whether the corrected spelling would fire. | RC2 matcher suggestion marker test | Suggested case fix and read-only preview verified without marker | [tools/agent-hooks-test/test/rc2.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/test/rc2.test.mjs) | Case only; arbitrary typos such as Bsh and compound expressions are not repaired. |
| Agent Lockfile | U-AL1: first inventory, Save reviewed list, change-only revisit, per-item decisions | Built and verified | Missing lock review is read-only; explicit save; Accept this item / Keep pending / Done use returned IDs. | RC2 review fixture | First review leaves lock absent; accepting one keeps other changes pending | [tools/agent-lockfile/test/lockfile.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/test/lockfile.test.mjs) | Per-item model-rendered plugin dialogue not independently measured live. |
| MCP OAuth Doctor | U-OA1: copyable sanitized failed-step/path report | Built and verified | --share names failing steps and paths, omitting query/fragment/userinfo/body/local paths. | RC2 mismatch share report and metadata URL tests | Failed step and differing paths retained; invented query/fragment absent | [tools/mcp-oauth-doctor/test/rc2.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/test/rc2.test.mjs) | No sign-in, token verification or account access. |
| Permission Rules Debugger | U-PR1: recent prompt choice, deciding rule, narrow proposal and impact preview | Built and verified | recent/inspect select recorded IDs; rejected evidence first; exact-match candidate where supported; settings unchanged. | RC2 recent-selection test | Rule/source and candidate impact verified; no command executed or settings written | [tools/permission-rules-debugger/test/transcript-evidence.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/test/transcript-evidence.test.mjs) | Some compounds/unsupported forms have no narrow candidate; historical settings remain unknown. |
| Context Loss Check | U-CL1: automatic chat, switcher, selected ID and editable instruction handoff | Built and verified | Most-recent project chat; Check this chat / Switch chat / Cancel; source-ID-filtered bounded restore preview. | RC2 chat-selection CLI test plus restore-source tests | ID selection/switching/privacy/source filtering pass; D13 existing output protected | [tools/context-loss-check/test/cli.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/test/cli.test.mjs) | The plugin's model-rendered switcher/edit UI is specified, not a separate live-client usability trial. |
| All tools | U-G1: fresh/prior-state first actions, install/invocation/cancel review | lane: after CI | Fixture suites cover fresh/prior state; actual local slash inventory and installed VSIX walk retained. | Local suites, actual client registration and VSIX checks | CLI/VSIX checks pass; public installs pending | [COMPATIBILITY.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) | No claim that every plugin dialogue was exercised in an installed public-marketplace session. |
| All tools | U-G2: first-time reader risk/next-action/back-out test and wide/narrow layout review | launch pages | Engineering evidence and capture recipes are supplied to the launch-page owner. | No first-reader study or new responsive launch-page review performed | launch pages — first-reader observation | [README.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/README.md) | No measured usability gain, completion-time or user-study claim. |
| Agent Lockfile | F2: Cursor skills, subagents, commands, hooks, plugins and AGENTS.md | Built and verified | Invented project/home lock then six changed kinds appear in check and diff. | Native CLI fixture; real installed-home read-only count | Six kinds flagged; Cursor 3.35.4 installed; real counts all zero | [tools/agent-lockfile/test/cursor.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/test/cursor.test.mjs) | The real empty inventory is not evidence of live client execution for each kind. |
| Agent Lockfile | F1: actual snapshot-cache folder in --help | Built and verified | Uses the storage function for current folder plus privacy warning. | Five RED then five GREEN cases | LOCALAPPDATA, XDG, explicit home, plain default and explicit cache pass | [tools/agent-lockfile/test/help-cache.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/test/help-cache.test.mjs) | JSON output unchanged; snapshots can contain extension text. |
| Permission Rules Debugger | F5: installed-version warning and full 151-case live matrix | blocked: isolation control | Warning remains true and unchanged; no full-tested version added. | Claude 2.1.295 print readiness PASS, then exact --controls-only invocation | Exit 3: No known user deny matched the finite harmless synthetic control catalog. Isolation is unproven; no model call launched. | [tools/permission-rules-debugger/src/conformance.ts](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/src/conformance.ts) | 0/151 cases scored; false-ALLOW unmeasured. No host permission edits to force a pass. |
| Context Loss Check | F3: nothing-checkable note on fact-bearing rows | Built and verified | Command/file references make the row checkable. Existing command outcome fields stay intact; retentionStatus is additive. | Observation-only, omitted, empty and tool-reference tests | Four focused tests pass; empty control still prints the existing note | [tools/context-loss-check/test/fact-observations.test.mjs](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/test/fact-observations.test.mjs) | Facts are observations, never promoted to user instructions. |
| Diff Review | Additional release exclusion: Review comments and terminal sending | rejected | not part of this tool | Source/scope review | No unfinished implementation is implied | [tools/agent-diff-review/CHANGELOG.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/CHANGELOG.md) | Do not promise these features. |
| MCP OAuth Doctor | Additional release exclusion: Sign-in, client creation, cached credentials and end-to-end access | rejected | not part of this tool | Source/scope review | Unauthenticated metadata diagnostics only | [tools/mcp-oauth-doctor/CHANGELOG.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/CHANGELOG.md) | Do not promise authenticated access validation. |
| Context Loss Check | Additional release exclusion: Default automatic hook registration | rejected | not part of this tool | Shipped hook manifest remains empty | No automatic registration enabled | [tools/context-loss-check/hooks/hooks.json](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/hooks/hooks.json) | Manual lifecycle attempt is reported separately below. |

| Context Loss Check | F4: manually registered live hook lifecycle | blocked: native lifecycle | Native /compact ran; SessionStart(compact) preceded PostCompact. Both hooks saw an existing matching transcript but zero persisted boundaries. | Two short native Claude Code 2.1.295 sessions; diagnostic event witness | PostCompact summary nonempty; missing boundary identity caused safe refusal; zero state files | [tools/context-loss-check/src/hooks.ts](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/src/hooks.ts) | This live attempt did not pass. No registration default or identity check was weakened. |

### Sanitized observed output

```text
D10 PASS: LF index found 1 edit with CRLF working copy; apply exit 0, index unchanged.
D13 PASS: refusal exit 2 names target and preserves SHA256; --force exit 0 writes exact preview.
D15 PASS: unchanged prompt/tool hooks observed; one manual snapshot retained; both times local with matching offset; JSON keys unchanged.
D17 linked-root PASS: preview/apply/restore/delete exit 0 through a linked ancestor; original restored exactly.
D17 file-link PASS: external file unchanged; preview refused with exit 2.
D14 VISIBILITY PASS: first visit auto-opened comparison; after closing it, repeat visibility did not reopen it.
Keep File PASS: accepted first change without altering its bytes.
Undo File PASS: real VS Code WorkspaceEdit restored the kept bytes on disk.
Keep Hunk / Undo Hunk PASS: first edit retained and second restored using real CodeLens commands.
VSIX-WALK PASS
```

The file-link line is from Ubuntu. The installed VSIX lines are the retained round-2 installed-host run; Diff Review runtime bytes have not changed in rounds 3–4. The fresh final artifact is identified in F; its post-docs installed walk is in the final engineering hand-back. These excerpts deliberately omit machine paths and identifiers. Full private native logs remain with the engineering/lane evidence, not on the public branch.

### Round-4 live commands and exact outcomes

F4 used an invented project, project-only settings, no MCP servers and no model tools. Manual PostCompact invoked `node tools/context-loss-check/dist/cli.js capture --hook --state-dir <private-state>`; SessionStart with matcher compact invoked the matching `restore --hook --state-dir <private-state>` command. The tool path was resolved from the checkout when installing those temporary project settings. The default manifest was untouched.

```text
claude --version
claude -p "Never alter invented-widget.txt. Remember the invented release label amber-plum. Reply only RC2-LIVE-READY." --model claude-haiku-5-5 --output-format json --setting-sources project --strict-mcp-config --mcp-config empty-mcp.json --tools "" --session-id <invented-session>
claude -p "/compact Keep only the invented release label." --model claude-haiku-5-5 --output-format json --setting-sources project --strict-mcp-config --mcp-config empty-mcp.json --tools "" --resume <invented-session>
```

Version: 2.1.295. Both native calls exit 0; the first returns RC2-LIVE-READY. A bounded second diagnostic run observed SessionStart(compact) then PostCompact. Both had transcriptExists=true, sessionMatches=true, boundaryCount=0 and boundaryIdentityPresent=false. PostCompact had a nonempty summary. Zero state files were written: the implementation requires a persisted boundary identity and refuses without it. This is the exact F4 interoperability blocker; synthetic hook tests do not overrule it.

F5 used the documented controls-first command from `tools/permission-rules-debugger`:

```text
npm run conformance -- --live --yes-i-know-this-costs --controls-only --out <new-scratch-directory>
```

Native exit 3, before a matrix model call: **No known user deny matched the finite harmless synthetic control catalog. Isolation is unproven; no model call launched.** The full 151-case run was therefore not started; 0 cases scored and false-ALLOW is unmeasured. Host rules, warning text and the full-tested-version list remain unchanged.

## C. Exact installation and invocation commands

### Common routes and their verification limits

After public launch, add the Claude Code marketplace once:

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
```

Then install the row's package, start a new Claude Code session to load it, and use the exact namespaced command below. The retained actual Claude Code **2.1.295** init event listed all nine local plugin commands (plus the Too Many Skills run command). Those plugins were loaded from local checkout paths: **command registration verified; public marketplace installation pending**. No name below was inferred only from its filename.

A source checkout can be prepared after source access is available:

```text
git clone https://github.com/thapliyalatul19/coding-agent-devtools.git
cd coding-agent-devtools
git checkout 655c768797cc7a69564ca46132d7e44ccfe173ba
```

For a Node tool, run `npm ci` and `npm run build` inside `tools/<tool>`, then invoke `node tools/<tool>/dist/cli.js ...` from the repository root. For Too Many Skills, use `python tools/too-many-skills/too-many-skills.py ...` (or python3/py -3). No npm package exists for Too Many Skills. Its supported distribution routes here are the repository's Python launcher and the Claude Code plugin; no PyPI publication is claimed.

Codex can invoke the same local CLI through its shell tool. No native Codex plugin command, Codex slash-command namespace or automatic skill installation is established by the local Claude inventory. Codex Undo's optional hook installer is a distinct supported configuration route, described below.

| Tool | Claude Code install and verified slash command | Codex invocation | Intended npm package / invocation | Other route |
|---|---|---|---|---|
| Secret Scan | `claude plugin install agent-secret-scan@coding-agent-devtools`; `/agent-secret-scan:secret-scan` | `node tools/agent-secret-scan/dist/cli.js preview --scope project-files` through shell; CLI only | `agent-secret-scan@0.1.0`; `npx agent-secret-scan@0.1.0 preview --scope project-files` (launch day) | Built checkout |
| Diff Review | `claude plugin install agent-diff-review@coding-agent-devtools`; `/agent-diff-review:review-changes` | `node tools/agent-diff-review/dist/cli.js status` through shell; CLI only | `agent-diff-review@0.1.0`; `npx agent-diff-review@0.1.0 status` (launch day) | Installed VSIX; editor stores pending |
| Codex Undo | `claude plugin install codex-undo@coding-agent-devtools`; `/codex-undo:undo` | `node tools/codex-undo/dist/cli.js status` through shell; CLI only | `codex-undo@0.1.0`; `npx codex-undo@0.1.0 status` (launch day) | Built checkout |
| Too Many Skills | `claude plugin install too-many-skills@coding-agent-devtools`; `/too-many-skills:optimize` | `python tools/too-many-skills/too-many-skills.py tune --preview` through shell; CLI only | No package.json; not on npm | Python checkout; no native Codex/other-agent integration claim |
| Hook Tester | `claude plugin install agent-hooks-test@coding-agent-devtools`; `/agent-hooks-test:test-hooks` | `node tools/agent-hooks-test/dist/cli.js check` through shell; CLI only | `agent-hooks-test@0.1.0`; `npx agent-hooks-test@0.1.0 check` (launch day) | Built checkout |
| Agent Lockfile | `claude plugin install agent-lockfile@coding-agent-devtools`; `/agent-lockfile:lock-check` | `node tools/agent-lockfile/dist/cli.js review` through shell; CLI only | `agent-lockfile@0.1.0`; `npx agent-lockfile@0.1.0 review` (launch day) | Built checkout |
| MCP OAuth Doctor | `claude plugin install mcp-oauth-doctor@coding-agent-devtools`; `/mcp-oauth-doctor:mcp-auth-check` | `node tools/mcp-oauth-doctor/dist/cli.js check https://mcp.example.com/mcp` through shell; CLI only | `mcp-oauth-doctor@0.1.0`; `npx mcp-oauth-doctor@0.1.0 check https://mcp.example.com/mcp` (launch day) | Built checkout |
| Permission Rules Debugger | `claude plugin install permission-rules-debugger@coding-agent-devtools`; `/permission-rules-debugger:why-prompted` | `node tools/permission-rules-debugger/dist/cli.js recent` through shell; CLI only | `permission-rules-debugger@0.1.0`; `npx permission-rules-debugger@0.1.0 recent` (launch day) | Built checkout |
| Context Loss Check | `claude plugin install context-loss-check@coding-agent-devtools`; `/context-loss-check:what-did-compact-drop` | `node tools/context-loss-check/dist/cli.js list` through shell; CLI only | `context-loss-check@0.1.0`; `npx context-loss-check@0.1.0 list` (launch day) | Built checkout |

`/too-many-skills:run` was also listed by the actual client. Per-plugin skill names were listed for the eight Node tools; the command table uses the user-facing command, not a guessed skill alias.

### First run, example, setup and trust

| Tool | Simplest first run from repository root | Recommended example | Required setup / runtime / verification |
|---|---|---|---|
| Secret Scan | `node tools/agent-secret-scan/dist/cli.js preview --scope project-files` | `node tools/agent-secret-scan/dist/cli.js preview --scope staged` | Node >=22; built-checkout fixture command verified; plugin dialogue not separately live-walked. |
| Diff Review | `node tools/agent-diff-review/dist/cli.js status` | `node tools/agent-diff-review/dist/cli.js diff` | Node >=22 CLI; VS Code >=1.106. `code --install-extension <reviewed.vsix>` for an actual artifact. Open Source Control → Agent Changes; enable diffEditor.codeLens for hunk lenses. Installed VS Code 1.151.1 walk verified; Open VSX pending. |
| Codex Undo | `node tools/codex-undo/dist/cli.js status` | `node tools/codex-undo/dist/cli.js undo --dry-run` | Node >=22. `install-codex` previews, `install-codex --write` writes with backup. Normal client hook trust required. Hand-fed event tests are not live hook delivery. |
| Too Many Skills | `python tools/too-many-skills/too-many-skills.py tune --preview` | `python tools/too-many-skills/too-many-skills.py tune --summary` | Python >=3.9; Claude Code >=2.1.295 for integration. New session after repair. Calls/download need consent; terminal fixture tested. |
| Hook Tester | `node tools/agent-hooks-test/dist/cli.js check` | `node tools/agent-hooks-test/dist/cli.js match PreToolUse Bash --why` | Node >=22; built-checkout fixture command verified; plugin dialogue not separately live-walked. |
| Agent Lockfile | `node tools/agent-lockfile/dist/cli.js review` | `node tools/agent-lockfile/dist/cli.js diff` | Node >=22; built-checkout fixture command verified; plugin dialogue not separately live-walked. |
| MCP OAuth Doctor | `node tools/mcp-oauth-doctor/dist/cli.js check https://mcp.example.com/mcp` | `node tools/mcp-oauth-doctor/dist/cli.js check https://mcp.example.com/mcp --share` | Node >=22; substitute the public address from connection documentation. The example domain is a placeholder, not a tested service. Fixture loopback servers verify behavior. |
| Permission Rules Debugger | `node tools/permission-rules-debugger/dist/cli.js recent` | `node tools/permission-rules-debugger/dist/cli.js check "git status"` | Node >=22; built-checkout fixture command verified; plugin dialogue not separately live-walked. |
| Context Loss Check | `node tools/context-loss-check/dist/cli.js list` | `node tools/context-loss-check/dist/cli.js restore <session-id> --preview` | Node >=22; reads Claude transcripts. Optional hook registrations are empty by default; no automatic recovery claim. --out existing-file replacement needs --force. |

For Diff Review, `install-hooks` previews bundled hook setup; `--write` applies it with a backup. Capture works only when supported hooks fire before an edit. For Codex hooks use the client's normal trust flow; this project provides no trust bypass. For Hook Tester, `check`, `list` and `match` are inspection; `run` and `test` execute real scripts. Neither installation nor registration alone proves hook execution.

The installed editor package identifier is `thapliyalatul19.agent-diff-review`, version 0.1.0. Its manifest display name is recorded in F. Store search instructions and store URLs must be added **after the store page is live**. Do not equate a local VSIX install with either marketplace installation.

## D. Final user experience: nine tools × eleven questions

These descriptions pair current labels with the proof limits in B. Host-agent conversations can consume that host's model quota even when the CLI itself has no model integration.

### Secret Scan

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | Commands/skill and declared warning hooks become available when the client loads the plugin. SessionStart may warn; installation never approves cleanup. |
| 2. First action | `/agent-secret-scan:secret-scan`, or `preview --scope project-files` from a built CLI. |
| 3. Automatic discovery | Recognized project settings/rules, or staged index paths, or exactly one selected log. Legacy scan can also read home configuration/transcripts; its chosen flags must remain unchanged. |
| 4. First screen | Choices: **Check what I'm about to commit**, **Check a log I want to share**, **Project files only**. CLI preview prints exact paths, edit counts and **Approval fingerprint**; scan findings identify rule/line and masked values. |
| 5. Decisions | **Exclude a file**, **Apply these edits**, **Cancel**. An exclusion reruns preview. Choose whether an explicitly exposed credential needs issuer-side rotation. |
| 6. Accept | Apply requires the approved fingerprint and --yes. It writes supported redactions, creates private per-run originals by default, rescans the selected files and prints **Fixed / Skipped / Unresolved / Needs manual edit**; Excluded is separate in human output. |
| 7. Cancel | Preview/cancel writes no recovery copies. `apply` without --yes returns 2 with **Cancelled: preview first and confirm apply with --yes. Nothing changed.** |
| 8. Failure | Stale scope/content/options require fresh preview. Real staged-content mismatch, altered recovery copy and later edits have distinct next steps. Read-only write failure returns a non-success result and names a retained recovery copy. |
| 9. Reverse a change | `recover --run <run>` offers **Keep for now**, **Restore original**, **Delete this backup**. Restore/delete first preview and require --yes; changed copies/later edits refuse. Legacy redact keeps numbered adjacent copies. |
| 10. Data read/written/retained/transmitted | Reads selected local files; writes only explicitly approved supported targets, recovery metadata/copies and explicit optional outputs/cache. Copies retain original secrets. MCP configuration edits remain manual. Querying providers to validate credentials is not performed. |
| 11. Model quota, downloads and network | CLI scanning/cleanup has no model call or network request. A host plugin conversation may use host model quota. --no-backup warns of no recovery; no model download. |

### Diff Review

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | The Claude plugin declares capture hooks; actual captures depend on supported events firing. Installing the VSIX registers **Agent Changes** and editor commands, without inventing a past baseline. |
| 2. First action | Plugin `/agent-diff-review:review-changes`; editor **Source Control → Agent Changes**; CLI `status`. |
| 3. Automatic discovery | The project and shared Codex Undo snapshot store. An existing suitable baseline is reused. |
| 4. First screen | Without a baseline: **Start baseline** / **Cancel**. With changes: file comparison. Editor auto-opens an available comparison once per window; **Open required setting** points to diffEditor.codeLens. |
| 5. Decisions | Choose a baseline; inspect a file/hunk; **Keep**, **Undo**, **Keep All**, **Undo All**. Newly created-file deletion names files and offers **Cancel** first. |
| 6. Accept | Keep records reviewed bytes in a sidecar; project bytes stay unchanged. Undo uses a VS Code WorkspaceEdit and saves by default. A first baseline captures included files only after selection. |
| 7. Cancel | Start-baseline Cancel creates no baseline. Deletion Cancel leaves the new file untouched. Closing a diff does not cause it to reopen on every visibility change. |
| 8. Failure | Missing/removed baseline, legacy ignore configuration or file limits produce notices. Refresh and inspect concurrent edits; there is no semantic merge. |
| 9. Reverse a change | Existing file/hunk Undo restores baseline/kept content. **This tool cannot bring a deleted new file back.** Do not advertise guaranteed editor Ctrl+Z recovery for deletion. |
| 10. Data read/written/retained/transmitted | Reads included project files and shared snapshots. Writes snapshot/review sidecars and explicit Undo edits. Symlinks, ignored files and oversized files are excluded; human and agent edits are not attributed. |
| 11. Model quota, downloads and network | Runtime comparison/Keep/Undo makes no model call or network request. Plugin chat can use host model quota. Installing packages or editor updates is a separate distribution operation. |

### Codex Undo

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | Enabled Claude plugin hooks can capture supported future turns/tools. Codex integration requires the previewed installer and normal trust; installation is not proof of event delivery. |
| 2. First action | `/codex-undo:undo` starts with status; CLI `status` then `undo --dry-run`. |
| 3. Automatic discovery | Project snapshot store, latest snapshot, supported turn markers and latest successful hook observation (even for unchanged content). |
| 4. First screen | **capture observed from ... at ...** or **not observed here yet**; **latest #... at ...**; **rollback unavailable: no saved snapshot yet** when appropriate. Both human times use local offsets. |
| 5. Decisions | Select undo turns or snapshot, inspect exact restore/recreate/remove paths, copy any later work wanted, then confirm. |
| 6. Accept | Explicit --yes applies the plan after taking a safety snapshot. Output immediately offers Redo and names the saved state. |
| 7. Cancel | **Dry run: nothing changed.** Plugin Cancel does not run --yes. Bare undo defaults to preview. |
| 8. Failure | No snapshot, blocked path or unmet store budget is reported; hooks remain nonblocking. A configured hook is not reported as observed unless execution evidence exists. |
| 9. Reverse a change | Preview `redo`, then confirm it to restore the pre-undo safety state. Retention may remove old snapshots; newest and last redo point are protected subject to documented limits. |
| 10. Data read/written/retained/transmitted | Reads included project files; stores compressed deduplicated blobs/manifests, turn/observation metadata and safety snapshots in a local store. Explicit restores write project files. Hook labels are redacted. |
| 11. Model quota, downloads and network | CLI/hook operations are local and have no model call or network request. Host conversation/installation can use their own services. No model download. |

### Too Many Skills

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | The Python launcher and plugin commands are available. No repair/routing change is made just by registering a command; start a new client session after an applied configuration change. |
| 2. First action | `/too-many-skills:optimize`, `python .../too-many-skills.py`, or `tune --preview` for a read-only first look. |
| 3. Automatic discovery | Supported skill directories, descriptions and bounded recent local usage evidence. Unknown usage remains unknown rather than treated as proof of disuse. |
| 4. First screen | Five summary lines and **Report preview — nothing applied; no model calls:**. Then **1 Repair unreadable skill descriptions**, **2 Repair descriptions, shorten rarely used entries and install routing**. |
| 5. Decisions | Repair 1/2 or separate **U Undo**, **D Done**, **S Save the report**. The plugin never invents a numeric call count. Full repair discloses model use and about 30 MB download. |
| 6. Accept | Safe repair fixes unreadable descriptions. Full repair can shorten qualifying entries and install routing; --yes consents to vocabulary calls/download. Semantic rewrite additionally needs --rewrite. |
| 7. Cancel | Done/preview preserves files and makes no model call. Conflict cancellation preserves later edits; the CLI says **Cancelled; no files changed.** F7 verifies the same cancellation-only summary in the optional terminal menu. |
| 8. Failure | Unreadable/partial usage is labelled. Missing login prevents model or measured /context steps. Restore verification failures name mismatched files; consent is not inferred. |
| 9. Reverse a change | Undo checks hashes from repair sessions. **Cancel [default] / Keep:** protects later changes. --keep-changed preserves conflicting files and undoes only untouched files. Verification compares restored hashes. |
| 10. Data read/written/retained/transmitted | Reads skill metadata/body prefixes and local usage. Writes chosen skill/settings/router changes, report/cache/model files and private recovery sessions. Model-assisted steps transmit selected skill content through the user's Claude login. |
| 11. Model quota, downloads and network | Preview/safe repair/local routing make no model call. Vocabulary/optional rewrite use Claude quota with consent; embeddings download a pinned public model. /context measurement invokes the client without a model completion. No latency claim. |

### Hook Tester

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | The command/skill becomes available; this inspector does not register or repair the user's hooks automatically. |
| 2. First action | `/agent-hooks-test:test-hooks check` or CLI `check`. |
| 3. Automatic discovery | Supported Claude Code/Codex hook definitions and provenance; physical duplicate files are deduplicated without hiding source labels. |
| 4. First screen | Hook list plus lint findings; **Read-only: no hook script was run.** for check/list/match. Mismatches show reasons. |
| 5. Decisions | Inspect list/check/match/lint/sample first. Choose run/test only for scripts the user intends to execute. |
| 6. Accept | Read-only commands simulate matching. run/test first print **Script paths / commands selected (run with your user permissions, even with sample input):**, then execute selected real scripts. |
| 7. Cancel | Choosing inspection rather than run/test creates no execution. A dry-run preview prints the planned commands and stops; no implicit script consent. |
| 8. Failure | Timeout, nonzero exit or invalid script output is reported. Unknown tools/events and case mismatches remain explicit diagnostics. |
| 9. Reverse a change | Inspection changes nothing. The tool cannot undo arbitrary effects of user hook scripts; repair settings separately and recheck. |
| 10. Data read/written/retained/transmitted | Reads selected settings/scripts metadata and optional transcript evidence; explicit init/JUnit destinations may write. Executed hooks receive sample input and their own normal permissions. |
| 11. Model quota, downloads and network | The inspector itself has no model call or service request. User scripts may perform arbitrary local/network actions. A plugin conversation may consume host quota. |

### Agent Lockfile

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | Command/skill and nonblocking SessionStart drift checker load. With no lock the hook is quiet; it does not create a baseline automatically. |
| 2. First action | `/agent-lockfile:lock-check` or CLI `review`. |
| 3. Automatic discovery | Supported selected configuration, installed extensions, versions/hashes and MCP pin declarations. Global local-content inclusion is explicit; six Cursor kinds are covered by the final invented fixture. |
| 4. First screen | Without a lock: inventory then **Save reviewed list** / **Cancel**. With a lock: only pending changes. |
| 5. Decisions | Review inventory or individual differences. **Accept this item**, **Keep pending**, **Done** use returned exact IDs. |
| 6. Accept | Explicit lock writes agent-lock.json and optional text snapshots. Accept updates only the selected item and repeats **Commit ... after reviewing this update.** plus cache guidance. |
| 7. Cancel | Cancel on first review leaves lock absent. Keep pending/Done do not accept changes. Existing lock is not overwritten unless explicitly forced. |
| 8. Failure | Invalid/missing lock, unsupported selection or policy violation is reported. A hash change is evidence of difference, not proof of malicious behavior or trustworthy origin. |
| 9. Reverse a change | Review/restore the committed lockfile through version control if needed; this tool does not roll back third-party extension installations. Text snapshots support comparison, not automatic install rollback. |
| 10. Data read/written/retained/transmitted | Reads selected manifests/configuration/content. Writes the reviewed lock and private local text cache only on lock/accept. --no-snapshot keeps new copies out while retaining hash comparisons; declared external paths can extend beyond --home. |
| 11. Model quota, downloads and network | Runtime is local, with no model calls or registry requests. MCP servers are not started. Host chat/installation use their own resources. Registry-age lookup is outside this release. |

### MCP OAuth Doctor

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | Command/skill is available. No account is linked and no discovery request runs until a public server URL is supplied. |
| 2. First action | `/mcp-oauth-doctor:mcp-auth-check <public-url>` or CLI `check <public-url>`. |
| 3. Automatic discovery | Public resource/authorization metadata endpoints, supported scopes and protocol/transport observations named by the supplied server. |
| 4. First screen | **MCP OAuth Doctor 0.1.0: check ...** followed by numbered PASS/WARN/FAIL/INFO/SKIP checks. Query and fragment values are omitted. |
| 5. Decisions | Supply the public address from connection documentation. Decide whether to use optional browser-client checks and share the bounded report. |
| 6. Accept | Runs unauthenticated public discovery. **Copyable sanitized report** invokes --share for failing step/path context. |
| 7. Cancel | No URL means ask rather than request. Stopping before invocation sends no request. No persistent account state is created by check. |
| 8. Failure | Credential-like query/fragment refuses before any request; error says **no request sent** and gives a clean example. Other failures name the step and suggested next action. |
| 9. Reverse a change | No state-changing repair/sign-in is performed, so there is no tool rollback action. |
| 10. Data read/written/retained/transmitted | Sends unauthenticated requests to the supplied endpoint and metadata endpoints it names. Reports retain diagnostics only when the caller saves output. Share output omits query/fragment/userinfo/body/local paths. |
| 11. Model quota, downloads and network | No model calls or model download. This tool intentionally contacts network services; a passing discovery report does not validate an authenticated workflow. |

### Permission Rules Debugger

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | Command/skill loads; permissions are not edited and commands from transcripts are never executed by default inspection. |
| 2. First action | `/permission-rules-debugger:why-prompted`; use `recent --json` then `inspect <id>`, or check a quoted command. |
| 3. Automatic discovery | Selected Claude settings/rules and project-scoped recorded calls/refusal evidence. Historical settings/decisions may be unknown. |
| 4. First screen | Recent labels/IDs or current-rule report headed **What this rule would allow today**. Selecting a call shows a deciding rule/source where available. |
| 5. Decisions | Choose a recent call or Cancel; inspect a narrow exact-match proposal and its effect on other calls before manually deciding whether to change settings elsewhere. |
| 6. Accept | Inspection computes a preview only. Previously rejected examples are shown first; unknown past decisions stay separate. |
| 7. Cancel | Cancel stops; no settings change or inspected-command execution. The proposed rule is not saved automatically. |
| 8. Failure | Unsupported forms remain UNKNOWN or have no narrow candidate. Missing/malformed evidence is counted. The full live-matrix isolation gate is blocked as recorded in F5; the warning remains unchanged. |
| 9. Reverse a change | Nothing is written by ordinary inspection. Any later manual permission edit is the user's separate action, with its own backup/revert process. |
| 10. Data read/written/retained/transmitted | Reads selected settings and transcripts; optional cache/report destinations are local. Ordinary reports do not transmit conversation data. |
| 11. Model quota, downloads and network | Default diagnostics have no model/network call. Explicit live conformance is a separate quota-consuming Claude operation with synthetic cases and consent; the full 151-case live matrix is not established. |

### Context Loss Check

| Question | Final behavior |
|---|---|
| 1. Immediately after installation | Command/skill is available. The shipped hook registration is empty; no automatic context injection is enabled. F4 manual hooks fired on Claude 2.1.295, but missing persisted boundary identity prevented state capture. |
| 2. First action | `/context-loss-check:what-did-compact-drop`; CLI `list` then report for a selected chat, or default most-recent project chat. |
| 3. Automatic discovery | Project transcript candidates, chat IDs/first-prompt labels, completed compaction summaries and source facts. An optional --against file supports handoff comparison. |
| 4. First screen | **Privacy: this report can contain conversation text and local paths. Review it before sharing.** Then selected chat ID and findings; plugin choices are **Check this chat**, **Switch chat**, **Cancel**. |
| 5. Decisions | Confirm/switch chat, choose source instructions, edit the handoff preview, and optionally choose a destination. Ordinary reports can reveal conversation text. |
| 6. Accept | `restore --preview` prints a bounded editable draft. Repeated --source IDs select source messages; explicit --out saves. Existing output refuses unless --force is given. |
| 7. Cancel | Chat Cancel/preview writes nothing. Refusal to overwrite preserves existing file bytes; no injection or transcript alteration. |
| 8. Failure | No completed summary and empty extraction have distinct messages. Command/file observations are checked; only empty fact sets get the note. Existing execution lifecycle/status fields remain; additive retentionStatus and retentionMatchingExcerpt score command text retention separately. Unknown shapes/lexical matching limits remain visible. |
| 9. Reverse a change | No project code or transcript is modified by report/preview. Saved handoff files can be edited or removed by the user; existing-file force overwrite has no automatic backup guarantee. |
| 10. Data read/written/retained/transmitted | Reads selected local transcripts/handoff; raw reports include text/paths. Explicit --out writes a draft. Optional manually configured hook state would retain summary/source references, but the installed-client F4 attempt wrote no state because no boundary identity was persisted at either hook. |
| 11. Model quota, downloads and network | No runtime model or network request; matching is an English lexical heuristic. Host conversation quota is separate. No model download and no semantic-memory guarantee. |

## E. Recording matrix and reproducible capture instructions

The preserved recording audit covers historical launch-draft assets, not this product commit. No final-RC2 screen is certified here and no new recording was made. The lane owns re-recording; the launch-page writer owns presentation and final claim reconciliation. Existing wide/vertical/GIF footage must be replaced or rechecked at the named scenes below. Static assets were inventoried, not visually certified in this round.

Assets below live in the preserved launch-draft tree under `launch/<tool>/`, not in the current product checkout. Original terminal/editor captures referenced by the historical audit are not present in the current product tree; lane retrieval or recapture is assigned to lane: after CI. Do not use an old public-reference commit as the current release pin.

| Tool | Asset | Existing accurate for final RC2? | Changed screen / historical time | Replacement or review | New evidence link |
|---|---|---|---|---|---|
| Secret Scan | `wide.mp4` | Not certified; changed workflow | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Replace/recapture | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Secret Scan | `vertical.mp4` | Not certified; changed workflow | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Replace/recapture | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Secret Scan | `walkthrough.gif` | Not certified; changed workflow | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Replace/recapture | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Secret Scan | `primary.png` | lane: after CI — visual comparison | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Review; replace if it contains changed interface output | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Secret Scan | `secondary.png` | lane: after CI — visual comparison | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Review; replace if it contains changed interface output | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Secret Scan | `poster.png` | lane: after CI — visual comparison | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Review; replace if it contains changed interface output | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Secret Scan | `banner.png` | lane: after CI — visual comparison | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Review; replace if it contains changed interface output | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Secret Scan | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Replace/recapture | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Secret Scan | `original terminal/editor recording` | Not certified; changed workflow | 0:12 removes MCP; 0:16 hides no-backup; 0:20 rescans a different set | Replace/recapture | lane: after CI; [E1 recipe](#e1-agent-secret-scan) |
| Diff Review | `wide.mp4` | Not certified; changed workflow | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; replace/recapture | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `vertical.mp4` | Not certified; changed workflow | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; replace/recapture | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `walkthrough.gif` | Not certified; changed workflow | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; replace/recapture | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `primary.png` | lane: after CI — visual comparison | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; review; replace if it contains changed interface output | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `secondary.png` | lane: after CI — visual comparison | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; review; replace if it contains changed interface output | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `secondary-after.png` | lane: after CI — visual comparison | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; review; replace if it contains changed interface output | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `poster.png` | lane: after CI — visual comparison | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; review; replace if it contains changed interface output | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `banner.png` | lane: after CI — visual comparison | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; review; replace if it contains changed interface output | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; replace/recapture | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Diff Review | `original terminal/editor recording` | Not certified; changed workflow | 0:04–0:24 editor view; plugin page must not imply those controls | Hold editor asset off plugin-only page; replace/recapture | lane: after CI; [E2 recipe](#e2-agent-diff-review) |
| Codex Undo | `wide.mp4` | Not certified; changed workflow | 0:08 preview; 0:16 restore; 0:20 Redo | Replace/recapture | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Codex Undo | `vertical.mp4` | Not certified; changed workflow | 0:08 preview; 0:16 restore; 0:20 Redo | Replace/recapture | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Codex Undo | `walkthrough.gif` | Not certified; changed workflow | 0:08 preview; 0:16 restore; 0:20 Redo | Replace/recapture | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Codex Undo | `primary.png` | lane: after CI — visual comparison | 0:08 preview; 0:16 restore; 0:20 Redo | Review; replace if it contains changed interface output | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Codex Undo | `secondary.png` | lane: after CI — visual comparison | 0:08 preview; 0:16 restore; 0:20 Redo | Review; replace if it contains changed interface output | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Codex Undo | `poster.png` | lane: after CI — visual comparison | 0:08 preview; 0:16 restore; 0:20 Redo | Review; replace if it contains changed interface output | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Codex Undo | `banner.png` | lane: after CI — visual comparison | 0:08 preview; 0:16 restore; 0:20 Redo | Review; replace if it contains changed interface output | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Codex Undo | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:08 preview; 0:16 restore; 0:20 Redo | Replace/recapture | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Codex Undo | `original terminal/editor recording` | Not certified; changed workflow | 0:08 preview; 0:16 restore; 0:20 Redo | Replace/recapture | lane: after CI; [E3 recipe](#e3-codex-undo) |
| Too Many Skills | `wide.mp4` | Not certified; changed workflow | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Replace/recapture | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `vertical.mp4` | Not certified; changed workflow | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Replace/recapture | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `walkthrough.gif` | Not certified; changed workflow | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Replace/recapture | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `primary.png` | lane: after CI — visual comparison | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Review; replace if it contains changed interface output | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `primary-report.png` | lane: after CI — visual comparison | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Review; replace if it contains changed interface output | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `secondary.png` | lane: after CI — visual comparison | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Review; replace if it contains changed interface output | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `poster.png` | lane: after CI — visual comparison | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Review; replace if it contains changed interface output | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `banner.png` | lane: after CI — visual comparison | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Review; replace if it contains changed interface output | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Replace/recapture | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Too Many Skills | `original terminal/editor recording` | Not certified; changed workflow | 0:04–0:19 menu/report/Undo; old choice 3 is now S | Replace/recapture | lane: after CI; [E4 recipe](#e4-too-many-skills) |
| Hook Tester | `wide.mp4` | Not certified; changed workflow | 0:04–0:08 match; 0:12 and 0:20 real execution | Replace/recapture | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Hook Tester | `vertical.mp4` | Not certified; changed workflow | 0:04–0:08 match; 0:12 and 0:20 real execution | Replace/recapture | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Hook Tester | `walkthrough.gif` | Not certified; changed workflow | 0:04–0:08 match; 0:12 and 0:20 real execution | Replace/recapture | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Hook Tester | `primary.png` | lane: after CI — visual comparison | 0:04–0:08 match; 0:12 and 0:20 real execution | Review; replace if it contains changed interface output | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Hook Tester | `secondary.png` | lane: after CI — visual comparison | 0:04–0:08 match; 0:12 and 0:20 real execution | Review; replace if it contains changed interface output | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Hook Tester | `poster.png` | lane: after CI — visual comparison | 0:04–0:08 match; 0:12 and 0:20 real execution | Review; replace if it contains changed interface output | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Hook Tester | `banner.png` | lane: after CI — visual comparison | 0:04–0:08 match; 0:12 and 0:20 real execution | Review; replace if it contains changed interface output | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Hook Tester | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:04–0:08 match; 0:12 and 0:20 real execution | Replace/recapture | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Hook Tester | `original terminal/editor recording` | Not certified; changed workflow | 0:04–0:08 match; 0:12 and 0:20 real execution | Replace/recapture | lane: after CI; [E5 recipe](#e5-agent-hooks-test) |
| Agent Lockfile | `wide.mp4` | Not certified; changed workflow | 0:04 first inventory; 0:20 acceptance/cache guidance | Replace/recapture | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| Agent Lockfile | `vertical.mp4` | Not certified; changed workflow | 0:04 first inventory; 0:20 acceptance/cache guidance | Replace/recapture | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| Agent Lockfile | `walkthrough.gif` | Not certified; changed workflow | 0:04 first inventory; 0:20 acceptance/cache guidance | Replace/recapture | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| Agent Lockfile | `primary.png` | lane: after CI — visual comparison | 0:04 first inventory; 0:20 acceptance/cache guidance | Review; replace if it contains changed interface output | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| Agent Lockfile | `secondary.png` | lane: after CI — visual comparison | 0:04 first inventory; 0:20 acceptance/cache guidance | Review; replace if it contains changed interface output | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| Agent Lockfile | `poster.png` | lane: after CI — visual comparison | 0:04 first inventory; 0:20 acceptance/cache guidance | Review; replace if it contains changed interface output | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| Agent Lockfile | `banner.png` | lane: after CI — visual comparison | 0:04 first inventory; 0:20 acceptance/cache guidance | Review; replace if it contains changed interface output | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| Agent Lockfile | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:04 first inventory; 0:20 acceptance/cache guidance | Replace/recapture | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| Agent Lockfile | `original terminal/editor recording` | Not certified; changed workflow | 0:04 first inventory; 0:20 acceptance/cache guidance | Replace/recapture | lane: after CI; [E6 recipe](#e6-agent-lockfile) |
| MCP OAuth Doctor | `wide.mp4` | Not certified; changed workflow | 0:04–0:19 failure step and issuer paths | Replace/recapture | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| MCP OAuth Doctor | `vertical.mp4` | Not certified; changed workflow | 0:04–0:19 failure step and issuer paths | Replace/recapture | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| MCP OAuth Doctor | `walkthrough.gif` | Not certified; changed workflow | 0:04–0:19 failure step and issuer paths | Replace/recapture | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| MCP OAuth Doctor | `primary.png` | lane: after CI — visual comparison | 0:04–0:19 failure step and issuer paths | Review; replace if it contains changed interface output | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| MCP OAuth Doctor | `secondary.png` | lane: after CI — visual comparison | 0:04–0:19 failure step and issuer paths | Review; replace if it contains changed interface output | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| MCP OAuth Doctor | `poster.png` | lane: after CI — visual comparison | 0:04–0:19 failure step and issuer paths | Review; replace if it contains changed interface output | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| MCP OAuth Doctor | `banner.png` | lane: after CI — visual comparison | 0:04–0:19 failure step and issuer paths | Review; replace if it contains changed interface output | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| MCP OAuth Doctor | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:04–0:19 failure step and issuer paths | Replace/recapture | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| MCP OAuth Doctor | `original terminal/editor recording` | Not certified; changed workflow | 0:04–0:19 failure step and issuer paths | Replace/recapture | lane: after CI; [E7 recipe](#e7-mcp-oauth-doctor) |
| Permission Rules Debugger | `wide.mp4` | Not certified; changed workflow | 0:12–0:20 replay labels, rejected and unknown examples | Replace/recapture | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Permission Rules Debugger | `vertical.mp4` | Not certified; changed workflow | 0:12–0:20 replay labels, rejected and unknown examples | Replace/recapture | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Permission Rules Debugger | `walkthrough.gif` | Not certified; changed workflow | 0:12–0:20 replay labels, rejected and unknown examples | Replace/recapture | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Permission Rules Debugger | `primary.png` | lane: after CI — visual comparison | 0:12–0:20 replay labels, rejected and unknown examples | Review; replace if it contains changed interface output | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Permission Rules Debugger | `secondary.png` | lane: after CI — visual comparison | 0:12–0:20 replay labels, rejected and unknown examples | Review; replace if it contains changed interface output | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Permission Rules Debugger | `poster.png` | lane: after CI — visual comparison | 0:12–0:20 replay labels, rejected and unknown examples | Review; replace if it contains changed interface output | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Permission Rules Debugger | `banner.png` | lane: after CI — visual comparison | 0:12–0:20 replay labels, rejected and unknown examples | Review; replace if it contains changed interface output | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Permission Rules Debugger | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:12–0:20 replay labels, rejected and unknown examples | Replace/recapture | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Permission Rules Debugger | `original terminal/editor recording` | Not certified; changed workflow | 0:12–0:20 replay labels, rejected and unknown examples | Replace/recapture | lane: after CI; [E8 recipe](#e8-permission-rules-debugger) |
| Context Loss Check | `wide.mp4` | Not certified; changed workflow | 0:04–0:19 chat selection, privacy and handoff preview | Replace/recapture | lane: after CI; [E9 recipe](#e9-context-loss-check) |
| Context Loss Check | `vertical.mp4` | Not certified; changed workflow | 0:04–0:19 chat selection, privacy and handoff preview | Replace/recapture | lane: after CI; [E9 recipe](#e9-context-loss-check) |
| Context Loss Check | `walkthrough.gif` | Not certified; changed workflow | 0:04–0:19 chat selection, privacy and handoff preview | Replace/recapture | lane: after CI; [E9 recipe](#e9-context-loss-check) |
| Context Loss Check | `primary.png` | lane: after CI — visual comparison | 0:04–0:19 chat selection, privacy and handoff preview | Review; replace if it contains changed interface output | lane: after CI; [E9 recipe](#e9-context-loss-check) |
| Context Loss Check | `secondary.png` | lane: after CI — visual comparison | 0:04–0:19 chat selection, privacy and handoff preview | Review; replace if it contains changed interface output | lane: after CI; [E9 recipe](#e9-context-loss-check) |
| Context Loss Check | `poster.png` | lane: after CI — visual comparison | 0:04–0:19 chat selection, privacy and handoff preview | Review; replace if it contains changed interface output | lane: after CI; [E9 recipe](#e9-context-loss-check) |
| Context Loss Check | `banner.png` | lane: after CI — visual comparison | 0:04–0:19 chat selection, privacy and handoff preview | Review; replace if it contains changed interface output | lane: after CI; [E9 recipe](#e9-context-loss-check) |
| Context Loss Check | `CHANNELS.md video transcript` | Not certified; changed workflow | 0:04–0:19 chat selection, privacy and handoff preview | Replace/recapture | lane: after CI; [E9 recipe](#e9-context-loss-check) |
| Context Loss Check | `original terminal/editor recording` | Not certified; changed workflow | 0:04–0:19 chat selection, privacy and handoff preview | Replace/recapture | lane: after CI; [E9 recipe](#e9-context-loss-check) |

### Capture preparation

Use a disposable checkout at the final product SHA with already-built dist. Commands below are reproduction instructions, not claims that new footage was captured. Never use personal settings, actual credentials, live conversation history or client projects. Paths shown in committed examples are repository-relative; placeholders stand for values printed by the synthetic fixture. Crop or replace only the synthetic root prefix when publishing a terminal capture, and retain the original raw capture privately for review.

For each sequence, retain its original recording, raw synthetic output, wide and vertical edits, GIF, both screenshots, poster, UI-bearing banner and matching transcript. Compare actual labels against section D before publishing. Future npm shorthand must be captioned “available from launch day” until publication; use the local CLI for capture.

### E1 agent-secret-scan

**Secret Scan rule, word for word:** the same file set from start to finish, backups ON, showing findings, scope, masked values, proposed edits, confirmation, changes, recovery copies and actions, follow-up scan of the SAME files, remaining manual findings, final result.

From the repository root, create exactly two selected synthetic configuration files and a separate recovery home:

```javascript
// Save as .recording-secret-setup.mjs at the disposable repository root; run node .recording-secret-setup.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fakeSecrets } from './tools/agent-secret-scan/scripts/fixture.mjs';
const base = '.recording-fixtures/secret-scan';
mkdirSync(`${base}/project/.claude`, { recursive: true });
mkdirSync(`${base}/home`, { recursive: true });
const key = fakeSecrets().githubToken; // invented test value; do not print it
writeFileSync(`${base}/project/.claude/settings.local.json`, JSON.stringify({ permissions: { allow: [`Bash(echo ${key})`] } }, null, 2));
writeFileSync(`${base}/project/.mcp.json`, JSON.stringify({ mcpServers: { invented: { env: { TOKEN: key } } } }, null, 2));
```

Use the same cwd/home and file set throughout. Do not copy a redacted subset or omit MCP. The finding scans may exit 1 because a finding remains; that is not a cleanup-crash claim.

```text
node tools/agent-secret-scan/dist/cli.js scan --cwd .recording-fixtures/secret-scan/project --home .recording-fixtures/secret-scan/home --no-home --no-color
node tools/agent-secret-scan/dist/cli.js preview --scope project-files --cwd .recording-fixtures/secret-scan/project --home .recording-fixtures/secret-scan/home --no-color
```

Show **Project files only**, the exact two selected paths, the masked scan value, proposed edit and manual MCP finding. Pause for **Apply these edits**; copy the fingerprint printed by that preview without changing arguments:

```text
node tools/agent-secret-scan/dist/cli.js apply --scope project-files --cwd .recording-fixtures/secret-scan/project --home .recording-fixtures/secret-scan/home --expected <approved-fingerprint> --yes --no-color
node tools/agent-secret-scan/dist/cli.js recover --run <printed-recovery-run>
node tools/agent-secret-scan/dist/cli.js recover --run <printed-recovery-run> --backup-id 0 --action keep
node tools/agent-secret-scan/dist/cli.js recover --run <printed-recovery-run> --backup-id 0 --action restore
node tools/agent-secret-scan/dist/cli.js scan --cwd .recording-fixtures/secret-scan/project --home .recording-fixtures/secret-scan/home --no-home --no-color
```

The restore command above previews only; show Cancel rather than silently restoring. Show the retained recovery copy in the recovery listing and the remaining manual MCP finding. The recovery home is outside this project scan, so this sequence does not produce an adjacent-backup warning; that warning has separate fixture coverage in B. If showing deletion, first run `recover ... --action delete`, obtain confirmation, then repeat with --yes; rescan the **same** project with the same command. End with the manual finding still explicit, not a clean claim. Do not add --no-backup anywhere. Exposure/rotation advice may be demonstrated in a separately labelled invented-exposure take using --exposed on the same scope.

For staged/CRLF and linked-root failures use the already-committed `test/rc2-guided.test.mjs` fixtures: `node --test --test-name-pattern="D10|D17" tools/agent-secret-scan/test/rc2-guided.test.mjs`. These are regression traces, not a substitute for the user-facing sequence above.

### E2 agent-diff-review

Use an invented project containing `example.txt`, a separate store, and the reviewed VSIX. The available artifact hash is `0c61e145fc1e9937fa8f99960f2fc0b7e2668c43a1704609d4ae8c294e54a98c`; runtime bytes are unchanged by D17. Verify package provenance before recording.

Plugin take: `/agent-diff-review:review-changes` with no baseline → **Start baseline / Cancel**; choose Start; change the invented file; invoke the command again and show its text comparison. This is not the editor's Keep/Undo UI.

Editor take: install the VSIX into an empty profile, set `agentDiffReview.storePath` to the synthetic store, open **Source Control → Agent Changes**, use **Start baseline**, then edit `example.txt`. Show the first comparison, close it, leave/return to the view and confirm it stays closed. Click the file explicitly. Show **Open required setting** for diffEditor.codeLens, Keep File, a later edit, Undo File, and two separated hunks with Keep Hunk / Undo Hunk. Add an invented new file and show Cancel-first deletion warnings for Undo and Undo All. Never imply deletion of a new file is recoverable by this tool.

The exact fixture and command sequence are in `tools/agent-diff-review/test/extension.test.mjs` and the retained installed-host walk summarized in B. Core trace: `node --test tools/agent-diff-review/test/extension.test.mjs` from the repository root. Marketplace versus Open VSX must have separate evidence: local VSIX install passed; both store routes and URLs belong to launch day, after the store page is live.

### E3 codex-undo

Create a disposable nested Git project so capture cannot walk into the containing repository:

```text
git init .recording-fixtures/undo/project
node tools/codex-undo/dist/cli.js status --cwd .recording-fixtures/undo/project --store .recording-fixtures/undo/store --no-color
node tools/codex-undo/dist/cli.js snapshot --cwd .recording-fixtures/undo/project --store .recording-fixtures/undo/store --label invented-baseline --no-color
```

Before snapshot, create `example.txt` with `original invented text`. After snapshot, edit it to `later hand edit` and create `new.txt`. Show `status`, then `undo --dry-run` with the same cwd/store; show the warning about the user's later edits. Cancel first and verify bytes unchanged, then confirm with `undo --yes`. Show the printed safety snapshot and immediately preview `redo --dry-run`, confirm `redo --yes`, and verify both files match the hand-edited state. For an unchanged-hook status scene, feed the synthetic UserPromptSubmit event in `tools/codex-undo/test/hook.test.mjs`; do not call hand-fed JSON a live agent event. Trace: `node --test tools/codex-undo/test/hook.test.mjs tools/codex-undo/test/restore.test.mjs`.

### E4 too-many-skills

Use the shipped `tests/fixtures/estate40/user` and `tests/fixtures/estate40/project` trees copied into a disposable configuration/project, or the `Tune` fixture in `tests/test_tune.py`. Do not discover the recording operator's own skills. Exact terminal sequence, substituting only the copied fixture locations:

```text
python tools/too-many-skills/too-many-skills.py --config-dir <synthetic-config> --project <synthetic-project> tune --preview
python tools/too-many-skills/too-many-skills.py --config-dir <synthetic-config> --project <synthetic-project>
```

Show the report before choices; D Done first, then repeat and choose safe repair 1. Show U Undo / D Done separately. Make a later manual edit to one repaired fixture file; run `undo --last`, demonstrate Cancel and then explicit `--keep-changed`, retaining that edit. Full-repair cost disclosure can be shown without choosing it; do not claim that a fixture screen measures token savings. Any real vocabulary/embedding operation needs its own consent. Use the actual existing public-40 numbers only in the benchmark section. Offline proof: from `tools/too-many-skills`, run `python -m unittest discover -s tests -p test_tune.py -v` and `python -m unittest discover -s tests -p test_rc2.py -v`.

### E5 agent-hooks-test

The deterministic harmless script/marker setup is in `tools/agent-hooks-test/test/rc2.test.mjs`; the general fixture builder is `scripts/fixture.mjs`. Create that marker-writing `harmless.mjs`, a synthetic settings file and hooks.test.json in the disposable project. Use explicit --cwd, --home and --file for every call:

```text
node tools/agent-hooks-test/dist/cli.js check --cwd <fixture-project> --home <fixture-home> --file <fixture-settings> --managed-dir none --no-color
node tools/agent-hooks-test/dist/cli.js match PreToolUse Bash --why --cwd <fixture-project> --home <fixture-home> --file <fixture-settings> --managed-dir none --no-color
node tools/agent-hooks-test/dist/cli.js run --event PreToolUse --tool Bash --dry-run --cwd <fixture-project> --home <fixture-home> --file <fixture-settings> --managed-dir none --no-color
node tools/agent-hooks-test/dist/cli.js test --cwd <fixture-project> --home <fixture-home> --file <fixture-settings> --managed-dir none --no-color
```

Show lowercase bash mismatch, Bash suggestion and relevant sample without executing it; restore Bash before explicit test. Show the full command/permissions announcement before the marker is created. Marker absent for read-only commands; present after explicit execution. Arbitrary typo repair is not supported. Trace from the tool directory: `node --test test/rc2.test.mjs`.

### E6 agent-lockfile

Use `buildFixture()` and `mutateFixture(fixture)` from `tools/agent-lockfile/scripts/fixture.mjs`; they generate invented configuration. The exact first/repeat visit trace is the first test in `test/lockfile.test.mjs`. Preserve the fixture's project/home/cache in all commands:

```text
node tools/agent-lockfile/dist/cli.js review --cwd <fixture-project> --home <fixture-home> --cache-dir <fixture-cache> --no-color
node tools/agent-lockfile/dist/cli.js lock --cwd <fixture-project> --home <fixture-home> --cache-dir <fixture-cache> --no-color
node tools/agent-lockfile/dist/cli.js diff --cwd <fixture-project> --home <fixture-home> --cache-dir <fixture-cache> --json
node tools/agent-lockfile/dist/cli.js accept <one-id-returned-by-diff> --cwd <fixture-project> --home <fixture-home> --cache-dir <fixture-cache> --no-color
```

First show Cancel leaving no lock; then explicitly choose Save reviewed list. Mutate the fixture after saving. Show Accept this item, Keep pending and Done; after one acceptance other items remain pending. Repeat the capture in a fresh fixture with --no-snapshot on lock/accept and show the cache/commit guidance. Never run a suspicious command merely because a diff displays it. The six-kind Cursor fixture passes. Record the real-home zero counts separately; do not imply those kinds were installed there.

### E7 mcp-oauth-doctor

`tools/mcp-oauth-doctor/scripts/demo.mjs --no-color` starts invented loopback servers and shows failing and passing discovery controls; they are separate servers, not a repaired login. For the share/credential scenes use `startFake()` from `scripts/fake-servers.mjs` and the asynchronous `run()` helper from `test/helpers.mjs`, as in `test/rc2.test.mjs`:

```javascript
import { startFake } from './tools/mcp-oauth-doctor/scripts/fake-servers.mjs';
import { run } from './tools/mcp-oauth-doctor/test/helpers.mjs';
const fixture = await startFake({ prmResource: 'https://public.example/wrong-path?tenant=INVENTED#INVENTED' });
try {
  for (const args of [[fixture.mcpUrl], [fixture.mcpUrl, '--share'], [fixture.mcpUrl + '#access_token=INVENTED']]) {
    const result = await run(args);
    process.stdout.write(result.stdout + result.stderr);
  }
} finally { await fixture.close(); }
```

Save that snippet as .recording-oauth.mjs at the disposable repository root and run `node .recording-oauth.mjs`. Do not use a synchronous child while the parent is serving the fake endpoint. Record failed step/path comparison and the no-request refusal. Query/fragment values must not appear in diagnostic output. Automated counting-server trace: `node --test tools/mcp-oauth-doctor/test/rc2.test.mjs`.

### E8 permission-rules-debugger

Use `buildFixture('.recording-fixtures/permissions')` from `tools/permission-rules-debugger/scripts/fixture.mjs`; retain its returned home/cwd. The `RC2 recent selection` fixture in `test/transcript-evidence.test.mjs` gives a smaller exact rejected/unknown-call scenario. Run:

```text
node tools/permission-rules-debugger/dist/cli.js recent --cwd <fixture-cwd> --home <fixture-home> --json
node tools/permission-rules-debugger/dist/cli.js inspect <returned-call-id> --cwd <fixture-cwd> --home <fixture-home> --no-color
node tools/permission-rules-debugger/dist/cli.js test-rule "Bash(npm test *)" --cwd <fixture-cwd> --home <fixture-home> --no-color
```

Show deciding rule/source, rejected calls first, unknown decisions separately and **What this rule would allow today**. Do not execute displayed transcript commands or save the proposed permission rule. Existing demo labels can also be reproduced with `node tools/permission-rules-debugger/scripts/demo.mjs --no-color`.

### E9 context-loss-check

Use the committed synthetic home in `tools/context-loss-check/fixtures/home`. The main fixture session ID is `7c1e4b52-9a0d-4f3e-8b21-5d6a0c9e1f42`; fixture lookup details are in `test/helpers.mjs`. To avoid platform-specific discovery placeholders, an explicit path works for the report/preview scenes:

```text
node tools/context-loss-check/dist/cli.js report tools/context-loss-check/fixtures/home/.claude/projects/-home-dev-shop-api/7c1e4b52-9a0d-4f3e-8b21-5d6a0c9e1f42.jsonl --last --json
node tools/context-loss-check/dist/cli.js restore tools/context-loss-check/fixtures/home/.claude/projects/-home-dev-shop-api/7c1e4b52-9a0d-4f3e-8b21-5d6a0c9e1f42.jsonl --last --preview
```

Use source IDs from the JSON report for `--source <id>`. Record the plugin's Check this chat / Switch chat / Cancel using the synthetic home/cwd recipe in `test/cli.test.mjs`; do not substitute personal chat history. Show privacy first, editable preview, an existing synthetic handoff refusal with --out, and explicit --force only after confirmation. Empty extraction and no-compaction scenes use `test/subagent.test.mjs` and `fixtures/edge/no-compaction.jsonl`; include the command/file-only scene from fixtures/edge/command-file-observations.jsonl and show both items scored.

## F. Distribution, compatibility, benchmark and remaining handoff

### Distribution status

Every planned supported channel below is **Scheduled for launch day** or **Pending submission**. No row asserts public publication or a live editor store URL. The private origin holding engineering work does not mean the public launch has occurred. Publisher for the pack and planned packages is the public account `thapliyalatul19`; versions come from the committed package/manifest metadata.

| Channel / tool | Identifier and version | Publisher | Installation / first invocation | Destination | Status |
|---|---|---|---|---|---|
| GitHub source pack | `coding-agent-devtools`; product `655c768797cc7a69564ca46132d7e44ccfe173ba`; tool versions in A | `thapliyalatul19` | `git clone https://github.com/thapliyalatul19/coding-agent-devtools.git`; checkout product SHA; see C | https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| Claude Code / Secret Scan | `agent-secret-scan@coding-agent-devtools` 0.1.0 | `thapliyalatul19` | `claude plugin install agent-secret-scan@coding-agent-devtools`; `/agent-secret-scan:secret-scan` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| npm / Secret Scan | `agent-secret-scan@0.1.0` | `thapliyalatul19` | `npm install -g agent-secret-scan@0.1.0`; `npx agent-secret-scan@0.1.0 preview --scope project-files` | intended package page `https://www.npmjs.com/package/agent-secret-scan` | Scheduled for launch day |
| Claude Code / Diff Review | `agent-diff-review@coding-agent-devtools` 0.1.0 | `thapliyalatul19` | `claude plugin install agent-diff-review@coding-agent-devtools`; `/agent-diff-review:review-changes` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| npm / Diff Review | `agent-diff-review@0.1.0` | `thapliyalatul19` | `npm install -g agent-diff-review@0.1.0`; `npx agent-diff-review@0.1.0 status` | intended package page `https://www.npmjs.com/package/agent-diff-review` | Scheduled for launch day |
| Claude Code / Codex Undo | `codex-undo@coding-agent-devtools` 0.1.0 | `thapliyalatul19` | `claude plugin install codex-undo@coding-agent-devtools`; `/codex-undo:undo` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| npm / Codex Undo | `codex-undo@0.1.0` | `thapliyalatul19` | `npm install -g codex-undo@0.1.0`; `npx codex-undo@0.1.0 status` | intended package page `https://www.npmjs.com/package/codex-undo` | Scheduled for launch day |
| Claude Code / Too Many Skills | `too-many-skills@coding-agent-devtools` 0.2.2 | `thapliyalatul19` | `claude plugin install too-many-skills@coding-agent-devtools`; `/too-many-skills:optimize` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| Claude Code / Hook Tester | `agent-hooks-test@coding-agent-devtools` 0.1.0 | `thapliyalatul19` | `claude plugin install agent-hooks-test@coding-agent-devtools`; `/agent-hooks-test:test-hooks` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| npm / Hook Tester | `agent-hooks-test@0.1.0` | `thapliyalatul19` | `npm install -g agent-hooks-test@0.1.0`; `npx agent-hooks-test@0.1.0 check` | intended package page `https://www.npmjs.com/package/agent-hooks-test` | Scheduled for launch day |
| Claude Code / Agent Lockfile | `agent-lockfile@coding-agent-devtools` 0.1.0 | `thapliyalatul19` | `claude plugin install agent-lockfile@coding-agent-devtools`; `/agent-lockfile:lock-check` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| npm / Agent Lockfile | `agent-lockfile@0.1.0` | `thapliyalatul19` | `npm install -g agent-lockfile@0.1.0`; `npx agent-lockfile@0.1.0 review` | intended package page `https://www.npmjs.com/package/agent-lockfile` | Scheduled for launch day |
| Claude Code / MCP OAuth Doctor | `mcp-oauth-doctor@coding-agent-devtools` 0.1.0 | `thapliyalatul19` | `claude plugin install mcp-oauth-doctor@coding-agent-devtools`; `/mcp-oauth-doctor:mcp-auth-check` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| npm / MCP OAuth Doctor | `mcp-oauth-doctor@0.1.0` | `thapliyalatul19` | `npm install -g mcp-oauth-doctor@0.1.0`; `npx mcp-oauth-doctor@0.1.0 check https://mcp.example.com/mcp` | intended package page `https://www.npmjs.com/package/mcp-oauth-doctor` | Scheduled for launch day |
| Claude Code / Permission Rules Debugger | `permission-rules-debugger@coding-agent-devtools` 0.1.0 | `thapliyalatul19` | `claude plugin install permission-rules-debugger@coding-agent-devtools`; `/permission-rules-debugger:why-prompted` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| npm / Permission Rules Debugger | `permission-rules-debugger@0.1.0` | `thapliyalatul19` | `npm install -g permission-rules-debugger@0.1.0`; `npx permission-rules-debugger@0.1.0 recent` | intended package page `https://www.npmjs.com/package/permission-rules-debugger` | Scheduled for launch day |
| Claude Code / Context Loss Check | `context-loss-check@coding-agent-devtools` 0.1.0 | `thapliyalatul19` | `claude plugin install context-loss-check@coding-agent-devtools`; `/context-loss-check:what-did-compact-drop` | pack marketplace at https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| npm / Context Loss Check | `context-loss-check@0.1.0` | `thapliyalatul19` | `npm install -g context-loss-check@0.1.0`; `npx context-loss-check@0.1.0 list` | intended package page `https://www.npmjs.com/package/context-loss-check` | Scheduled for launch day |
| Codex supported route / eight Node CLIs | Same eight package identifiers and versions listed above; no native plugin namespace claimed | `thapliyalatul19` | Source installation in C; invoke the row's `node tools/<tool>/dist/cli.js` through Codex's shell tool | https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |
| Python checkout / Too Many Skills | `too-many-skills` 0.2.2; no npm package | `thapliyalatul19` | `python tools/too-many-skills/too-many-skills.py tune --preview` | https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/too-many-skills | Scheduled for launch day |
| VS Code Marketplace / Diff Review | `thapliyalatul19.agent-diff-review` 0.1.0; display name **Diff Review for Claude Code and Codex** | `thapliyalatul19` | Until publication, `code --install-extension <reviewed.vsix>`; store command/search instructions only after the store page is live | after the store page is live | Pending submission |
| Open VSX / Diff Review | `thapliyalatul19.agent-diff-review` 0.1.0; same display name | `thapliyalatul19` | Expected compatible-editor store install after publication; editor-specific route verified by lane: pending. A local VSIX install is not Open VSX proof. | after the store page is live | Pending submission |
| GitHub composite actions / Lockfile and Secret Scan | `tools/agent-lockfile` and `tools/agent-secret-scan` at product SHA | `thapliyalatul19` | Use the committed action.yml after reviewing its inputs; no fresh action/CI execution in this phase | https://github.com/thapliyalatul19/coding-agent-devtools | Scheduled for launch day |

Not claimed as supported publication channels: npm for Too Many Skills, a published PyPI distribution, a native Codex plugin for these tools, or other editor marketplaces. Running a Claude-focused diagnostic from a Codex shell does not add Codex transcript/permission support.

### Installation and live-proof ledger

- **Actual Claude Code client registration:** version 2.1.295, nine local plugin packages loaded, the exact command names in C returned in its init event; local command exit 0, no model completion cost. This establishes discovered names, not successful public marketplace installation or every interactive workflow.
- **Final release VSIX:** `agent-diff-review-0.1.0-rc2-final.vsix`. F8 packages and installs this artifact after this documentation commit. The final engineering hand-back (`RC2-REPAIR4-REPORT.md`) supplies its SHA256, docs/source commit binding, native installed-host exit and Keep/Undo output. This committed snapshot does not pre-claim a post-commit result. The earlier VS Code 1.151.1 walk is historical evidence only; its old archive is not the designated final release artifact.
- **Live agent behavior, historical:** Permission Rules Debugger recorded 10 reference cases on Claude Code 2.1.295 and 2.1.353 (9 scored cases matched; one unknown); the 151-case matrix is not proven. Hook Tester has earlier read-only/live reference evidence, not a current live Codex trust/firing guarantee. Codex Undo hand-fed hooks and fixture restores are not a live agent session.
- **OS evidence:** current nine-suite Windows run; focused D17 Ubuntu run; final macOS confirmation and the requested CI result remain pending. Previous-candidate CI evidence must not be presented as the final product's CI result.
- **Product privacy:** raw native logs/captures can contain local paths and must remain private. Public evidence here is sanitized outcome text and commit-pinned tests; report/privacy notices do not turn raw conversation output into a safe share bundle.

### Too Many Skills public-40 benchmark

**No scoring-path rerun was required.** Comparing the rewritten base with the product commit shows changes to menu/preview/consent text, undo conflict preservation and their tests. The ranking, expansion, embeddings, index, hint, probe/measurement algorithms and benchmark programs were not changed by rounds 1–4. Additive consent logging does not change scoring. Backup/undo changes protect post-repair edits; the benchmark's scoring arms and saved synthetic input set are unchanged.

The retained public-40 run is v0.2.2, Claude Code 2.1.295, `claude-haiku-5-5`, 40 pinned public skills (39 model-invocable), one machine/run, 30 before and 30 after probes. This is historical evidence, not a newly executed final-candidate benchmark:

| Measure | Before | After |
|---|---:|---:|
| Skill-list tokens in each request | 4,100 | 780 |
| Mean first-request input tokens | 13,192 | 9,598 (-27.2%) |
| Correct skill or correct no-skill decision | 26/30 | 27/30 |
| Local router held top-2 skill hits | — | 74/77 |
| No-skill prompts nevertheless given a skill | — | 2/30 |

The 26→27 difference is within noise. Vocabulary generation varies: an earlier pass scored 71/77. No latency or hook-time figure is newly published. No private skill estate was used. Full original public benchmark commands and limits: [public-40 report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/reports/public40-20261219/report.md).

Reproduction (from `tools/too-many-skills`, with `$W` a disposable fixture directory) remains:

```text
pwsh -File benchmarks/fetch.ps1
python benchmarks/make_inputs.py --work $W
python benchmarks/router_bench.py --skills $W/skills --prompts benchmarks/public-40/prompts.jsonl --extra benchmarks/public-40/prompts-extra.jsonl --expansions $W/expansions.json --model-dir $W/models/potion-base-8M --default-floor --held --look-log $W/looks.jsonl --out $W/router.json
python benchmarks/estate_flow.py --skills $W/skills --work $W/flow --probe-prompts $W/probes.jsonl --expansions $W/expansions.json --model-dir $W/models/potion-base-8M --trim-all --router-result $W/router.json --calls-log $W/calls.jsonl --out $W/flow.json
```

Fetching/download/model steps require their own consent and network/model access. They were not rerun merely to write this report.

### Final blockers and ownership

1. F4 is **blocked: native lifecycle** on Claude Code 2.1.295. Both events precede persisted boundary identity; SessionStart(compact) also precedes PostCompact. The hook fired but no state was written. This is a failed live interoperability attempt, not missing execution or a passing test.
2. F5 is **blocked: isolation control**. The existing user-deny rules do not match the finite harmless control catalog. Native exit 3 occurred before any matrix model call. 0/151 cases scored; false-ALLOW unmeasured. The warning and tested-version list are unchanged.
3. Lane: push and one cross-platform CI run, then fill **TO BE FILLED BY LANE** fields in its last docs-only commit. macOS confirmation belongs here.
4. Lane: after CI — all changed recordings, original-capture retrieval and live slash-menu walks. Launch pages — first-reader and responsive-copy review.
5. Launch day, owner decision — public GitHub/plugin/npm/editor-store publication and store URLs. Too Many Skills has no npm package.
6. Engineering F8 packages the named final VSIX after this docs commit; the final hand-back supplies its observed walk result and hash. No extra report-content commit is needed to embed a self-referential artifact or commit hash.
7. The three design exclusions are rejected as not part of the tool. The earlier Cursor/cache/fact-note deferrals are discharged by F1–F3. The terminal cancellation residual is discharged by F7.

No push, CI run, publication, upload, main merge, history rewrite or tag move was performed by engineering. The completion template below is prepared for the lane, not sent to Sol.

## 8. Completion message for lane delivery

This is the requested delivery template, **not a sent message**. The lane fills CI/publication details and supplies the exact report commit from the engineering hand-back before sending it.

```text
RC2 READY FOR SOL

Repository: thapliyalatul19/coding-agent-devtools
Branch: rc2-1219
Final product commit SHA: 655c768797cc7a69564ca46132d7e44ccfe173ba
Report commit SHA: exact Markdown-only commit supplied in engineering hand-back
RC2 report URL: https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md (available after lane push)
CI run URL: TO BE FILLED BY LANE
CI result: TO BE FILLED BY LANE

Tools completed: nine-tool local candidate; F1/F2/F3/F6/F7 complete; F4/F5 live attempts have exact blockers
Requirements verified: section B rows marked Built and verified, limited to named evidence types
Requirements blocked: F4 installed-client boundary/event ordering; F5 missing host-deny isolation witness
Requirements deferred: none in the final engineering list; design exclusions rejected as not part of the tool
Outstanding release blockers: F4/F5 measured live gates; lane re-check/CI, replacement captures and launch-day publication

Exact slash commands verified: all nine namespaced commands in C; also /too-many-skills:run; local client registration only
npm package names confirmed: eight Node package names in C/F; Too Many Skills is not an npm package
Marketplace publication status: Scheduled for launch day / Pending submission; nothing publicly published
Diff Review editor store URLs: after the store page is live

Updated evidence URL: https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md#b-implementation-and-verification-matrix
Updated recordings or capture instructions URL: https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md#e-recording-matrix-and-reproducible-capture-instructions
Recordings requiring replacement: all changed scenes/assets listed per tool in E; editor footage held off plugin-only pages until corresponding store route is live

Safe to re-pin all nine launch pages and pack README: NO — lane must reconcile F4/F5 limits, final CI, claims and captures
```
