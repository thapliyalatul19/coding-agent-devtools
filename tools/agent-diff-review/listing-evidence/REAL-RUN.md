# Agent Diff Review: what was run on real data

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 62 tests, 62 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Available comparisons auto-open once per window; explicit Open and Cancel-first deletion warnings remain. The final release artifact is agent-diff-review-0.1.0-rc2-final.vsix. Packaging and the clean-profile installed Keep/Undo walk run after this documentation commit, as required by the release order. The final engineering hand-back supplies the observed result, exact source/docs commit, artifact SHA256 and installed-byte comparison. This documentation snapshot does not fabricate that post-commit result.

Primary test: [`test/extension.test.mjs`](../test/extension.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/agent-diff-review:review-changes`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

## Real-data run
- Source: an independent validation walk of the packaged extension (a built .vsix whose dist matched the committed dist).

## First output
- 72 ms, measured piped (not a terminal) on Windows.

## Continuous integration
- CI: 18 of 18 jobs green on Windows, macOS and Linux with Node 22 and Node 24 (the run also carries a few Python jobs), and the CI also checks that a fresh build equals the committed dist.

## Named residuals
- Recovering a deleted created file with Ctrl+Z was not proven in the editor UI. The README makes no Ctrl+Z claim; it says only that the deletion cannot be recovered with this tool's own Undo.
