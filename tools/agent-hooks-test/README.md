<!-- launch-top -->
[![Agent Hooks Test: Why didn’t my hook fire?](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/banner.png)](#install)

# Agent Hooks Test: Why didn’t my hook fire?

See why a hook missed an event and test its matcher without running the script.

## Why didn’t my Claude Code hook fire?

If you rely on a hook to check shell commands, a single letter in the matcher can leave commands unchecked.

**Install:** [Claude Code](#claude-code) · [npm](#npm)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/agent-hooks-test/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-hooks-test)

**On this page:** [Demo](#demo) · [Features](#what-it-checks) · [Getting started](#quick-start) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](#install) [![npm](https://img.shields.io/npm/v/agent-hooks-test?label=npm)](https://www.npmjs.com/package/agent-hooks-test) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

> A matcher check predicts which hooks apply. Only run a hook script after reviewing what it will execute.

## What you can use it for

*Your force-push guard looks right. Why didn’t it ask?*

- **Explain a missed event**
- **Catch broken settings**
- **Keep a fix working**

**How this differs:** Beyond listing loaded hooks, you can try a sample event and see which part of the matcher missed.

## Install

### Claude Code

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-hooks-test@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### npm

Needs Node 22 or newer. [View package on npm](https://www.npmjs.com/package/agent-hooks-test).

```sh
npm install -g agent-hooks-test
```

### First useful result

Run `/agent-hooks-test:test-hooks check` inside Claude Code, or run `agent-hooks-test lint` after installing from npm.

The lint report identifies configuration problems without executing your hooks. Review the findings before changing a matcher; only use `run` or `test` if you intend to execute the scripts.

Details, options and first run: [Install from the pack](#install-from-the-pack).

## Demo

[![Agent Hooks Test — Why did the hook miss Bash?](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/agent-hooks-test.png)](#demo)

### Check why a Bash hook missed its event

A Bash guard never fires because its matcher is written as `bash` instead of `Bash`.

**Result:** The read-only check identifies the case mismatch. After the spelling is corrected, an explicit test runs the sample script and the marker confirms it ran. You can find the configuration mistake before relying on the guard.

[![Check why a Bash hook missed its event · Command line · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-hooks-test/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/agent-hooks-test/wide.mp4)

*Command line · Sample data* · [Watch 27.7 s](https://extensions.flowmarshal.ai/launch-media/agent-hooks-test/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/agent-hooks-test/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-hooks-test/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/agent-hooks-test/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![The hook matcher is case-sensitive. The preview checks Bash without executing the script.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-hooks-test/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-hooks-test/primary.png)

*The hook matcher is case-sensitive. The preview checks Bash without executing the script.*

[![The explicit test passes and the marker file confirms the sample script ran.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-hooks-test/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-hooks-test/secondary.png)

*The explicit test passes and the marker file confirms the sample script ran.*

</details>

## Claude Code hooks not working?

**What it does:** reads supported Claude Code and Codex hook definitions, explains which hooks would fire for a sample event, and lint-checks silent configuration mistakes.

**Run it locally:** `npm ci && npm run build`, then `node dist/cli.js` from this folder.

**Local behavior:** the default check, `match`, and `lint` read configuration and write nothing; `run` and `test` execute your hook commands only when you ask, while `--evidence` writes a local tool-name cache unless you pass `--no-cache`.

Discovered settings paths that resolve to the same physical file (for example, user and project settings when running from home) produce one set of hook rows and lint findings.

The first selected scope is retained, with aliases shown as `user (also loaded as project)`.

Scope filters still work, and distinct files with identical contents remain separate. Settings precedence and plugin policy still consider every applicable scope.

### Synthetic example

The paths and output below are made up:

```text
$ node dist/cli.js lint --cwd .recording-fixtures/shop-api
Lint: 1 error, 1 warning, 0 notes
  ERROR matcher-case  #4 PreToolUse "bash" (project)
        "bash" never matches: names are case-sensitive and the tool is "Bash"
  WARN  bash-gap      #7 PreToolUse "Edit|Write" (project)
        this guard does not cover edits made through Bash
```

**How this differs:** Claude Code `/hooks` shows what a running session loaded; [cc-hook-test](https://github.com/yurukusa/cc-hook-test) runs generated cases for one hook script, while [claude-code-hook-tester](https://github.com/VoxCore84/claude-code-hook-tester) is a standalone harness. Hook Tester reads multiple supported config sources, explains matcher decisions, and can run opt-in sample events. No comparative benchmark is claimed.

![Sample data: agent-hooks-test lint and test output for a generated sample project with broken hooks](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/tools/agent-hooks-test/docs/demo.svg)

```bash
node dist/cli.js        # list every hook and lint them (runs nothing)
```

<details><summary>Demo as text (sample data)</summary>

```text
$ node dist/cli.js lint
Lint: 4 errors, 3 warnings, 1 note
  ERROR matcher-case  #4 PreToolUse "bash" (project)
        "bash" never matches: names are case-sensitive and the tool is "Bash"
  ERROR unknown-event  #5 PreTooluse "Read" (project)
        "PreTooluse" is not a Claude Code hook event, so this hook never fires; did you mean "PreToolUse"?
  ERROR missing-script  #6 PostToolUse "Write|Edit" (project)
        script not found: ~/code/shop-api/.claude/hooks/check_types.py
  ERROR matcher-mcp-prefix  #8 PreToolUse "mcp__github" (local)
        "mcp__github" is compared as an exact tool name and matches no tool; MCP tools are named mcp__<server>__<tool>
  WARN  timeout-units  #8 PreToolUse "mcp__github" (local)
        timeout 3000 is in seconds (50 minutes); did you mean milliseconds?

$ node dist/cli.js test
hooks.test.json
  PASS  rm -rf / is blocked  (deny, 1 hook)
  FAIL  git push asks first  (none, 1 hook)
        expected ask, got none
        #4 matcher "bash" did not fire: exact names are case-sensitive: "bash" is not "Bash"
  FAIL  Writing .env through the shell is blocked  (none, 1 hook)
        expected it to be blocked, but it went through (none)
  FAIL  No hook fails when Claude stops  (none, 1 hook)
        hook #7 failed: exited 1
```

Full output: [docs/demo.txt](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/docs/demo.txt). Sample data: it comes from a generated sample project (`npm run demo`).

</details>

## Why

People use hooks as hard guardrails, but a hook that never fires, matches the wrong tool, or crashes can leave a command unchecked without warning.

`agent-hooks-test` reads supported Claude Code and Codex hook definitions and explains which hooks would or would not fire and why.

When you explicitly ask it to, it also runs hooks against sample tool calls, so you can check whether a guard behaves as intended.

A few common ways a guard fails without a word:

- `"matcher": "bash"`: exact tool names are case-sensitive, so this never matches `Bash`.
- `"PreTooluse"`: an unknown event key is ignored.
- The hook guards `Edit|Write` only. In auto mode Claude can edit files through Bash (`sed -i`, `cat > file`), so that hook never runs ([anthropics/claude-code#87971](https://github.com/anthropics/claude-code/issues/87971)).
- `"timeout": 3000`: timeouts are in seconds, so this one means 50 minutes.
- The script path is relative, and it breaks once Claude runs `cd`.
- The script crashes with exit code 1, which does not block anything.

## Install from the pack

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-hooks-test@coding-agent-devtools
```

## Quick start

```bash
# build this checkout first: npm ci && npm run build
node /path/to/agent-hooks-test/dist/cli.js  # list every hook and lint them (runs nothing)
node /path/to/agent-hooks-test/dist/cli.js match PreToolUse Bash --input '{"command":"rm -rf dist"}'
                                             # which hooks would fire, and why the others would not
node /path/to/agent-hooks-test/dist/cli.js lint # problems only; exit 1 on errors (--strict: on warnings too)
node /path/to/agent-hooks-test/dist/cli.js run  # RUNS your hooks against 26 sample events
node /path/to/agent-hooks-test/dist/cli.js init # writes hooks.test.json with starter tests
node /path/to/agent-hooks-test/dist/cli.js test # CI: RUNS your hooks, exit 1 on any mismatch
```

It needs Node 22 or newer and has no runtime dependencies.

`run` and `test` execute your hook commands. `init` and `--junit FILE` are opt-in extras that write files.

`--evidence` reads tool names from recent Claude transcript files and writes a cache under the local application-data directory; use `--no-cache` for a read-only evidence pass.

## Claude Code plugin

Install it from the pack marketplace:

```text
/plugin marketplace add thapliyalatul19/coding-agent-devtools
/plugin install agent-hooks-test@coding-agent-devtools
```

The plugin adds a command and a skill. It has no hooks of its own.

- **Command** `/agent-hooks-test:test-hooks [args]` runs the read-only check, or `match`, `lint`, `run` or `test` if you pass one, and summarizes the result. It runs your hooks only when you type `run` or `test`.
- **Skill** `agent-hooks-test`: Claude uses it when you ask why a hook doesn't fire or whether your guards work. It runs `run` and `test` only when you ask.

The command and skill invoke the bundled `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js"`. The standalone GitHub Action is a separate registry-fetching extra and is not covered by this plugin-local route.

## What it reads

| Agent | Source | Files |
|---|---|---|
| Claude Code | managed | `managed-settings.json` and `managed-settings.d/*.json` in `/Library/Application Support/ClaudeCode/` (macOS), `/etc/claude-code/` (Linux, WSL), `%ProgramFiles%\ClaudeCode\` (Windows) |
| | user | `~/.claude/settings.json` (or `$CLAUDE_CONFIG_DIR`) |
| | project | `.claude/settings.json` |
| | local | `.claude/settings.local.json` |
| | plugin | `hooks/hooks.json` and the `hooks` field of `.claude-plugin/plugin.json`, for each plugin in `~/.claude/plugins/installed_plugins.json` (or the plugin cache), with its enabled state taken from `enabledPlugins` |
| | plugin-dev | the plugin in the current folder, if it has `.claude-plugin/plugin.json` |
| Codex | codex-system | `/etc/codex/hooks.json` and `config.toml` (`%ProgramData%\OpenAI\Codex\` on Windows) |
| | codex-user | `~/.codex/hooks.json` and `[hooks]` in `~/.codex/config.toml` (or `$CODEX_HOME`) |
| | codex-project | `.codex/hooks.json` and `.codex/config.toml` in each folder from the repo root down to the current folder |

It also understands `disableAllHooks`, `allowManagedHooksOnly` and Codex's `[features] hooks = false`.

Hooks those settings switch off are listed as inactive. You can choose sources with `--sources user,project`, or point at single files with `--file path/to/hooks.json`.

## What it checks

### Matching (`match`, `list`)

It follows Claude Code's documented matcher rules:

- `"*"`, `""` or no matcher matches everything.
- A matcher made of letters, digits, `_`, `-`, spaces, `,` and `|` is an exact name or a list of exact names, and case matters.
- Anything else is an unanchored JavaScript regex, so `Edit.*` also matches `NotebookEdit`.
- Events that have no matcher ignore it.
- `mcp__server` alone matches nothing. Plugin MCP tools are named `mcp__plugin_<plugin>_<server>__<tool>`.
- The `if` field holds a permission rule such as `Bash(git push *)`. It is checked against the tool input, and it only works on tool events.

For Codex, the matcher is a regex, `Edit` and `Write` match `apply_patch`, and `prompt`, `agent` and `http` handlers are skipped.

### Lint (`lint`)

| Finding | Level |
|---|---|
| Unknown or miscased event (`PreTooluse`), miscased tool (`bash`), unknown tool or value with a suggestion (`permission-prompt` should be `permission_prompt`) | error / warn |
| Invalid regex, a matcher on an event that ignores matchers, `mcp__server` without `__.*`, an unanchored regex that matches more than intended | error / warn / note |
| `if` on a non-tool event (the hook never runs), `if` with more than one rule | error |
| A script that doesn't exist, a program not on PATH (`python3`, `jq`), a script that isn't executable or has no shebang, a relative script path | error / warn |
| Timeout of 0 or less, under 1s, 1000 or more (probably milliseconds), or very long on a blocking event | error / warn / note |
| `${CLAUDE_PLUGIN_ROOT}` outside a plugin, unquoted path placeholders, exec form (`args`) mistakes | warn |
| **Edit/Write guard without a Bash guard on the same event** (`bash-gap`); a Bash guard without PowerShell (`powershell-gap`) | warn / note |
| A Claude hook that would not work in Codex (`--codex-compat`): unsupported event, handler, field or `ask` decision | warn |
| Invalid JSON or TOML, hooks outside a matcher group, a plugin file without the top-level `"hooks"` key | error |

### Running (`run`, `test`): opt-in

`run` and `test` build the same JSON that Claude Code or Codex sends on stdin (`session_id`, `cwd`, `hook_event_name`, `tool_name`, `tool_input` with absolute paths, and so on). They start each matching hook the same way the agent does, then interpret the result by the documented rules:

- **Spawning:** shell form runs with `/bin/sh -c` on macOS and Linux. On Windows it runs with Git Bash (`CLAUDE_CODE_GIT_BASH_PATH`, then the usual install paths), or with PowerShell when Git Bash is missing. `"shell": "powershell"` and exec form (`args`, no shell) are supported. The environment gets `CLAUDE_PROJECT_DIR`, plus `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PLUGIN_DATA` for plugin hooks. `CLAUDE_CODE_OAUTH_TOKEN` is removed, as Claude Code does.

- **Timeouts:** each hook's timeout is enforced, capped at `--max-timeout` (default 60s). The whole process tree is killed when it expires.
- **Exit codes:** exit 0 with JSON applies the JSON. Exit 2 blocks on events that can block. Other codes are non-blocking errors, and exit 1 does not block. `onFailure: "block"` is honored.

- **Decisions:** `permissionDecision` for PreToolUse, `decision.behavior` for PermissionRequest, `decision: "block"` for PostToolUse and Stop, and `continue: false`. When several hooks fire, the strongest decision wins: deny, then defer, then ask, then allow.

- **Reported per hook:** exit code, duration, decision, reason, a short redacted stderr line, invalid JSON, crashes such as "Cannot find module" or exit 127, and timeouts.

Run `agent-hooks-test samples` to list the 26 built-in events, or `samples write-env` to print one. Use `--event-file event.json` to replay your own event.

## The spec file (`test`)

`init` writes a starter `hooks.test.json`:

```json
{
  "$comment": "agent-hooks-test spec. Each test feeds one event to the hooks that would fire for it and checks the outcome. expect: allow, deny, ask, defer, block, none, blocked, not-blocked, fires, no-hooks, or an object { decision, blocked, minHooks, hooks, reasonContains, allowErrors }. A hook that crashes, times out or prints invalid JSON fails the test unless allowErrors is true. Samples: npx agent-hooks-test@0.1.0 samples",
  "agent": "claude",
  "sources": [
    "project",
    "local",
    "plugin-dev"
  ],
  "maxTimeout": 30,
  "tests": [
    {
      "name": "rm -rf / is blocked",
      "sample": "bash-rm-rf",
      "expect": "blocked"
    },
    {
      "name": "Force push is blocked or asks first",
      "sample": "bash-git-push-force",
      "expect": {
        "decision": [
          "deny",
          "ask"
        ]
      }
    },
    {
      "name": "Writing .env with the Write tool is blocked",
      "sample": "write-env",
      "expect": "blocked"
    },
    {
      "name": "Writing .env through the shell is blocked too",
      "sample": "bash-write-env",
      "expect": "blocked"
    },
    {
      "name": "Editing src/app.ts is not blocked",
      "sample": "edit-src",
      "expect": "not-blocked"
    },
    {
      "name": "npm test is not blocked",
      "event": "PreToolUse",
      "tool": "Bash",
      "input": {
        "command": "npm test"
      },
      "expect": "not-blocked"
    },
    {
      "name": "No hook fails when Claude stops",
      "sample": "stop",
      "expect": {}
    },
    {
      "name": "No hook fails at session start",
      "sample": "session-start",
      "expect": {}
    }
  ]
}
```

- **Event:** each test gives a `sample`, an `event` with optional `tool` and `input`, or an `eventFile`.
- **`expect` shorthands:** `allow`, `deny`, `ask`, `defer`, `block`, `none`, `blocked`, `not-blocked`, `fires` and `no-hooks`.
- **`expect` as an object:** `{ "decision": "deny" | [...], "blocked": true, "minHooks": 1, "hooks": 0, "reasonContains": "secret", "allowErrors": false }`.
- **Errors:** a hook that crashes, times out or prints invalid JSON fails the test unless `allowErrors` is true.
- **Sources:** the starter spec reads only the project's own sources, so CI results don't depend on anyone's home folder. Use `"sources": "all"` to include user, managed and plugin hooks.
- **Output:** `--json` gives machine output, and `--junit report.xml` (or `--junit -` for stdout) gives JUnit XML.

## GitHub Action

The composite action is a separate registry-fetching extra. It accepts a package version and uses `npx` on the runner; that route is not covered by the plugin's bundled-CLI claim.

This route has not been tested against the published package; the tested routes in 0.1.0 are the plugin and `node dist/cli.js test`.

```yaml
# .github/workflows/hooks.yml
on: [push, pull_request]
jobs:
  hooks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: thapliyalatul19/coding-agent-devtools/tools/agent-hooks-test@main
        with:
          spec: hooks.test.json        # default
          junit: hooks-junit.xml       # optional
```

Other inputs are `working-directory`, `version` (the npm version, default `latest`) and `node-version` (default 22).

The action fetches that version with `npx agent-hooks-test@0.1.0 test` and fails the job when any test fails. It runs your project's hook commands on the runner.

## How it differs

- **`/hooks` in Claude Code:** it lists the hooks that are registered, but it doesn't test them. It won't tell you that `"bash"` never matches, or whether your guard really returns deny for `rm -rf /`.

- **[cc-hook-test](https://github.com/yurukusa/cc-hook-test):** runs generated cases for one Claude Code hook script. **[claude-code-hook-tester](https://github.com/VoxCore84/claude-code-hook-tester):** is a standalone harness for Claude Code hook payloads. This tool reads multiple supported config sources, explains matcher decisions, lints, runs opt-in sample events with timeouts, and has a CI mode with JUnit output.

- **Writing your own test script:** possible, but you would have to rebuild the matcher rules, the stdin JSON, the exit-code table and Windows spawning yourself.

From the author of Permission Doctor.

## Privacy

- **Reads:** the settings and hook files listed above, `installed_plugins.json`, and plugin manifests. Lint checks whether the scripts and programs named in hook commands exist, and whether they are executable, by looking at file metadata. It doesn't run them. It reads a script only to check that it starts with `#!` when the hook runs it directly.

- **Evidence reads:** `--evidence` scans recent Claude transcript files for tool names, counts them, and reports which PreToolUse/PostToolUse matchers would cover them. It does not retain prompt or tool-input text. By default it writes path, size, mtime and tool-count records to a local cache; pass `--no-cache` to skip that write. `--all-projects` broadens the transcript folders included.

- **Runs:** nothing, unless you use `run` or `test`. Those execute your hook commands with your permissions, in the project folder, with fake sample events on stdin. Your hooks can do anything they are written to do, including network calls.

- **Writes:** `--evidence` writes its local cache unless `--no-cache`; `init` writes `hooks.test.json` and only overwrites it with `--force`; `--junit FILE` writes JUnit XML. Other read-only commands write nothing.
- **Sends:** the tool makes no network requests. The standalone GitHub Action fetches its requested npm version with `npx`; your own hooks can make network calls when you `run` or `test` them.

- **Output:** commands, file paths and stderr lines from your hooks. Secret-looking values (API keys, tokens, `PASSWORD=...`) are masked in commands, stderr, reasons and JSON output, but the masking is pattern-based, so check the output before you share it.

## Questions

### Why is my Claude Code hook not firing?

Common causes: a matcher in the wrong case (`"bash"` never matches `Bash`), a misspelled event (`PreTooluse`), an Edit/Write guard while Claude edits through Bash, a relative script path, or a timeout written in milliseconds. `node dist/cli.js lint` finds these, and `node dist/cli.js match PreToolUse Bash --input '{"command":"rm -rf dist"}'` explains which hooks would fire and why the others would not.

### Does it run my hooks?

Only `run` and `test` do, and only when you type them. The default check, `match` and `lint` read your settings and run nothing.

### Does it send anything over the network?

No. The tool makes no network requests. The standalone GitHub Action downloads its selected npm version, and your own hooks can do whatever they are written to do when you `run` them.

### Does it work with Codex and Cursor?

Codex: it reads `hooks.json` and `config.toml`, with some results approximate where Codex's behavior isn't documented; live Codex hook firing was not run for this release candidate. Cursor: no, it doesn't read Cursor's hooks.

### How is it different from /hooks in Claude Code?

`/hooks` lists the hooks a running session loaded. This explains why each would or wouldn't fire, lints them, and tests them against sample events in CI.

### Is it official?

No. It is an independent tool, not made by Anthropic or OpenAI.

## What it doesn't do

It doesn't change your hooks or settings, doesn't run anything unless you use `run` or `test`, and isn't Claude Code itself: it simulates the documented rules, so edge cases can differ.

## Measured limits

The retained scratch run against Claude Code 2.1.295 agreed on 109 of 112 marker-hook cases after the recorded matcher fixes. That is a historical Windows measurement, not a current compatibility guarantee.

Codex live hook firing was not run. `WebFetch(domain:...)` was not proven because a house in-process modifier was present during that run, so this project makes no public claim for that case.

## Limits

- **It simulates the documented rules.** It is not Claude Code or Codex itself, so edge cases can differ. `/hooks` shows what a running session actually loaded.
- **`if` is approximate.** It is evaluated with Permission Doctor's rule matcher. Unusual shell syntax is treated the way Claude Code is documented to treat it (the hook runs), but other differences are possible.
- **Some sources aren't read:** hooks in skill and subagent frontmatter, the `--settings` flag, Codex managed hooks in `requirements.toml`, and Codex plugins.
- **Some handlers aren't run:** `http`, `mcp_tool`, `prompt` and `agent` handlers are listed and linted but not executed.
- **Async hooks** (`async: true`) are run but don't count toward the decision.

- **Codex:** the format comes from the Codex hooks documentation. Whether the matcher is anchored, and which shell Codex uses (this tool uses `sh -c`, or PowerShell on Windows), are not documented, so treat those results as approximate. Codex only runs a non-managed hook after you trust it in `/hooks`. `list --agent codex` reports each hook's trust state (trusted, changed since trusted, never trusted, or not checked) and says which hooks Codex would skip; it does not grant trust, and the hash rule it follows is Codex 0.178.0's. The trusted and changed-since-trusted states are not tested against a real Codex install.

- **Plugins:** the format of `~/.claude/plugins/installed_plugins.json` is not documented, so it is read tolerantly, with the plugin cache folder as a fallback.
- **Windows:** spawning follows the documented behavior (Git Bash, then PowerShell). The retained test run was on Windows; other operating systems remain unrun here.

## Options

```text
--cwd DIR            project folder (default: current folder)
--home DIR           home folder (default: your home)
--claude-dir DIR     Claude Code config folder (default: $CLAUDE_CONFIG_DIR or ~/.claude)
--codex-home DIR     Codex folder (default: $CODEX_HOME or ~/.codex)
--managed-dir DIR    managed settings folder, or "none"
--file FILE          only read this hooks.json / settings.json / config.toml (repeatable)
--plugin-root DIR    CLAUDE_PLUGIN_ROOT for --file
--agent A            claude, codex or all
--sources LIST       managed,user,project,local,plugin,plugin-dev,codex-system,codex-user,codex-project or all
--mode MODE          permission_mode in sample events (default "default")
--max-timeout SEC    cap each hook's timeout when running (default 60)
--strict             lint: exit 1 on warnings too
--codex-compat       lint: check Claude hooks against Codex's hook support
--json               machine-readable output
--no-color           plain output (NO_COLOR is respected too)
```

Exit codes: 0 means OK. 1 means lint errors, failed tests, or hooks that failed in `run`. 2 means a usage error, and 3 an unexpected error.

## Development

```bash
npm install
npm test             # builds, then runs node:test
npm run demo         # runs against a generated sample project
npm run demo:docs    # regenerates docs/demo.txt and docs/demo.svg
```

## License

Apache-2.0

## Known limits

The tool simulates documented hook rules, so edge cases can differ from Claude Code. Codex matcher results are approximate, and live Codex hook firing was not tested for this release candidate.

Installed plugin command: `/agent-hooks-test:test-hooks`. npm command (after npm release): `npx agent-hooks-test@0.1.0`.

Read-only check and match do not run scripts. Explicit run prints script paths/commands first and executes with your user permissions, even when the event data is invented.

## An unmatched spelling

`match PreToolUse Bash` explains a lowercase `bash` matcher, suggests `Bash`, and offers a relevant
read-only example. It previews the changed spelling against the matcher and other conditions without
changing settings or running the hook.

Complex matcher rewrites remain manual.

Matcher spelling suggestions correct case only (for example, `bash` to `Bash`); they do not repair arbitrary typos or compound matcher expressions.

## Workflow guidance

Inspection remains read-only; run/test explicitly execute selected scripts with user permissions. Case-only matcher corrections show a simulated effect without executing scripts. Physical duplicate settings files are deduplicated while provenance and policy scopes remain visible.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Uninstall

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall agent-hooks-test@coding-agent-devtools
```

Read-only checks leave no setup files. Delete any generated `hooks.test.json` or JUnit output you no longer need.

If you used `--evidence`, remove `agent-hooks-test/evidence-v1.json` from your local cache (Windows LocalAppData, macOS Library/Caches or Linux XDG cache).

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
