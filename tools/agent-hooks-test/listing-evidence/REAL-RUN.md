# Hook Tester: what was run on real data

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 74 tests, 74 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Inspection remains read-only; run/test explicitly execute selected scripts with user permissions. Case-only matcher corrections show a simulated effect without executing scripts. Physical duplicate settings files are deduplicated while provenance and policy scopes remain visible.

Primary test: [`test/rc2.test.mjs`](../test/rc2.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/agent-hooks-test:test-hooks`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

## Real-data run
- Source: the author's own Claude Code and Codex hook settings, read-only.
- Result: 54 real hooks examined.

## First output
- 678 ms, measured piped (not a terminal) on Windows.

## Continuous integration
- CI: 18 of 18 jobs green on Windows, macOS and Linux with Node 22 and Node 24 (the run also carries a few Python jobs), and the CI also checks that a fresh build equals the committed dist.

## Named residuals
- The Codex hook states "trusted" and "changed since trusted" were not exercised against a real Codex install. The README names this in its Limits section, and says live Codex hook firing was not run.
