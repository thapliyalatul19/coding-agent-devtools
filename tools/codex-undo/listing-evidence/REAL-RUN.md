# Codex Undo: what was run on real data

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 71 tests, 69 passed, 2 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Successful hook observations are recorded even when content is unchanged. Snapshot and capture times use local offsets. Bare undo previews, warns about later human edits, and applied rollback offers Redo. Hand-fed hook evidence is distinct from a live client lifecycle.

Primary test: [`test/restore.test.mjs`](../test/restore.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/codex-undo:undo`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

## Real-data run
- Result: a real restore was byte-identical to the original.

## First output
- 77 ms (`list`), measured piped (not a terminal) on Windows.

## Continuous integration
- CI: 18 of 18 jobs green on Windows, macOS and Linux with Node 22 and Node 24 (the run also carries a few Python jobs), and the CI also checks that a fresh build equals the committed dist.

## Named residuals
- None.
