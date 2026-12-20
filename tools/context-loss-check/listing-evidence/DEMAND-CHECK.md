# Context Loss Check: demand check

Verified: 2026-12-18. **Ten primary reports verified; recurring pain supported; demand for this particular tool unvalidated.**

Product scope assumed for this check: a local heuristic comparison of instructions, decisions and tasks with a summary or handoff; possible contradictions; preview-only restoration. This research does not establish implementation behavior, model memory, semantic correctness, or release readiness.

## Method and source limits

Goal: verify ten distinct primary public issue reports about lost instructions or decisions after Claude Code compaction or handoff, and three existing alternatives or built-in approaches. Limits: at most six targeted searches; original issues and pages opened before counting; no outreach, login, private transcript, installation or live model call; recurring pain assessed separately from demand for this particular tool; no claim of user validation or downloads; copied snippets kept minimal.

What was actually done: two targeted GitHub searches, then direct reads of all ten original issue bodies and three alternatives' primary documentation. No browser login, outreach, installation, private data access or model calls.

Searches, both scoped to the public `anthropics/claude-code` repository and sorted by comments:

1. `repo:anthropics/claude-code is:issue compaction in:title`
2. `repo:anthropics/claude-code is:issue "lost" "context" in:title`

Selection excluded API/compaction failures without instruction or working-state loss, UI-history-only complaints, and unrelated uses of "context." Issue dates and status were read live. Comments were not inspected; closed does not mean independently confirmed fixed. The sample is purposive, not representative, and does not measure prevalence. Ten distinct reporting accounts do not imply ten distinct root causes.

## Ten verified original reports

