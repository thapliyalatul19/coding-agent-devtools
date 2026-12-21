<!-- launch-top -->
[![Too Many Skills: Find the skills Claude Code can’t read.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/banner.png)](#install)

# Too Many Skills: Find the skills Claude Code can’t read.

Find skill descriptions Claude Code cannot read and preview repairs before changing files.

## Which skill descriptions can’t Claude Code read?

When Claude Code cannot read a skill description, you can spend time rewriting a prompt that was never the problem.

**Install:** [Claude Code](#claude-code)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/too-many-skills/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/too-many-skills)

**On this page:** [Demo](#demo) · [Features](#what-each-choice-changes) · [Getting started](#use-it-one-command-then-answer-a-menu) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.2.2](https://img.shields.io/badge/Claude%20Code%20plugin-0.2.2-D97757)](#install) ![Python 3.9+](https://img.shields.io/badge/Python-3.9%2B-3776AB) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** No telemetry · Nothing sent to us · The model download and Claude calls are optional and asked first · Open source

> The preview leaves files unchanged. Check the proposed edits before applying any repair.

## What you can use it for

*The skill is installed. Claude Code cannot read its description.*

- **Find broken descriptions**
- **Preview each repair**
- **Undo in one step**

**How this differs:** A local repair can fix unreadable descriptions without changing skill bodies or enabling prompt routing.

## Install

### Claude Code

Requires Claude Code 2.1.295 or later and Python 3.9 or later.

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install too-many-skills@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### Python checkout

There is no npm package. If you prefer the terminal, follow [Use it](#use-it-one-command-then-answer-a-menu) for the Python checkout and preview command.

### First useful result

Run `/too-many-skills:optimize` inside Claude Code. You will see the report and proposed repairs before choosing an action.

Choose the safe repair only after reviewing it, or choose Done to leave files unchanged. Restart Claude Code after a repair. Undo is available; if a later edit conflicts, Cancel or Keep lets you preserve it.

Details and first run: [Use it](#use-it-one-command-then-answer-a-menu).

## Demo

[![Too Many Skills — Fix descriptions. Keep later edits.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/too-many-skills.png)](#demo)

### Repair two unreadable descriptions

A sample estate of 40 skills contains two unreadable descriptions.

**Result:** The tool reports the problem and previews repairs, restoring readable descriptions without changing the measured 320-token list. When the user later undoes the repair, they can keep a file edited in the meantime.

[![Repair two unreadable descriptions · Command line · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/too-many-skills/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/too-many-skills/wide.mp4)

*Command line · Sample data* · [Watch 54.9 s](https://extensions.flowmarshal.ai/launch-media/too-many-skills/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/too-many-skills/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/too-many-skills/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/too-many-skills/vertical.mp4)

<details>
<summary>View 3 screenshots at full size</summary>

[![The report marks descriptions that Claude Code cannot read.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/too-many-skills/primary-report.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/too-many-skills/primary-report.png)

*The report marks descriptions that Claude Code cannot read.*

[![The tool shows the proposed repairs before the user chooses an action.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/too-many-skills/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/too-many-skills/primary.png)

*The tool shows the proposed repairs before the user chooses an action.*

[![Undo detects a file edited since the repair and offers to keep the later change.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/too-many-skills/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/too-many-skills/secondary.png)

*Undo detects a file edited since the repair and offers to keep the later change.*

</details>

## How it works

Claude Code includes skill names and descriptions in requests.

Too Many Skills can:

- Check for broken skill descriptions and report long or rarely used skills.
- List selected skills by name only and suggest a matching skill through a local hook.
- Undo its changes in one step.

## Benchmark status

Measured 2026-12-19 with v0.2.2 on the 40 pinned public skills (39 model-invocable), `claude-haiku-5-5`, Claude Code
2.1.295, Windows 11, 30 probe prompts run once before and once after. Full report, misses and limits:
[reports/public40-20261219/report.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/reports/public40-20261219/report.md). Earlier figures are superseded and
are not quoted. One run on one machine; treat the differences as indicative, not exact.

| measure | before | after |
|---|---|---|
| Skill list in every request (tokens, `/context`, these skills only) | 4,100 | 780 (names only) |
| First-request input tokens, mean of 30 probes | 13,192 | 9,598 (-27.2%) |
| Model invoked the right skill, or none when none fits | 26/30 | 27/30 |
| Router, held prompts: right skill in top 2 (no model call) | | 74/77 (96.1%) |
| Router, held no-skill prompts where it named a skill anyway | | 2/30 |

The router figure moves with the vocabulary the model writes for each skill: an earlier pass of the same command
scored 71/77. Reproduce (from `tools/too-many-skills`, `$W` a scratch folder; the commands are listed in the report):

```
pwsh -File benchmarks/fetch.ps1
python benchmarks/make_inputs.py --work $W
python benchmarks/router_bench.py --skills $W/skills --prompts benchmarks/public-40/prompts.jsonl --extra benchmarks/public-40/prompts-extra.jsonl --expansions $W/expansions.json --model-dir $W/models/potion-base-8M --default-floor --held --look-log $W/looks.jsonl --out $W/router.json
python benchmarks/estate_flow.py --skills $W/skills --work $W/flow --probe-prompts $W/probes.jsonl --expansions $W/expansions.json --model-dir $W/models/potion-base-8M --trim-all --router-result $W/router.json --calls-log $W/calls.jsonl --out $W/flow.json
```

Not measured, so not published: hook time (`benchmarks/hook_time.py` was not rerun), near-miss probe results, any
private skill set. The router is a suggestion, not a guarantee: it may miss a relevant skill or name one that does not fit.

## Use it (one command, then answer a menu)

You need Claude Code 2.1.295 or later and Python 3.9 or later. Nothing else: only the Python standard library. The tool
ships inside the pack repo `coding-agent-devtools`, in the folder `tools/too-many-skills`:

```console
git clone https://github.com/thapliyalatul19/coding-agent-devtools
cd coding-agent-devtools/tools/too-many-skills
python too-many-skills.py
```

Every command below is run from that `tools/too-many-skills` folder, or give the full path, for example
`python coding-agent-devtools/tools/too-many-skills/too-many-skills.py status`. On macOS and Linux use `python3` if
`python` is not found.

The terminal menu shows the report and proposed repairs before any choice. `tune --preview` prints
the same preview without creating a report or calling a model. Done and cancellation preserve files.

- 1 repairs unreadable descriptions without a model call.
- 2 repairs descriptions, shortens rarely used entries and installs routing; model-call and download
  costs are stated before starting (`tune --apply all --yes`).
- S saves only the report, after that explicit choice.
- U Undo, D Done and S Save report are separate from numbered repairs; after apply the choices are U Undo and D Done.

The plugin `/too-many-skills:optimize` offers descriptive choices after the report. Undo checks later
edits: Cancel preserves everything; Keep preserves edited files while undoing untouched files.
Noninteractive Undo cancels on conflicts; --keep-changed explicitly preserves conflicting files.

### How token lines are derived

- **Estimate from text length:** counts characters in skill names and descriptions and applies a rough character-to-token
  conversion. It does not start Claude Code.
- **Measured with `/context`:** reads the skill rows returned by Claude Code for the selected configuration. The report
  distinguishes those rows from the full Skills row and marks a total as an upper bound when a row is listed by name only.
- Parser behavior is covered by `tests/test_measure.py`; reproduce that check with
  `python -m pytest tools/too-many-skills/tests/test_measure.py -q`.
- A missing Claude Code login prevents `/context` measurements. The tool labels the text-length estimate separately.

### Start a new session to use the result

Claude Code reads skills and hooks when a session starts. Open a new session, in the folder you changed:

```console
# default folder (~/.claude)
claude

# a copy you changed with --config-dir <folder>, bash / zsh
CLAUDE_CONFIG_DIR=<folder> claude
```

```powershell
# the same in PowerShell
$env:CLAUDE_CONFIG_DIR = "<folder>"; claude
```

A new folder has no login: `docs/FACTS.md` records that an empty config folder answered "Not logged in", so run
`/login` once inside it.

### Inside Claude Code, as a plugin

```console
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install too-many-skills@coding-agent-devtools
```

Then type `/too-many-skills:optimize`. It shows the report first, then descriptive choices and separate Undo/Done actions.

### What each choice changes

| class | change | when |
|---|---|---|
| safe | quotes a description whose YAML is broken, so Claude Code can read it again | option 1 and 2 |
| medium | lists your own skills (not plugin skills) by name only when the description is 200+ characters and the skill was not used in the last 30 days (no history found: length only), and installs the hint for those | option 2 |
| risky | rewrites descriptions with a model call | only with `tune --apply all --yes --rewrite` |
| never | deletes a skill, edits a skill body, touches a plugin skill | - |

Skills not used in 30 days are flagged "consider removing" in the report; the tool never deletes one. Usage is
counted from your local session files. A progress line (files read of total) goes to stderr at most every 2 seconds,
and the whole count stops after 20 seconds. If it stops early, or an estate has more than 2,000 recent session files,
the summary, the terminal and the report say `PARTIAL usage history` with the files counted, and the never-used list
is marked as possibly too high. A single session-file line over 8 MB is skipped.

### What a change leaves behind

- **`tune --apply` (any level, and menu options 1 and 2) starts Claude Code twice against the config folder** to run
  `/context`, before and after. That is not a model call, but Claude Code itself then creates its own entries in the
  folder (a state file, `backups/`, `projects/`, `sessions/`; they appear after a bare `claude -p /context` too).
  The tool does not track them, so `undo` and `uninstall` leave them. On `~/.claude` they already exist.
- **Model calls only with `--yes`** (the vocabulary step) or `--rewrite --yes`. `tune`, `tune --summary` and menu option
  3 never start Claude Code against the folder.
- **`undo` and `uninstall` remove files the tool created** (for example a `settings.json` that did not exist before) and
  restore the files that existed, byte for byte. Their output says how many of each.

### See the hint for yourself

The hint is text added to your prompt for the model; Claude Code does not print it on your screen, so a quiet terminal
is normal. To see what the hook says, run it by hand the way Claude Code does, with the prompt as JSON on stdin (from
the folder that holds your config; `<state>` is `~/.claude/too-many-skills`):

```console
echo '{"prompt": "how do I feed my sourdough starter"}' | python -I <state>/router/router_hook.py
```

With 10 made-up skills all listed by name only, this printed a JSON line whose text starts "Too Many Skills (a local
keyword match on your skill list, not a model): this request may match the "sourdough-baking-coach" skill (its
description: ...) ... If it does not fit, ignore this note and answer normally." In a real `claude -p` session with
hook events on, the same hint reached the model (`reports/v0.2.2/hint-demo-synthetic.txt`). By design the hook says
nothing when: the best match is a skill that is still fully listed (its description is already in front of the model),
no skill scores above the confidence floor, the prompt starts with `/`, or its input is not Claude Code's JSON
(a failure never blocks a prompt; the hook exits 0 with no output).

## Compared with what Claude Code already has

Claude Code loads skill bodies only when used, cuts descriptions at a configurable character limit, and applies a
configured budget to the skill listing. When the budget is exceeded, some descriptions are dropped while names remain
available (see the [official skills documentation](https://code.claude.com/docs/en/skills)). The built-in
`skillOverrides: "name-only"` setting can remove a description while keeping its skill invocable. This tool helps review
and apply that setting, suggest a trimmed skill when relevant, and undo its changes.

| job | Claude Code | too-many-skills |
|---|---|---|
| what each skill costs | `/context` (per-skill rows, used by this tool) | per skill, before and after |
| list by name only | `skillOverrides` setting, one entry per skill | all at once by rule, with backup |
| description cut past 1,536 characters | cuts it | reports it and any trigger in the cut part |
| broken YAML in a description | `claude plugin validate <folder>` said "Validation passed" on both broken examples tried (`reports/v0.2.2/side-effects-scratch.txt`, E) | flags it and repairs it (safe class) |
| how often each skill is used | not checked here | from local session files, no person needed |
| name a trimmed skill back when needed | not checked here | prompt hook with the skill's description |
| tune a description that triggers wrongly | not checked here | optional model rewrite (risky class) |
| undo | not checked here | byte for byte |

Other prompt-time skill routers exist, for example [hussi9/skill-router](https://github.com/hussi9/skill-router) and
[luxurylifestyleco/skill-router](https://github.com/luxurylifestyleco/skill-router); they were not compared here.

## Commands for scripts

| command | what it does |
|---|---|
| `tune [--apply safe\|all] [--yes] [--rewrite] [--summary] [--json] [--no-open]` | dry run by default: report and proposed changes; `--apply` changes files with a backup |
| `scan [--json] [--context] [--no-usage]` | report every skill; `--context` also measures the list with `claude -p /context` (no model call) |
| `optimize [--no-model] [--apply] [--yes]` | propose tighter descriptions as a diff |
| `route [--embeddings] [--yes] [--trim NAME ... \| --trim-all]` | build the index and install the hook; plugin skills are never trimmed |
| `status` | what is installed and which backups exist |
| `undo [--last \| --session ID]` | restore files byte for byte (default: everything, newest first) |
| `uninstall` | undo everything and remove the tool's folder |
| `measure`, `report --data FILE --out DIR` | list size from `/context`; HTML and markdown from a before/after run |

`--config-dir DIR` (before or after the command) points at a Claude Code folder other than `~/.claude`, for example
a copy to try the tool on first.

## Undo

`python too-many-skills.py undo` restores every file the tool changed: skill descriptions, `settings.json`, the index.
Each file's original bytes are saved before the first change and checked by hash on the way back. **Files the tool
created (for example a `settings.json` that did not exist before) are removed**; the output says how many files were
restored and how many removed. `undo --last` undoes only the last `tune` apply. `uninstall` does the same as `undo`
and removes `~/.claude/too-many-skills/`. Claude Code's own entries in the folder (see "What a change leaves behind")
stay. Undo puts back the saved bytes: a later edit you made to the same file is not merged
(a merging undo is not built yet).

## What it does not do

- It never edits a skill's body, never deletes a skill, and never touches a plugin skill (Claude Code ignores
  `skillOverrides` for skills from a plugin marketplace, so trimming them would save nothing).
- It never hides a skill from the model. It uses only `name-only`; the stronger states make Claude Code refuse the call.
- It does not force a skill. The hint is a suggestion; the model decides.
- It does not make Claude Code faster (see the table).
- Its YAML check covers the common cases with the standard library, not every YAML rule; `claude plugin validate`
  is the reference.
- It is worth little when you have few skills or short descriptions: the saving is the description text. In the
  10-skill check above, a two-sentence description measured about 110 tokens per skill in `/context`.

## Known limits

- One benchmark run: 30 probe prompts, one model (`claude-haiku-5-5`), one machine. The change in right answers
  (26/30 to 27/30) is within noise.
- No latency figure is published. It does not make Claude Code faster.
- The router is a suggestion: it may miss a relevant skill or name one that does not fit. Its score moves with the
  vocabulary the model writes (71/77 and 74/77 on two passes of the same command).
- Plugin skills are not trimmed, because Claude Code ignores `skillOverrides` for them.
- The YAML check covers the common cases only; `claude plugin validate` is the reference.
- Little gain with few skills or short descriptions.
- Two optional steps reach out: the vocabulary step uses your Claude Code login, and `--embeddings` downloads a public
  model file.

## Privacy

The hook reads your prompt from stdin and writes at most one sentence; it opens no connection.

**Two optional steps reach out, only when you ask:**

- The vocabulary step (`--yes`) sends skill names, descriptions and the start of each skill body to the model through your own Claude Code login, as any session that loads those skills does.
- `--embeddings` downloads the public model file.

Your prompts never leave the machine through this tool. See [SECURITY.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/SECURITY.md).

## Speed

The hook uses a local index and cache. Earlier timing reports are superseded; this release does not publish a current
latency measurement.

## Where it may miss

The router can return no suggestion for a relevant request or suggest an irrelevant skill for a look-alike request.
The previous miss list came from the superseded benchmark and is not presented as current evidence.

## Benchmark inputs and method

- The public source list is pinned in [benchmarks/public-40/SOURCES.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/benchmarks/public-40/SOURCES.md). The fetch
  scripts download each skill file and verify its hash (40/40 verified on 2026-12-19).
- `benchmarks/router_bench.py` evaluates the local router against labelled prompts without a model call, but it still
  needs the fetched public skill files and the inputs `benchmarks/make_inputs.py` writes.
- `benchmarks/estate_flow.py` measures the before-and-after flow through `/context` and headless model probes. That flow needs a working Claude Code CLI and model access (about 60 small probes).
- The current benchmark status and limits are recorded in
  [reports/public40-20261219/report.md](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/reports/public40-20261219/report.md).
- Offline tests use fictional skills in `tests/fixtures/`; they do not establish public-set performance.

## Why Python

Claude Code's native installer needs no Node.js, so no runtime is guaranteed. Python is preinstalled on macOS and
most Linux systems, is one installer on Windows, and needs no compiler or package for this tool. Python's standard
library is sufficient for the tool and its local hook.

## Licence

Apache License 2.0. See [LICENSE](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/LICENSE) and [NOTICE](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/NOTICE).

Undo checks each file against the bytes recorded when the repair finished. If later edits are detected, Cancel preserves everything; Keep preserves those edited files while undoing untouched files.

Noninteractive Undo cancels safely.

Older or incomplete repairs without a recorded result also require this decision.

Cancelling Undo prints `Cancelled; no files changed.` and retains exit 1, the existing contract for an undo that did not complete. JSON output is unchanged.

## Workflow guidance

Terminal conflict cancellation now ends with Cancelled; no files changed. It preserves all bytes and the existing exit-1 contract.

Genuine restore mismatches still say Restore did NOT verify. Preview, safe repair, repair/Undo/Done choices and cost disclosure retain their prior behavior. The ranking, expansion, embedding, index and benchmark scoring paths are unchanged; no new model benchmark run was needed.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Uninstall

Back up later edits first. In Claude Code, run `/too-many-skills:run uninstall` to undo repairs and remove the tool’s state in `~/.claude/too-many-skills`. Review any conflicts before continuing.

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall too-many-skills@coding-agent-devtools
```

Restart Claude Code. Its own files remain. Delete any reports you saved elsewhere if you no longer need them.

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
