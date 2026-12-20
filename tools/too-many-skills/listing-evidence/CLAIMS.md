# too-many-skills README claims (v0.2.2)

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 94 tests, 94 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Terminal conflict cancellation now ends with Cancelled; no files changed. It preserves all bytes and the existing exit-1 contract. Genuine restore mismatches still say Restore did NOT verify. Preview, safe repair, repair/Undo/Done choices and cost disclosure retain their prior behavior. The ranking, expansion, embedding, index and benchmark scoring paths are unchanged; no new model benchmark run was needed.

Primary test: [`tests/test_tune.py`](../tests/test_tune.py). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/too-many-skills:optimize`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

Each figure in the README traced to the run that produced it. Source for every row: `reports/public40-20261219/report.md` unless named.

| # | claim | verdict | evidence |
|---|---|---|---|
| 1 | Skill list in every request 4,100 -> 780 tokens | TRUE | report.md, Result table, row 1 |
| 2 | Mean first-request input tokens 13,192 -> 9,598 (-27.2%) | TRUE | report.md, Result table, row 2 |
| 3 | Right skill, or none when none fits, 26/30 -> 27/30 | TRUE | report.md, Result table, row 3; within noise (Limits) |
| 4 | Router right skill in top 2 on 74/77 held prompts | TRUE | report.md, Router section; an earlier pass scored 71/77 |
| 5 | Router named a skill on 2/30 no-skill prompts | TRUE | report.md, Router section |
| 6 | `uninstall` restores the config byte for byte | TRUE | report.md, Misses section ("40 files, true") |
| 7 | It does not make Claude Code faster; no latency figure published | TRUE | README Speed section; hook_time.py not rerun (report.md, Not measured) |
| 8 | Earlier 12-18 figures | WITHDRAWN | superseded by the 12-19 run; not quoted anywhere in the README |
| 9 | Menu, hint and side-effect statements | TRUE | fixture transcripts in `reports/v0.2.2/` named beside each statement in the README |
