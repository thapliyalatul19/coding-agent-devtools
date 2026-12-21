<!-- launch-top -->
[![Permission Rules Debugger: See which permission rule decided.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/banner.png)](#install)

# Permission Rules Debugger: See which permission rule decided.

See how today’s Claude Code permission rules would handle a recorded command.

## Why would Claude Code ask for permission under my current rules?

When Claude Code interrupts you for permission, guessing at a fix can give the next command more access than you intended.

**Install:** [Claude Code](#claude-code) · [npm](#npm)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/permission-rules-debugger/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/permission-rules-debugger)

**On this page:** [Demo](#demo) · [Features](#what-do-the-results-mean) · [Getting started](#what-can-i-run) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](#install) [![npm](https://img.shields.io/npm/v/permission-rules-debugger?label=npm)](https://www.npmjs.com/package/permission-rules-debugger) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

> A replay is a prediction under today’s rules. It cannot establish whether a user approved a past command.

## What you can use it for

*You allowed lint. Why does the command still ask?*

- **Trace a prompt to its source**
- **Test a proposed exception**
- **Separate a refusal from a failed command**

**How this differs:** Replay separates recorded decisions from predictions under current rules, so a past decision can stay unknown.

## Install

### Claude Code

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install permission-rules-debugger@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### npm

Needs Node 22 or newer. [View package on npm](https://www.npmjs.com/package/permission-rules-debugger).

```sh
npm install -g permission-rules-debugger
```

### First useful result

Run `/permission-rules-debugger:why-prompted` inside Claude Code, or run `permission-rules-debugger check "npm test"` after installing from npm.

The check predicts the outcome under your current rules and shows the deciding rule when available. It does not execute the command or edit settings.

Details, options and first run: [Install from the pack](#install-from-the-pack).

## Demo

[![Permission Rules Debugger — Which rule would apply?](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/permission-rules-debugger.png)](#demo)

### Inspect a rejected push and an unknown decision

A sample session records a rejected force push, but does not establish the earlier decision for `git status`.

**Result:** The debugger separates the recorded refusal from the unknown historical decision, then predicts how current rules would handle both calls. You can inspect a possible rule change without executing the commands or granting permission.

[![Inspect a rejected push and an unknown decision · Command line · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/permission-rules-debugger/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/permission-rules-debugger/wide.mp4)

*Command line · Sample data* · [Watch 27.1 s](https://extensions.flowmarshal.ai/launch-media/permission-rules-debugger/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/permission-rules-debugger/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/permission-rules-debugger/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/permission-rules-debugger/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![The report separates previous rejections from calls with unknown outcomes.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/permission-rules-debugger/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/permission-rules-debugger/primary.png)

*The report separates previous rejections from calls with unknown outcomes.*

[![The example evaluates a proposed rule against recorded sample calls without running them.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/permission-rules-debugger/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/permission-rules-debugger/secondary.png)

*The example evaluates a proposed rule against recorded sample calls without running them.*

</details>

## Why did Claude Code ask for permission, block this call, or let it through?

Replay a tool call against your current Claude Code `settings.json` allow and deny rules and inspect the deciding rule.

Try `permission-rules-debugger check "npm test"`.

Runs locally and changes nothing by default.

**How this differs:** Alongside `claude-permission-doctor`, this tool separates observed transcript evidence from replay against today's settings and reports unknown historical context.

![Permission Rules Debugger sample-data demo](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/tools/permission-rules-debugger/docs/demo.svg)

<details><summary>Sample-data demo as text</summary>

Run `npm run demo` for an invented project, calls and refusals. Full generated output: [docs/demo.txt](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/docs/demo.txt). It does not read your real sessions.

</details>

> Where this README shows `permission-rules-debugger ...`, install it from npm (`npm install -g permission-rules-debugger`), or run `node dist/cli.js ...` from a built checkout of this folder (`npm ci && npm run build`), or use the plugin's slash command.

## Install from the pack

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install permission-rules-debugger@coding-agent-devtools
```

## What can I run?

```bash
permission-rules-debugger report
permission-rules-debugger blocked
permission-rules-debugger check "npm run build && npm test"
permission-rules-debugger check "PowerShell(gci .)"
permission-rules-debugger test-rule "Bash(npm test *)"
permission-rules-debugger lint
permission-rules-debugger rules --explain
```

Node 22 or newer, zero runtime dependencies. `--json` emits structured output; `--markdown` emits preformatted Markdown. `--no-color` and `NO_COLOR` disable colors. Select transcripts with `--cwd`, `--days` and `--all-projects`. Progress and compatibility warnings go to stderr.

## What do the results mean?

`check` never executes the supplied call. It predicts ALLOW, REQ, DENY, AUTO_DENY, UNAVAILABLE or UNKNOWN, with the deciding rule/source when present.

Auto-classifier behavior is not predicted. Plan-mode results are documented, not measured. PowerShell aliases are normalized; dynamic invocation, interpolation and script blocks are UNKNOWN.

`report` separates four categories:

- Approval decisions remain unknown when recognized transcript schemas do not establish them.
- Recorded refusals and execution errors are grouped by evidence kind.
- **What this rule would allow today:** eligible calls are replayed against today's settings using recorded modes. Historical decisions remain unknown.
- Unknown historical mode/settings remain visible. Auto and bypass calls are excluded from approval-request totals.

`blocked` groups deny, unattended-refusal, user-rejection, hook and execution-error evidence. It does not invent a deciding rule when the record omits one.

Unknown entry shapes, malformed lines, unreadable files and duplicate calls are counted.

`test-rule` separates newly covered, already allowed, still blocked, remaining requests/refusals and unknown outcomes.

`rules --explain` shows sources and path anchors. Physical settings files and extra directories are deduplicated. No command edits settings.

## How should I assess a rule?

Assess what the complete rule grants. Frequency alone does not justify a grant; a compound command counts as one invocation.

| Rule family | Assessment | Reason |
|---|---|---|
| `pwd`, `echo`, `ls`, `Get-ChildItem` without redirection/substitution | Lower capability | Prints output; inspect the complete expression. |
| File readers and search commands | Conditional | Can expose files within scope. |
| `git status`, `git log`, `git diff` | Conditional | Configuration, pagers and helpers may execute code. |
| `git add`, commit, checkout, stash | Review | Change repository state; hooks may execute code. |
| Git push/reset/rebase/clean and broad `git *` | High | Can publish or discard work. |
| `sed`, `find`, `xargs` wildcard rules | High | Covered arguments can execute commands or write files. |
| Build/test runners, installs and package runners | High | Execute mutable project/package code. |
| Interpreters and shells | High | General code execution. |
| PowerShell script blocks, interpolation, invocation, Invoke-Expression, Start-Process | Unanalysed/high | Cannot reduce dynamic execution to a simple command grant. |
| Network, container, cloud and remote-system commands | High | Affect external systems or expose data. |
| Delete, ownership, permission and elevation commands | High | Destroy data or change access. |
| Environment prefixes, redirection, substitution | Review/high | Change execution or destinations. |
| Home-wide, credential, assistant-config or cloud-synced Edit grants | High | Broad sensitive or synchronized writes. |
| Unknown executable/expression | Unknown/high | No evidence for a lower-capability recommendation. |

Broad interpreter/package-runner and protected-folder suggestions are suppressed. Explicit rules passed to `test-rule` are still evaluated and linted.

## Can repeated reports use a cache?

Caching is opt-in and writes local files:

```bash
permission-rules-debugger report --cache-dir ./diagnostic-cache
permission-rules-debugger cache clear --cache-dir ./diagnostic-cache
```

The cache stores derived outcomes, counts and finite command-family labels, without raw tool inputs or command examples. It also stores file metadata and integrity digests.

Cached reports omit argument/path detail and proposed rules; use an uncached report or `test-rule` for detail.

Appends resume after the saved complete line; changed prefixes, truncation and parser/tool/options changes invalidate results. Clear removes identified cache files, including the older schema, and leaves foreign files alone.

`report --bundle ./diagnostics.json` writes a counts-only diagnostic bundle without prompt text, commands, paths, rule text or secrets. Default reports do not write a cache. `--cache-dir` and `--bundle` are explicit write operations.

## How can I compare predictions with Claude Code?

```bash
npm run conformance -- --offline --records ./live-run/records.json
npm run conformance -- --live --yes-i-know-this-costs --out ./new-scratch-run
```

Offline replay requires retained live records; missing or insufficient evidence fails the gate.

Live mode spends Claude quota on synthetic tasks and prints its budget first (maximum 199 calls). `--quota-file <file>` stops the suite if that usage reading is unreadable or above 80 percent.

The runner plans 151 synthetic cases across files, shell forms, PowerShell, local MCP servers, subagents, settings sources, hooks and six modes. Two additional isolation cases check a host user-deny witness and hook attribution; uncertain isolation stops the run. Use `--controls-only` to run the default-mode check and these two isolation cases first.

This matrix has not yet been exercised live.

Ten reference cases were run once in the interactive Claude Code screen, driven by a script, on Claude Code 2.1.295 and again on 2.1.353 (model claude-haiku-5-5, default mode, a permission request answered "No" once): the tool's prediction matched 9 of 9 scored cases on both versions; the tenth is a case the tool reports as unknown and is not scored.

Two of the deny cases rest on the refusal text and on the file being left untouched, because Claude Code fired no hook event for them.

NOT_ATTEMPTED, errors, auto observations and unknown outcomes are separated from agreement; false ALLOW results are counted separately.

The CLI prints one compatibility line on stderr that keeps the two apart: on 2.1.295 and 2.1.353 it says the 10 reference cases ran live on that version and that the 151-case matrix has not run live on any version; on any other version it says the version is untested and names the two reference versions.

## Claude Code plugin

Build a local checkout with `npm ci` and `npm run build` before installing it. The skill and `/permission-rules-debugger:why-prompted` command run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" $ARGUMENTS --no-color
```

No skill or command fetches a package at execution time. It installs from the pack marketplace `thapliyalatul19/coding-agent-devtools` (see Install above).

## Questions

### Does this prove why an old call ran?

No. Historical settings and approval events may be missing; current-rule replay is labelled separately.

### Does it change settings or execute my check command?

No. Live conformance is a distinct opt-in operation that invokes Claude on synthetic tasks.

### Does it send transcripts anywhere?

Default reports/checks do not use the network. Live conformance invokes your installed Claude client and consumes its quota.

### Which clients are supported?

Claude Code settings and JSONL transcripts. No Codex or Cursor permission-diagnosis claim.

## Development

```bash
npm ci
npm test
npm run demo
npm pack --dry-run
claude plugin validate .
claude plugin validate .claude-plugin/plugin.json
```

CI is configured for Node 22/24 on Windows, macOS and Linux.

## License

Apache-2.0.

## Known limits

The tool replays recorded calls against current settings and reports unknown historical context; it does not establish what rules applied at the time. Suggestions are starting points to review, and the README makes no enforcement-equivalence claim.

Installed plugin command: `/permission-rules-debugger:why-prompted`. npm command (after npm release): `npx permission-rules-debugger@0.1.0`.

Human reports label replay results “What this rule would allow today”. These are predictions under current settings, not historical approvals.

## Start from a recent prompt

`recent` lists permission prompts/calls without executing them. Choose one in the plugin, or use
`inspect <id>` for the deciding rule/source and a narrow exact-match candidate where supported.
The preview tests other recent calls, shows rejected calls first and separates unknown past decisions.
Compound commands and unsupported exact rules may have no candidate. Nothing changes permissions
or treats replay as past approval.

## Workflow guidance

The installed-version warning remains unchanged and truthful. Claude Code 2.1.295 answered a native print readiness prompt. The exact live --controls-only invocation stopped with exit 3 before any matrix model call: No known user deny matched the finite harmless synthetic control catalog.

Isolation is unproven; no model call launched. Consequently 0/151 cases were scored, false-ALLOW is unmeasured, and no version was added to the fully tested list. No host permission rule was changed to force the control to pass.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Privacy

> Default diagnostics read selected local settings and transcripts. Reports can contain commands and paths. A separate live comparison can use Claude quota.

## Uninstall

If you enabled caching, run `permission-rules-debugger cache clear --cache-dir <directory>` with the directory you chose.

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall permission-rules-debugger@coding-agent-devtools
```

Delete any exported diagnostic bundle. Your original permission rules and conversation files remain.

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
