# Too Many Skills: what was run on real data

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 94 tests, 94 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Terminal conflict cancellation now ends with Cancelled; no files changed. It preserves all bytes and the existing exit-1 contract. Genuine restore mismatches still say Restore did NOT verify. Preview, safe repair, repair/Undo/Done choices and cost disclosure retain their prior behavior. The ranking, expansion, embedding, index and benchmark scoring paths are unchanged; no new model benchmark run was needed.

Primary test: [`tests/test_tune.py`](../tests/test_tune.py). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/too-many-skills:optimize`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

## Real-data run
- Source: the 40 pinned public skills in `benchmarks/public-40/` (fetched, sha256 verified 40/40; 39 model-invocable), measured 2026-12-19 with v0.2.2, `claude-haiku-5-5`, Claude Code 2.1.295, Windows 11.
- Result: skill list in every request 4,100 -> 780 tokens; mean first-request input 13,192 -> 9,598 tokens (-27.2%); right skill, or none when none fits, 26/30 -> 27/30.
- Router (no model call): right skill in the top 2 on 74/77 held prompts; named a skill on 2 of 30 no-skill prompts.
- Undo: after the run, `uninstall` restored the scratch config byte for byte (40 files).
- Full commands, misses and limits: `reports/public40-20261219/report.md`.

## Not measured
- Latency and hook time: no figure is published.
- Any private skill set: never used.

## Named residuals
- One run, one model, one machine: the 26 -> 27 change is within noise.
- The router score depends on the vocabulary the model writes (71/77 and 74/77 on two passes of the same command).
