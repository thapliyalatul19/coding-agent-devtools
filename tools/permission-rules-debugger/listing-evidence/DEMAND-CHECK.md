# Permission Rules Debugger — source-backed demand check

Verified on 2026-12-18. Disposition: **qualitative problem evidence confirmed; demand for this particular tool remains unvalidated**.

Ten distinct primary GitHub issue bodies describe permission diagnosis or repeated-approval pain. Three close existing alternatives were verified from their current primary documentation. These sources support a recurring problem category, but do not show that reporters tried Permission Rules Debugger, want another tool, would install it, or would pay for it. This is not a release, security, or permission-enforcement approval.

## Method and scope

Public GitHub repository searches, issue reads and repository-file reads were used. The official Claude Code documentation was read as a web page. No account-management actions, posts, local product-source edits, reads of the author's real settings, or private transcript access occurred.

Six focused searches were used, below the cap of twelve:

1. GitHub issues: `repo:anthropics/claude-code is:issue permissions prompts allow`, sorted by comments. Too broad; unrelated results were excluded.
2. GitHub repositories: `claude permission analyzer`. No close comparator was selected from these results.
3. GitHub issues: `repo:anthropics/claude-code is:issue permission in:title`, sorted by comments. Main discovery set.
4. GitHub repositories: `claude permissions in:name`. Discovered audit/config alternatives.
5. GitHub issues: `repo:anthropics/claude-code is:issue "permission" "debug" in:title,body`, newest first. Recent coverage check; unrelated reports excluded.
6. GitHub issues: `repo:anthropics/claude-code is:issue permission in:title`, newest first. Recent coverage check.

All ten counted reports below were separately fetched and their complete issue bodies read. Status and opening date come from the live connector response. Comment threads were not read, and no claimed bug was independently reproduced. A closed issue is not treated as proof of a fix. Selection by relevance and comment count is purposive and biased; it is not a representative sample or a measure of prevalence. The ten reports have ten distinct reporting accounts, but overlapping complaints may share underlying causes.

## Ten verified primary problem reports

