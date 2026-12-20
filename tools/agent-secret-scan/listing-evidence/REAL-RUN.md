# Secret Scan: what was run on real data

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 88 tests, 87 passed, 1 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

The combined project/date/header test runs scan, redact --dry-run and redact with identical --project-only --days 7 scope. Project A recent files change with recovery copies; project B, the 60-day-old transcript and the unreadable-header file remain byte-identical. Unreadable or missing-project session headers now produce an explicit skipped-session note without widening scope. Guided preview/apply remains a separate staged/log/project-files workflow; the combined transcript/date proof exercises the legacy scoped cleanup commands.

Primary test: [`test/combined-scope.test.mjs`](../test/combined-scope.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/agent-secret-scan:secret-scan`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

## Real-data run
- Source: the author's own Claude Code and Codex folders, read-only. `redact` was run on copies only.
- Result: 25,338 files (23.78 GB) scanned, 1,036 findings. Finding text is not reproduced here.

## First output
- 3.58 s silent when piped (`--project-only` on a 10-file scope); a terminal gets a progress bar, and a non-terminal run prints a progress line every 5 s.

## Continuous integration
- CI: 18 of 18 jobs green on Windows, macOS and Linux with Node 22 and Node 24 (the run also carries a few Python jobs), and the CI also checks that a fresh build equals the committed dist.

## Named residuals
- The 3.6 s of silence before the first piped line is a named residual against the first-output target. It was not repaired; the README names it as a known limit.
- Authorization-header rules produce false positives. The rules were left untouched.
- Localhost URL passwords are held back as low confidence, and `user:user` style passwords were not reported in the checked forms. The README now says not to assume such passwords are hidden, since some are reported at high confidence.
- One masked secret in the project scope was not identified.
