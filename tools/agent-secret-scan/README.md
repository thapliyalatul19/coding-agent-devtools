<!-- launch-top -->
[![Agent Secret Scan: Catch secrets before they leak.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/banner.png)](#install)

# Agent Secret Scan: Catch secrets before they leak.

Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.

## Did Claude Code or Codex save my password or API key?

Your coding agent saves the commands you approve. Some contain passwords and API keys that can remain in local settings or transcripts even after you remove them from your code.

**Install:** [Claude Code](#claude-code) · [npm](#npm)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/agent-secret-scan/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-secret-scan)

**On this page:** [Demo](#demo) · [Features](#what-it-detects) · [Getting started](#quick-start) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](#install) [![npm](https://img.shields.io/npm/v/agent-secret-scan?label=npm)](https://www.npmjs.com/package/agent-secret-scan) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

> Local cleanup cannot revoke a key. If a real credential was exposed, revoke and replace it with the provider. Recovery copies can still contain the original.

## What you can use it for

*You removed the password from your script. What about the saved command?*

- **Catch a password before you commit**
- **Check a log before sharing it**
- **Avoid saving the next password**

**How this differs:** The scanner understands saved permission rules, command arguments and agent transcripts, including files outside the Git working tree.

## Install

### Claude Code

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-secret-scan@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### npm

Needs Node 22 or newer. [View package on npm](https://www.npmjs.com/package/agent-secret-scan).

```sh
npm install -g agent-secret-scan
```

### First useful result

**Claude Code:** Run `/agent-secret-scan:secret-scan`. Choose **Project files only**, or use the staged-file or log options for a specific sharing workflow.

**npm:** In your project, run `agent-secret-scan --project-only`.

You get masked findings, file locations and suggested next steps. Scanning is read-only; inspect a cleanup preview before approving edits.

Details, options and first run: [Install from the pack](#install-from-the-pack).

## Demo

[![Agent Secret Scan — One token. Two locations.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/agent-secret-scan.png)](#demo)

### Find one sample token in two locations

One sample token was saved in both a Claude Code permission rule and an MCP setting. The scan finds both locations without printing the full token.

**Result:** The approved cleanup fixes the permission rule and creates a recovery copy. The rescan confirms one remaining location: the MCP setting, which you must edit manually. Recovery copies can still contain the token. For a real credential, revoke and replace it as well.

[![Find one sample token in two locations · Command line · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-secret-scan/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/agent-secret-scan/wide.mp4)

*Command line · Sample data* · [Watch 35.9 s](https://extensions.flowmarshal.ai/launch-media/agent-secret-scan/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/agent-secret-scan/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-secret-scan/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/agent-secret-scan/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![The preview proposes one rule edit and leaves the MCP setting for manual review.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-secret-scan/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-secret-scan/primary.png)

*The preview proposes one rule edit and leaves the MCP setting for manual review.*

[![One fix, one manual edit and a recovery copy appear in the result.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-secret-scan/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/agent-secret-scan/secondary.png)

*One fix, one manual edit and a recovery copy appear in the result.*

</details>

## Did my coding agent save a password or token in plain text?

Find likely credentials in agent settings, transcripts, rules and MCP configuration.

Run `agent-secret-scan --project-only`.

Runs locally and sends nothing; changes files only with `redact` or explicit cache/SARIF output options.

**How this differs:** it discovers agent-specific storage and parses agent settings, command arguments and transcript formats.

| Development assignment corpus | Found secrets / 30 | Flagged non-secrets / 30 | Precision | Recall |
|---|---:|---:|---:|---:|
| Inherited draft | 26 | 0 | 100% | 86.7% |
| Current detector | 30 | 0 | 100% | 100% |

These are synthetic development cases, not held-out or real-data accuracy measurements.

![Sample data: agent-secret-scan listing masked passwords and tokens found in Claude Code, Codex and MCP files](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/tools/agent-secret-scan/docs/demo.svg)

```bash
# from a built checkout of tools/agent-secret-scan
node dist/cli.js
# or, in Claude Code with the plugin installed
/agent-secret-scan:secret-scan
```

<details><summary>Demo as text (sample data)</summary>

```text
$ agent-secret-scan
Found 12 secrets in 10 places (1 file is tracked by git)
Scanned 12 files (Claude Code, MCP configs, Codex, Cursor), 15 transcript lines.

.claude/settings.local.json  Claude Code local settings (allow/ask/deny rules)  tracked by git
  HIGH  Password typed inside a command  allow rule #2
        Bash(mysql -u root -p«Tr9…(14 chars)» shop -e "select count(*) from orders")
  HIGH  curl -u user:password  allow rule #4
        Bash(curl -u deploy:«CuV…(12 chars)» https://ci.internal.example/api/jobs)
  HIGH  GitHub token  allow rule #5
        Bash(export GITHUB_TOKEN=«ghp_…(40 chars)» && gh pr list)

~/.codex/sessions/2026/12/17/rollout-2026-12-17T10-00-00-019b2c3d-….jsonl  Codex session log
  HIGH  Password typed inside a command  line 4, session 019b2c3d
        sshpass -p «SsP…(12 chars)» ssh deploy@staging
...
```

Full output: [docs/demo.txt](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/docs/demo.txt). Sample data: a generated sample home folder with fake secrets (`npm run demo`).

</details>

## Why

When you answer "Yes, and don't ask again" in Claude Code, it can save the exact command, password included, in plain text in `.claude/settings.local.json`. Agent transcripts can also retain tokens you pasted.

**The risk:** A credential may remain in an agent file even after it has been removed from your source code. Committing those files or sharing a transcript can expose it.

**The solution:** `agent-secret-scan` finds likely secrets in supported Claude Code, Codex, Cursor and MCP files, including passwords typed inside commands that generic scanners can miss. It previews supported redactions for your approval and can warn before a password or token is saved.

In November 2026 Apiiro reported 1,379 distinct secrets in 1,122 public `settings.local.json` files.

In that study gitleaks and TruffleHog together missed 215 of them, mostly passwords typed inside commands (`mysql -p...`, `--password=...`, `curl -u user:pw`). The original report to Anthropic is [anthropics/claude-code#5544](https://github.com/anthropics/claude-code/issues/5544).

> Where this README shows `agent-secret-scan ...`, install it from npm (`npm install -g agent-secret-scan`), or run `node dist/cli.js ...` from a built checkout of this folder (`npm ci && npm run build`), or use the plugin's slash command.

## Install from the pack

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install agent-secret-scan@coding-agent-devtools
```

## Quick start

```bash
agent-secret-scan                     # scan this project and your home folder (read-only)
agent-secret-scan --project-only      # this project's settings, transcripts and matching history records
agent-secret-scan redact --dry-run    # what redact would change
agent-secret-scan redact              # replace each secret with [REDACTED:kind], .bak first
agent-secret-scan --git-history       # also old commits of .claude/, .mcp.json, .cursor/, .codex/
```

Needs Node.js 22 or later. Zero dependencies.

Every secret is shown masked: at most the first 4 characters and the length (fewer for short values), so you can recognise it without the output becoming a new leak.

## Claude Code plugin

```text
/plugin marketplace add thapliyalatul19/coding-agent-devtools
/plugin install agent-secret-scan@coding-agent-devtools
```

The plugin adds:

- **A hook before every Bash command.** If the command has a password or token typed into it, Claude Code asks you first (even if a rule would allow it), and the prompt tells you to pick "Yes", not "Yes, and don't ask again", plus how to pass the secret through an env var instead. Claude is told the same.

- **A hook on every prompt you send.** If it holds a key or password, you get a warning that it will be saved in the transcript and prompt history. With `hook --block-prompts` (edit `hooks/hooks.json`) a prompt with a high-confidence secret is blocked instead, so Claude never receives it. Claude Code's docs say a blocked prompt can still end up in local files such as the transcript and prompt history, so blocking is not a guarantee that it stays off disk.

- **A check at session start** that warns if `.claude/settings.local.json`, `.claude/settings.json` or `.mcp.json` already holds a secret.
- **`/agent-secret-scan:secret-scan`** and a skill, so you can ask "did Claude save any of my passwords?".

Hooks run the installed plugin's bundled `dist/cli.js` with Node; no package fetch occurs at hook time. Build the plugin with `npm ci && npm run build` before installation.

## Extras: GitHub Action and history/SARIF output

The Action runs the npm package with `npx`. This route has not been tested against the published package; the tested routes in 0.1.0 are the plugin and `node dist/cli.js`.

Fails the check when committed agent files (`.claude/settings*.json`, `.mcp.json`, `.cursor/`, `.codex/`, `.vscode/mcp.json`, in any sub-folder) hold a secret, and writes SARIF for GitHub code scanning.

```yaml
name: Agent secret scan
on: [push, pull_request]
permissions:
  contents: read
  security-events: write   # only for the SARIF upload
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0          # only needed with git-history: true
      - uses: thapliyalatul19/coding-agent-devtools/tools/agent-secret-scan@main
        with:
          fail-on: medium         # high, medium, low or none
          git-history: true
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: agent-secret-scan.sarif
```

## What it reads

| Agent | Files |
|---|---|
| Claude Code | `~/.claude/settings.json`, `<project>/.claude/settings.json`, `<project>/.claude/settings.local.json` (every allow/ask/deny rule, plus `env`), transcripts `~/.claude/projects/**/*.jsonl` (subagents too), prompt history `~/.claude/history.jsonl`, MCP servers and legacy `allowedTools` in `~/.claude.json` (not the account section), `.mcp.json`. `CLAUDE_CONFIG_DIR` is honoured. |
| Codex | `~/.codex/config.toml` and `<project>/.codex/config.toml` (MCP `env`, headers), saved approval rules `~/.codex/rules/*.rules`, session logs `~/.codex/sessions/**/rollout-*.jsonl` and `archived_sessions/` (`.jsonl.zst` too on Node 22.15+), `~/.codex/history.jsonl`. `CODEX_HOME` is honoured. |
| Cursor | `~/.cursor/mcp.json`, `<project>/.cursor/mcp.json`, and if present the Cursor CLI's `~/.cursor/cli-config.json` and `<project>/.cursor/cli.json`. |
| Other MCP clients | `.vscode/mcp.json`, Claude Desktop's `claude_desktop_config.json`, Windsurf's `~/.codeium/windsurf/mcp_config.json`. |
| Git | Whether each project file is tracked, read from `.git/index` without running git. With `--git-history` only: `git log -p` of the agent config paths. |

When `--home <dir>` is supplied, the CLI uses that directory for implicit user discovery and ignores inherited `CLAUDE_CONFIG_DIR`, `CODEX_HOME` and `APPDATA` values. Without `--home`, those environment variables are honored.

An explicit `--include <file>` is still scanned even when it is outside the selected home.

`--include <file>` adds any other file. `--recursive` looks for the project files above in every sub-folder (it skips `node_modules` and `.git`).

## What it detects

- **Known formats:** AWS access keys (`AKIA`/`ASIA`) and secret keys, GitHub (`ghp_`, `gho_`, `ghs_`, `ghu_`, `ghr_`, `github_pat_`), GitLab (`glpat-` and other `gl*-` tokens), npm (`npm_`), Slack (`xox[baprs]-`, webhooks), Stripe (`sk_live_`, `rk_live_`; test keys as low), OpenAI (`sk-proj-`, `sk-svcacct-`, `sk-...`), Anthropic (`sk-ant-`), Google (`AIza`), private key blocks, JWTs, `Authorization: Bearer/Basic/Token` and API-key headers, URLs with `user:password@`, database connection strings.

- **Secrets inside commands:** `mysql`/`mariadb`/`mysqldump -p<pw>`, `--password=`/`--password <pw>` (and `--passwd`, `--token`, `--api-key`, `--client-secret` ...), `PGPASSWORD=`, `MYSQL_PWD=`, `SSHPASS=`, `REDISCLI_AUTH=`, `sshpass -p`, `redis-cli -a`, `sqlcmd -P`, `mongosh -p`, `curl -u user:pw`, `export X_TOKEN=...` and any `*_KEY`, `*_TOKEN`, `*_SECRET`, `*PASSWORD` assignment, also as JSON keys in `env` blocks and as Codex argv arrays.

- **Filters that keep false positives down:** `$VAR`, `${VAR}`, `$(cmd)`, `%VAR%`, `{{template}}`, `<placeholder>`, `[REDACTED]`, `xxxx`, `****`, `changeme`, `password`, `example`, `your_api_key` and the like are ignored; generic matches need enough entropy; paths, plain identifiers and public-key names are skipped. Low-confidence matches (for example Stripe test keys) are held back unless you pass `--all`; do not assume a `localhost` or `user:user` style password is hidden, since some are reported at high confidence.

Each finding has the file, the location (rule number such as `allow rule #2`, line number, JSON path, session id), the kind, a confidence (high, medium, low), the masked value, how often it appears, and whether the file is tracked by git.

## Output and exit codes

- Default: a summary line you can share ("Found 7 secrets in 3 places"), findings grouped by file, and what to do next.
- `--json`: everything as JSON (never the raw values).
- `--sarif` (stdout) or `--sarif-file <path>`: SARIF 2.1.0 for GitHub code scanning. Fingerprints are hashes of the file, location and kind, never of the secret.
- Exit code 1 when a finding is at or above `--fail-on` (default `medium`), 0 otherwise, 2 for usage errors.

## `redact`

`agent-secret-scan redact` replaces each secret it found with `[REDACTED:kind]` in:

- permission rules in Claude Code and Cursor CLI settings files (other keys, such as `env`, are left alone),
- Codex `.rules` files,
- transcript, session log and history `.jsonl` files.

### How redaction behaves

- **Preview:** `--dry-run` shows the plan and writes nothing.
- **Recovery copies:** It writes a `.bak` copy of each file first (`--no-backup` to skip). The backup still holds the secret, so delete it once you have checked, and never commit it; the next scan reminds you.
- **JSONL records:** Valid records retain their keys and line count. Malformed input may remain malformed; unresolved detected values are reported and return a nonzero exit.
- **Active transcripts:** Files written in the last 2 minutes are skipped because a running session may still be appending to them (`--force` to override).
- **Manual editing:** It never edits MCP configs, because that would break the server; move those tokens to an env var reference yourself.

Redacting removes the copies on your disk. It does not un-leak a secret that was pushed, synced or sent to a model provider: rotate it too.

## Privacy

- **Reads** only the files listed under "What it reads", plus `--include` files.
- **Writes** nothing, except `redact` (the files it changes, `.bak` copies, and a temporary file next to each that is renamed into place) and `--sarif-file`.
- **Runs** no programs, except `git log` with `--git-history`.
- **Sends** nothing over the network.
- **Prints** secrets only masked. The hook's messages also carry only masks.

## How it differs

All of these are useful; this tool aims at the gap between them.

- **gitleaks and TruffleHog** are excellent general secret scanners with many more key formats. They look for known token shapes and high-entropy strings, so passwords typed inside commands (`mysql -p` with the password glued to the flag) are easy for them to miss: in Apiiro's study they missed 215 of the leaked `settings.local.json` secrets between them. They also don't read agent transcripts, Codex rules or MCP configs unless you point them there. Running gitleaks in CI alongside this tool is a good idea.

- **[agentsweep](https://pypi.org/project/agentsweep/)** (Python) scans the history of many coding agents (29, more than this tool) and can redact with backups. Its description doesn't mention Claude Code settings files and it has no live hook; this tool adds the settings files, passwords inside commands, the hook that asks before a secret is saved, and a GitHub Action with SARIF.

- **Simon Willison's [scan-for-secrets](https://github.com/simonw/scan-for-secrets)** checks files for secrets you already know and give it (it also catches their escaped forms). It is the right tool when you know exactly what leaked. This tool finds secrets you don't know about.

## Questions

### Did Claude Code save my passwords in settings.local.json?

It can: "Yes, and don't ask again" saves the exact command as an allow rule, password included. Run `agent-secret-scan` to list every secret in your settings files, transcripts and MCP configs, shown masked.

### Does it send my secrets or code anywhere?

No. It makes no network requests and prints every secret masked.

### Does it change my files?

Not when it scans. Only `redact` changes files (after a `.bak` copy; `--dry-run` shows the plan first), and `--sarif-file` writes the SARIF file.

### Does it work with Codex and Cursor?

Codex: yes, its config, saved approval rules and session logs. Cursor: only its MCP config files and, if present, the Cursor CLI config; Cursor's chat history is not covered.

### Does it catch what gitleaks and TruffleHog miss?

It looks for passwords typed inside commands (`mysql -p...`, `--password=...`, `curl -u user:pw`), the kind Apiiro's study reported those scanners missing. It is pattern matching, so it can still miss secrets; running gitleaks as well is a good idea.

### Is it official?

No. It is an independent tool, not made by Anthropic, OpenAI or Cursor.

## What it doesn't do

It doesn't send anything over the network, read Cursor's chat history, edit MCP configs (it tells you which tokens to move to an env var), or un-leak a secret that was already pushed or sent: rotate it too.

## Limits

- Pattern matching: it can miss secrets that look like ordinary words, and it can flag a long random string that is not a secret. `--all` shows the low-confidence matches it hides.

- Generic assignment checks require a key or token value to be at least 20 characters, contain at least two character classes, and have entropy of 3.4 bits per character (3.2 for hexadecimal values). Password assignments require at least 12 characters, three character classes and 2.6 bits per character. Placeholders, environment references, paths, URLs, letters-only values, multiword identifiers and hash/digest/checksum/fingerprint fields are filtered. Hex has a smaller alphabet, hence its lower floor. These heuristics can miss real credentials or flag identifiers; known provider formats have separate pattern checks.

- Cursor: only MCP config files and, if present, the Cursor CLI config files are scanned. Cursor's chat history (stored in SQLite databases by the editor) is **not** covered. Cursor's documentation could not be reached when this was written (its docs site redirects elsewhere), so the Cursor CLI file names come from public forum posts and are scanned only if they exist.

- Codex: session-log locations were checked against the openai/codex source (`sessions/`, `archived_sessions/`, `rules/default.rules`). Compressed `.jsonl.zst` logs need Node 22.15 or later and are skipped (with a note) on older versions; `--project-only` excludes personal settings and filters transcripts, session logs and shared history records to this project (`--no-home` skips home files entirely). Logs whose project header cannot be read are excluded rather than widening scope.

- Claude Code: the hook fields follow the official hooks reference (Dec 2026). Whether the permission prompt still offers "don't ask again" after a hook returns `ask` is Claude Code's choice; the hook's message tells you not to pick it. `systemMessage` is shown at session start only where Claude Code displays it.

- Git: tracked status comes from `.git/index` (versions 2 to 4). Split indexes (`core.splitIndex`) are not read, so tracked status shows as unknown there.
- Files over 512 MB are skipped and listed.
- The configured CI matrix targets Node 22 and 24 on Linux, macOS and Windows. This development run used Windows Node 26.15.0; no other platform or runtime execution is claimed here.

## Development

```bash
npm install
npm test            # builds, then runs the tests in test/
npm run demo        # runs the CLI on a generated sample home folder
npm run demo:docs   # regenerates docs/demo.txt and docs/demo.svg
```

The test fixtures build fake secrets at run time from pieces, so this repository holds nothing that looks like a live credential.

## License

Apache-2.0. Copyright 2026 Atul.

## How can I speed up repeat scans?

Use `--cache-dir <directory>` to opt in. The cache stores canonical paths, file metadata, line counts and whether a file was clear; no values, excerpts or credential hashes are stored.

Unchanged clear files are skipped. Files with findings are rescanned so cross-file counts and redaction keep their original semantics. `--no-cache` bypasses reads and writes; `cache clear --cache-dir <directory>` deletes only this tool's recognized cache file.

Cache entries use version, source options, size, modification and change times. Files changed during a scan are not cached. It is an acceleration aid, not a tamper-evidence mechanism.

Settings are processed before transcripts. Interactive text runs show progress on stderr and config findings as they arrive; piped, JSON and SARIF output suppresses progress.

Known limit: when output is piped, nothing is printed for about 3.6 seconds before the first line (measured on Windows).

Plain and zstd transcripts stream line by line. Compressed input needs a Node runtime exposing `createZstdDecompress`; otherwise the file is listed as skipped. Node 22 and 24 are the CI targets; this Windows development run used Node 26.15.0.

Synthetic benchmark (Windows, Node 26.15.0): 2,000 clear transcript files, 204,800,000 bytes; cold 20.999s, warm 3.676s with 2,000 cache hits.

Both scans found 0 findings/skips. This is a generated clear-file workload; files containing findings are always rescanned, so this does not predict speed on every real corpus. Reproduce with `node scripts/benchmark.mjs <new-directory>` after building.

## Known limits

Pattern matching can miss secrets that resemble ordinary text and can flag long random strings that are not secrets. Redaction does not undo a secret that was already pushed, synced or sent; rotate it too. Cursor chat history is not covered.

Installed plugin command: `/agent-secret-scan:secret-scan`. npm command (after npm release): `npx agent-secret-scan@0.1.0`.

Project-only scans exclude personal settings and logs whose project cannot be established. Cleanup retains project/date filters and prints exact target paths and edit counts before writing.

Every created backup is named, including numbered copies and recovery after a failed write.

Follow-up scans list skipped copies separately; zero findings does not mean those copies are safe to share.

## Guided cleanup

The plugin starts with Check what I'm about to commit, Check a log I want to share, and Project files
only. CLI equivalents are `preview --scope staged`, `preview --scope log --log <file>` and
`preview --scope project-files`. No home files are included. Staged mode requires the working copy
to match staged bytes; after cleanup, review and stage the edited files again.

### Preview and approve

Preview prints exact files, edit counts and an approval fingerprint without writing backups.
Use `--exclude <file>` and preview again to omit a file. Apply with the same options plus
`--expected <fingerprint> --yes`. Changed selected bytes or new paths require fresh approval.

### Apply and recover

Guided apply keeps originals outside the project in `~/.agent-secret-scan/recovery/run-*`.
Windows verifies an owner-only DACL before copying; POSIX run folders use mode 0700.
`recover --run <directory>` lists exact copies. Select one with `--backup-id N --action keep|restore|delete`.
Restore/delete preview by default; --yes confirms. Changed copies cannot be deleted, and restore
refuses later edits. No wildcard deletion is used. --no-backup creates no recovery folder.
Results separate fixed, skipped, unresolved and manual-edit files. Legacy redact keeps its existing
in-place .bak interface; use guided apply for private per-run recovery.

### Skipped backups

A scan skips recovery copies and lists their exact paths in JSON `skippedBackups`. They may still hold secrets. Exit 0 means no scanned finding met `--fail-on`; skipped backups do not change that exit-code contract. **Before sharing or committing:** Check recovery copies separately, keep them out of version control, and delete them when you no longer need recovery.

## Workflow guidance

The combined project/date/header test runs scan, redact --dry-run and redact with identical --project-only --days 7 scope. Project A recent files change with recovery copies; project B, the 60-day-old transcript and the unreadable-header file remain byte-identical.

Unreadable or missing-project session headers now produce an explicit skipped-session note without widening scope.

Guided preview/apply remains a separate staged/log/project-files workflow; the combined transcript/date proof exercises the legacy scoped cleanup commands.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Uninstall

Edits and recovery copies remain.

Before removing the plugin, use `recover --run <directory>` to select a backup and preview Restore or Delete. Confirm only after checking the path. Remove any separate .bak copies and optional `agent-secret-scan-v1.json` cache when no longer needed.

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall agent-secret-scan@coding-agent-devtools
```

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