| # | Primary source; opened; current status | Supported pain in the issue body | Diagnostic relevance and evidence limit |
|---|---|---|---|
| 1 | [Repeated prompts after choosing always allow — #11380](https://github.com/anthropics/claude-code/issues/11380); 2025-11-10; closed | Windows/PowerShell reporter describes repeating directory/read approvals despite trying local and global permissions. Version 2.0.36. | Supports confusion over persistence and settings scope. The reproduced prompt offers session approval, so the reporter's expectation of permanence may be part of the problem; this does not establish a current regression. |
| 2 | [Compound command prompt identifies cd — #28240](https://github.com/anthropics/claude-code/issues/28240); 2026-02-24; open | Reporter says `cd` plus Git staging/commit operations repeatedly prompts for `cd:*`, rather than the meaningful Git operation, and cannot be approved for the session. Windows, version 2.1.52. | Supports constituent-level explanations and working-directory context. Open status does not prove the behavior persists on current versions; the asserted regression was not reproduced here. |
| 3 | [Request to match each compound-command component — #16561](https://github.com/anthropics/claude-code/issues/16561); 2026-01-07; closed | Reporter supplies allow rules and a `cd`/Git example, asks for per-component matching, and describes avoiding compound calls or widening patterns as workarounds. | Explicit request for understandable matching and fewer broad workarounds. It is a historical feature request; its explanation of the implementation is the reporter's theory, not an independently established engine fact. |
| 4 | [Plan-agent WebSearch auto-denied in dontAsk — #11881](https://github.com/anthropics/claude-code/issues/11881); 2025-11-18; closed | Reporter sees a dontAsk refusal in a plan agent despite believing bypass permissions was enabled. macOS, version 2.0.45. | Supports separating parent intent, effective agent mode, and observed refusal. The report uses inconsistent bypass-flag wording and provides limited logs; no causal diagnosis or current defect is claimed. |
| 5 | [VS Code local settings appear ineffective — #15921](https://github.com/anthropics/claude-code/issues/15921); 2025-12-31; closed | Windows reporter describes Bash/Write/Edit prompts despite settings and multiple initial modes, contrasts reads with writes, and explicitly asks which configuration controls which operations. VS Code extension 2.0.75. | Strong evidence of settings/mode diagnosis pain and attempted troubleshooting. The proposed two-path implementation explanation is speculation; some expected behavior conflates tool types and modes. Closed 2026-12-04, without closure comments inspected. |
| 6 | [User permissions not inherited by skills/subagents — #18950](https://github.com/anthropics/claude-code/issues/18950); 2026-01-18; open | Reporter says commands approved in the main conversation prompt inside a skill and describes dozens of approvals plus adding workspace rules as a workaround. macOS, version 2.1.12. | Supports displaying role/skill scope and provenance rather than assuming one settings context. Some examples contain arguments absent from exact allow entries, so the body alone does not establish an inheritance bug. |
| 7 | [Global allow rule does not explain ls prompt — #18160](https://github.com/anthropics/claude-code/issues/18160); 2026-01-14; open | Reporter supplies `Bash(ls *)`, an `ls` call into the Claude config directory, symlinked settings context, and questions about wildcard syntax and tilde/path behavior. | Particularly direct evidence of a need to explain near matches and path/context checks. The version is described only as current on that date; proposed causes are unverified. |
| 8 | [ANSI-C quoting rationale appears wrong — #28174](https://github.com/anthropics/claude-code/issues/28174); 2026-02-24; closed | Reporter provides a shell pipeline and a permission prompt attributing it to ANSI-C quoting, disputes that rationale, and notes uncertainty about exact triggering criteria. macOS/Bedrock, version 2.1.50. | Supports accurate explanations and uncertainty rather than merely counting prompts. Closed with a stale label; this is not proof of a product fix or of the reporter's parsing theory. |
| 9 | [Curl wildcards still require approvals — #2719](https://github.com/anthropics/claude-code/issues/2719); 2025-06-29; open | Reporter describes accumulating many curl allow patterns, interrupted API workflows, and continued prompts for example calls. Version 1.0.35. | Supports syntax linting and diagnosis before adding broader grants. The listed patterns mix valid-looking and questionable forms, and include a pipeline; the report is old and contains unrelated error output. It does not prove every listed pattern should work. |
| 10 | [Skill allowed-tools reported active but Bash denied — #14956](https://github.com/anthropics/claude-code/issues/14956); 2025-12-21; closed | Reporter supplies a skill permission, successful skill invocation metadata, a subsequent approval-required result in print mode, and a broader global-rule workaround. It also reports confusion about the user settings filename. Version 2.0.75. | Supports comparing recorded context with the attempted call and explaining scope. It does not establish current behavior or validate the claim that the attempted command exactly matches the grant; closed 2026-11-28. |

**Recent spot-check, not counted as an eleventh strong report:** [#117995](https://github.com/anthropics/claude-code/issues/117995), opened 2026-12-16 and currently open, reports missing permission-selection/always-allow options for sessions started through the Projects beta main chat. Its body is very short and the issue is labeled needs-info. This shows a recent complaint in an adjacent surface; it is insufficient to validate a root cause or show that an offline rule debugger would resolve it. Recent searches also surfaced UI-focus, voice, browser, microphone, and remote-approval requests, which were excluded from the ten because they are outside the proposed rule-diagnosis focus.

## Three nearest verified alternatives

### 1. Claude Code's built-in `/permissions`

[Official permissions documentation](https://code.claude.com/docs/en/permissions#manage-permissions) describes a dialog listing permission rules and their originating settings files, with additions/removals taking effect on the next tool call. The same page documents modes, rule precedence, and matching. This is a direct substitute for basic rule inspection and configuration. The inspected documentation does not present the dialog as a transcript replay or historical diagnostic report. That observation is limited to this page; it is not proof that Claude Code has no other diagnostic facilities. No interactive session was run.

### 2. `nrzz/claude-permission-doctor`

The public repository exists and was returned as unarchived. Its [current README](https://github.com/nrzz/claude-permission-doctor/blob/main/README.md) documents `show`, `why`, `lint`, `suggest`, and `restore`; Bash and PowerShell explanations; rule/file attribution; transcript-derived proposals; and optional backed-up settings edits. This is the closest direct comparator, not merely a similarly named project. The README also describes binary/oracle comparisons, but those are the author's reported results and were not rerun or audited here.

Its own limitations state that `why` assumes default/Manual mode; several runtime, managed, hook, and command-line settings layers are not read; and some platform/version behaviors remain unverified. These are possible comparison dimensions, not evidence that our candidate handles them better. No install, model invocation, benchmark, or settings write was performed.

Read README blob: `03252a61cd1be7c738f8e3c87243570f3f4c5a52`.

### 3. `volleio/claude-permissions-audit`

Its [README](https://github.com/volleio/claude-permissions-audit/blob/main/README.md) and [skill source](https://github.com/volleio/claude-permissions-audit/blob/main/SKILL.md) describe an interactive Claude Code audit: scan global/project/local settings, flag broad or duplicate entries and credential exposure, propose changes, and apply accepted edits with backups. Discover mode generates scoped suggestions for CLI tools. This overlaps directly with linting, rule hygiene, and suggestions, but is documented as a model-driven skill rather than an independently validated deterministic replay engine.

The optional logging hook records successful Bash calls; the source explicitly limits secret redaction, omits denied/failed calls, and warns about rewritten-command interpretation. Its rules and risk ratings are author guidance, not verified enforcement semantics. Only documentation/source was inspected; the skill and hook were not installed, executed, or adopted.

Read README blob: `751bd71e745a12ebf2d879e86916379f5bb67702`; skill blob: `e2c49e1daff7d34a7e01b16b5eac64a21824b420`.

**Other verified candidate, not ranked in the nearest three:** [MikeVeerman/claude-permissions](https://github.com/MikeVeerman/claude-permissions/blob/main/README.md) is documented as a curated settings configuration aimed at reducing repeated approvals. Its README was read, but it is a policy preset rather than a diagnostic tool, so the closer audit skill was selected. Its safety claims and grant patterns were not validated, and no configuration was copied.

## What this evidence supports

- **Problem category:** repeated approvals and uncertainty about why a rule did not apply are directly reported across different authors, versions, platforms, and execution contexts.
- **Useful diagnostic questions:** which source file and rule participated; which command constituent or path caused the outcome; which mode/role context was actually recorded; whether the evidence is a historical observation or a current-settings simulation. These are inferred product opportunities from the reports, not customer requirements already validated with users.
- **Competitive constraint:** generic rule listing, matching explanations, linting, and transcript suggestions already have a close documented substitute. Claiming a new category or a unique feature set is unsupported by this check.
- **Potential differentiators requiring proof:** explicit mode/role evidence and UNKNOWN states; demonstrated agreement with the intended installed version; safe, transparent handling of transcripts/cache contents; and clearer answers on representative failure cases. The three pre-review defects and remaining conformance gates mean these cannot yet be presented as established advantages.

## What remains unvalidated

No downloads, active users, willingness to pay, adoption intent, successful use of our tool, reduction in support burden, comparative accuracy, or willingness to replace existing alternatives was measured. Issue counts and comment counts were not used as demand estimates. Several reports are old or closed, and some complaints may reflect expected semantics rather than bugs. Current links were verified; current persistence of each problem was not.

The finite evidence gate for this task is met: ten distinct primary reports read, three verified nearby alternatives compared, links and limitations retained. Product demand and release readiness remain separate open gates. A subsequent author-authorized usability comparison using representative cases and existing alternatives would be needed to test whether this tool provides a meaningful benefit; this report does not authorize outreach or live calls.
