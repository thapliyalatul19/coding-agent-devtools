# Product facts affecting the design

This document records behavior relevant to the tool's scope. The public-set numbers below were measured on
2026-12-19 (v0.2.2, 40 pinned public skills, `claude-haiku-5-5`, 30 probes per arm, one run, one machine); the 12-18
figures are superseded. Method, commands and limits: [report](../reports/public40-20261219/report.md).

## Skill listings

Claude Code makes model-invocable skill names and descriptions available in the session. It loads a skill's full body
when that skill is used. The listing has a configurable budget, and descriptions can be shortened or omitted when the
budget is exceeded. The skill name can remain available when its description is omitted. See the
[official skills documentation](https://code.claude.com/docs/en/skills).

Claude Code also has a built-in `skillOverrides` setting. A skill can be listed by name only and remain invocable, or
be hidden from model invocation. Marketplace plugin skills are managed separately. These built-in controls are the
underlying mechanism this tool helps review and apply.

## Router boundary

The local hook can add a short suggestion to a prompt. A suggestion does not force the model to invoke a skill, and
the hook does not replace the user's request. A match may be missing or irrelevant, so the suggestion remains advisory.
Measured on the public set: right skill in the top 2 on 74/77 held prompts (96.1%), and a skill named on 2/30 held
no-skill prompts (an earlier pass of the same command scored 71/77, because the model-written vocabulary differs per run).
Command: `python benchmarks/router_bench.py --skills $W/skills --prompts benchmarks/public-40/prompts.jsonl --extra benchmarks/public-40/prompts-extra.jsonl --expansions $W/expansions.json --model-dir $W/models/potion-base-8M --default-floor --held --look-log $W/looks.jsonl --out $W/router.json`
(after `python benchmarks/make_inputs.py --work $W`).

## Measurement boundary

The text-length estimate is a local approximation, not a Claude Code measurement. The `/context` measurement reads
Claude Code output and therefore requires the CLI. First-request token usage and model skill choices require headless
model probes. The public skill files are downloaded by the benchmark fetch scripts and are not checked into this
folder. Measured with `python benchmarks/estate_flow.py --skills $W/skills --work $W/flow --probe-prompts $W/probes.jsonl --expansions $W/expansions.json --model-dir $W/models/potion-base-8M --trim-all --router-result $W/router.json --calls-log $W/calls.jsonl --out $W/flow.json`:
the skill list in the request fell 4,100 -> 780 tokens (names only remain), mean first-request input tokens 13,192 -> 9,598
(-27.2%), and the model chose the right skill (or none) on 26/30 before and 27/30 after. Hook time and near-miss
results were not measured and are not published.

Offline tests use fictional fixture skills. They cover tool behavior but are not evidence of public-set performance or
real-world demand.

## Extension behavior

The plugin's settings and hook integration are ordinary local configuration. The tool's privacy and file-change limits
are described in [SECURITY.md](../SECURITY.md). A skill file outside the locations the tool scans is outside its report.
