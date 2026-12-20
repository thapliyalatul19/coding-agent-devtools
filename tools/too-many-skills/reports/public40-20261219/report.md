# Public benchmark rerun with v0.2.2 — 2026-12-19

The 12-18 public figures (first-request input tokens and the router and probe rows beside them) are **superseded**
by this run. Do not quote them. Files in this folder: `numbers.json` (whole-flow output),
`router.json` (router result), `flow.log` (run log).

Set: the 40 pinned public skills of `benchmarks/public-40/` (all 40 downloaded, sha256 verified 40/40; 39 are
model-invocable). Model: `claude-haiku-5-5`, Claude Code 2.1.295 on Windows 11, one run per prompt per arm,
60 headless probes (30 prompts before, the same 30 after), plus 4 vocabulary-expansion calls on a first pass and 1 on
the second. Total wall time of the measured runs: about 20 minutes. One machine, one run: a single flip of a probe is
within noise.

## Commands (run from `tools/too-many-skills`; `$W` is any scratch folder)

```
pwsh -File benchmarks/fetch.ps1                      # FETCHED 40/40 sha-ok 40
python benchmarks/make_inputs.py --work $W           # expansions, embedding model, skills folders, 30 probe prompts
python benchmarks/router_bench.py --skills $W/skills --prompts benchmarks/public-40/prompts.jsonl \
  --extra benchmarks/public-40/prompts-extra.jsonl --expansions $W/expansions.json \
  --model-dir $W/models/potion-base-8M --default-floor --held --look-log $W/looks.jsonl --out $W/router.json
python benchmarks/estate_flow.py --skills $W/skills --work $W/flow --probe-prompts $W/probes.jsonl \
  --expansions $W/expansions.json --model-dir $W/models/potion-base-8M --trim-all \
  --router-result $W/router.json --calls-log $W/calls.jsonl --out $W/flow.json
```

`make_inputs.py` is new in this run. It makes the inputs the older run had but did not ship: the vocabulary expansion
(written by the model, so its wording differs run to run), the public embedding model, the skills copied into folders
named by each skill's own name (the model sees the folder name), and the 30 probe prompts (the first 20 skill prompts
and first 10 no-skill prompts of the held half of `prompts.jsonl`, in file order).

## Result (30 probe prompts, before vs after)

| measure | before | after | change |
|---|---|---|---|
| Skill list in every request (tokens, `/context`, this set's skills only) | 4,100 | 780 | -81.0% |
| First-request input tokens, mean over 30 probes | 13,192 | 9,598 | -27.2% |
| Model invoked the right skill (or none when none fits) | 26/30 (86.7%) | 27/30 (90.0%) | |
|   slice: skill prompts | 16/20 | 17/20 | |
|   slice: no-skill prompts | 10/10 | 10/10 | |
| Total input tokens over the 30 probes | 627,763 | 462,496 | -26.3% |
| Of which cache reads | 428,797 | 369,194 | |
| Cost reported by Claude Code, 30 probes (USD) | 0.0584 | 0.0351 | |

After the change the 39 skills are still listed by name (name-only), so the list is 780 tokens, not zero.

## Router (no model call; `router_bench.py` above)

- Held prompts with a skill: right skill in the top 2 on 74/77 (96.1%). First split 36/39, extra split 38/38.
- Held no-skill prompts where the router named a skill anyway: 2/30.
- Floor: the shipped default (fused 0.58, fused_second 0.6, question 0.8, tie 0.03), not tuned on these prompts.
- A first pass of this run, where the model's expansion parsed for only 37 of 39 skills, scored 71/77 (92.2%) on the
  same command. The router depends on the expansion the model writes; that spread is real.
- Hook time per prompt inside the flow run (new process, 20 prompts, busy machine, not the published method):
  p50 69.8 ms, p95 87.4 ms. `benchmarks/hook_time.py` was not rerun, so no hook-time figure is published.

## Misses

- Model probes, before: canvas-design, discernment-nudge, dispatching-parallel-agents, ponytail (model called nothing).
- Model probes, after: discernment-nudge, dispatching-parallel-agents, doc-coauthoring (model called nothing).
- Undo: after the run `uninstall` restored the scratch config byte for byte (40 files, true).

## Not measured, so not published

- The 21 near-miss no-skill probes and the 51-probe set of the 12-18 run: that prompt file is not in the repository;
  this run uses 30 probes built from `prompts.jsonl`.
- Hook time with `benchmarks/hook_time.py`.
- Any private skill set. Never used.

## Run that was thrown away

A first flow run used the fetched folder names (`anthropic-docx`, ...) as skill names, so the model's answers could not
match the prompts' labels (a naming defect of the harness, not of the tool). It was discarded and rerun from
`make_inputs.py`'s renamed folders; its numbers are not used.

## Limits

- 30 probes, one run each, one model, one machine. The change in right answers (26 -> 27) is within noise.
- Token counts include whatever the tool-only probe setup sends (stubbed skill bodies, only the Skill tool allowed).
- The router is a suggestion; it may miss a skill or name one that does not fit.