| # | Source; opened; status on verification date | Supported reported pain | Relevance and limitation |
|---|---|---|---|
| 1 | [Project-context instructions lost — #9796](https://github.com/anthropics/claude-code/issues/9796); 2025-10-17; closed | Reporter describes losing task tool, environment, and workflow instructions after compaction, with before/after examples. | Supports checking preservation of explicit instructions. The custom `project-context.md` filename is not itself proof of an automatically loaded instruction source; the reported universal failure rate was not reproduced. |
| 2 | [CLAUDE.md path guidance ignored — #19471](https://github.com/anthropics/claude-code/issues/19471); 2026-01-20; closed | In a multi-project workspace, the reporter says post-compaction skill searches ignored specified project paths and needed repeated correction. Version 2.0.76. | Supports retaining exact paths and operational constraints. The quoted exchange also says instructions were present but skipped: this may be adherence failure, which a missing-text check cannot prove or fix. |
| 3 | [Re-reading CLAUDE.md needed after compaction — #6354](https://github.com/anthropics/claude-code/issues/6354); 2025-08-22; open | Reporter says project-specific operational behavior drifted after compaction and improved after an explicit re-read. Version 1.0.88. | Supports a recovery/checkpoint workflow. This is an old self-report without a controlled transcript comparison; open status does not establish current reproduction. |
| 4 | [Old plans return after compaction — #12505](https://github.com/anthropics/claude-code/issues/12505); 2025-11-26; open | Reporter says repeated compactions cause old plans to resurface even after the user rejects them as stale. Version 2.0.54. | Supports distinguishing current and superseded decisions. The body is brief and has no concrete plan pair or diagnostic trace. |
| 5 | [Active skill context lost — #13919](https://github.com/anthropics/claude-code/issues/13919); 2025-12-13; closed | Reporter describes losing active skill identity/procedures, repeating mistakes, and unsuccessful recovery instructions; supplies a proposed skill-marker reproduction. Version 2.0.69. | Supports preserving active-procedure references. Productivity estimates and compaction thresholds are reporter claims, not measurements validated here. |
| 6 | [Summary restores the wrong next action — #24792](https://github.com/anthropics/claude-code/issues/24792); 2026-02-10; closed | Reporter provides an exchange where an agent starts preparing a commit after compaction instead of continuing API tests, then loses testing-tool/environment details. Version 2.1.38. | Strong fit for current task, chronology, and authorization distinctions. The posted exchange supports the complaint but does not establish the summarizer's root cause or comparative detection accuracy. |
| 7 | [Active plan no longer consulted — #24686](https://github.com/anthropics/claude-code/issues/24686); 2026-02-10; closed | Reporter says a plan remained on disk but the agent stopped consulting it after compaction, misinterpreted tasks, and reported success. Version 2.1.7. | Supports keeping references to the current plan. The agent's claim that plans were deleted is not accepted as fact; the linked Reddit discussion was not used as additional evidence. |
| 8 | [Remote-control task ID omitted — #60526](https://github.com/anthropics/claude-code/issues/60526); 2026-05-19; closed | Reporter says compaction dropped the identifier needed to reference an active remote-control task and asks for structured task IDs/status in summaries. | Supports retaining exact identifiers and in-flight state. No version or raw trace is supplied; finding an ID in text cannot prove that the underlying process/session still exists. |
| 9 | [Restart loses debugging handoff — #39663](https://github.com/anthropics/claude-code/issues/39663); 2026-03-27; closed | Reporter describes repeated investigations after suggested restarts and asks to save diagnoses, completed changes, and remaining work first. | Direct handoff-pain evidence. This concerns restart/session continuity, not necessarily compaction, and its claim of permanent loss is not independently established. |
| 10 | [Idle compaction discards instructions and decisions — #98747](https://github.com/anthropics/claude-code/issues/98747); 2026-10-01; closed | Reporter describes seven idle-compacted sessions after a version update, loss of exact instructions/decision rationale/methods, and manual reconstruction from retained transcripts. Version 2.1.286. | Recent, direct fit for comparing original grounding with a summary. Counts and diagnosis are self-reported; the original transcripts remained on disk, so this is loss from active context rather than demonstrated deletion. Closed 2026-10-06; resolution comments were not read. |

## Three verified alternatives or built-in approaches

| Approach | Primary source and documented overlap | Limits of this comparison |
|---|---|---|
| Persistent instructions and auto memory | [Official memory documentation](https://code.claude.com/docs/en/memory) describes CLAUDE.md instructions and model-written memory across sessions. Its compaction troubleshooting section says project-root CLAUDE.md is re-injected; nested/path-scoped instructions reload on demand. | These are documented mechanisms, not enforcement guarantees. Some historical complaints may now have built-in remedies. Documentation was read; behavior was not executed or audited. |
| Focused compaction instructions | [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works#when-context-fills-up) documents a Compact Instructions section or a focused `/compact` request to influence preservation, while acknowledging possible loss of detailed earlier instructions. | Directly overlaps with preventing summary loss. The inspected section does not establish a deterministic before/after completeness check; that is a possible distinction, not a verified market-wide absence. |
| `nrzz/claude-code-handover` | [Current project README](https://github.com/nrzz/claude-code-handover/blob/main/README.md) documents HANDOVER.md, a dated decision log, automatic import/recall, a context guard, and handover/recall commands. | Strong overlap in continuity and restoration. The documented workflow also installs hooks and settings and indexes transcripts; none were installed or run. Author-reported tests and savings were not independently verified. Read README blob: `a42286c892b56dba6267552f761fa3fd2435a0e5`. |

## Overlap and demand conclusion

**Supported:** different reporters describe recurring historical loss of explicit instructions, current plans, exact identifiers, and task sequence after compaction or restart. Several describe manual re-reading or reconstruction. Those are credible problem-discovery signals.

**Inference, not user validation:** a small, inspectable comparison could help a user notice omitted constraints, stale decisions, or missing next steps before continuing. Its plausible contribution is reviewing a proposed summary/handoff, alongside existing persistence and recall mechanisms. It should not claim to recover all context or guarantee future adherence.

**Unvalidated:** demand for Context Loss Check itself, willingness to install/pay, downloads, adoption, time saved, false-positive/false-negative rates, semantic contradiction detection, or superiority to the three alternatives. No reporter tried this candidate as part of this research. Most counted issues are closed or concern older versions; the sample does not prove a current widespread defect.

A local heuristic can flag possible textual omissions while missing paraphrases, chronology, negation, and superseded instructions. Preview-only restoration still needs the user to determine which statements remain valid and authorized. Those limits follow from the assumed product scope.

Research result: **10 original reports read, 3 alternatives/approaches verified, 2 of 6 searches used.** No source-count gap remains. Comparative usefulness and actual user demand remain open; this report grants no approval of any kind for installation, outreach or release.
