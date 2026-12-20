# Context Loss Check: what was run on real data

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 75 tests, 75 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Command and file observations are now checkable without user instructions. The invented fixture corpus improves from 3/5 to 4/5 usable compactions; the new observation-only fixture scores two items. All 20 pre-existing facts retained every old field value. Existing command execution lifecycle/status fields remain unchanged; additive retentionStatus and retentionMatchingExcerpt fields describe summary retention independently. Truly empty input still gets the existing note. Manual live hooks were attempted on Claude Code 2.1.295: SessionStart(compact) precedes PostCompact, and both see zero persisted boundaries. Capture refuses the missing boundary identity and writes no state. This lifecycle is blocked on that installed client; automatic registration remains off.

Primary test: [`test/fact-observations.test.mjs`](../test/fact-observations.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/context-loss-check:what-did-compact-drop`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

## Real-data run
- Source: 51 real compactions from the author's own Claude Code sessions, read-only.
- Result: usable 51 of 51 at the release commit (27 of 51 before two fixes). The 24 formerly empty rows now hold 504 facts; the 27 previously usable rows are unchanged.
- The two fixes: (1) a summary whose analysis quotes the tag names is no longer dropped; (2) subagent transcript files are scored.

## First output
- 75 ms, measured piped (not a terminal) on Windows.

## Continuous integration
- CI: 18 of 18 jobs green on Windows, macOS and Linux with Node 22 and Node 24 (the run also carries a few Python jobs), and the CI also checks that a fresh build equals the committed dist.

## Named residuals
- In this build (0.1.0, measured on the same 51 compactions): the "no checkable instructions, decisions or tasks" note also prints on 7 of 51 compactions that hold only command or file facts.
- Retention accuracy on real compactions is still not measured; "usable" means the tool extracted something checkable, not that its verdicts were checked by hand.
