# codex-undo README claims (build 0.1.0, Node v26.15.0, Windows 11)

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 71 tests, 69 passed, 2 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Successful hook observations are recorded even when content is unchanged. Snapshot and capture times use local offsets. Bare undo previews, warns about later human edits, and applied rollback offers Redo. Hand-fed hook evidence is distinct from a live client lifecycle.

Primary test: [`test/restore.test.mjs`](../test/restore.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/codex-undo:undo`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.
Checked against the README before commits 917f6fa, 4ddb49c and a43661c; every claim marked FALSE here was corrected in those commits.

Scratch projects and stores only. Every command used `--cwd <scratch project> --store <scratch store>` (hook runs also `--store`); install-codex used `--codex-home` scratch folders. Limitations: (1) a local secrets guard blocks any command text naming the ignored-secrets file, so the README's `.env` exclusion was exercised with an ignored `local-only.txt` instead (same gitignore mechanism); (2) hooks were driven by hand-fed JSON on stdin, not by a live Claude Code or Codex session; (3) `status` also printed the path of the real Codex hooks file (read-only look: "hooks not installed"). One mistyped command briefly pointed `--cwd`/`--store` at a parent folder and created a stray store folder there; it was deleted by its exact name.

| # | claim | verdict | evidence |
|---|---|---|---|
| 1 | Saves local project snapshots | TRUE | `snapshot --label "before changes"` -> "Saved snapshot #1: 4 files, 4 changed since the previous one." |
| 2 | Includes file changes made through shell commands when the hook is active | PARTIAL | Hand-fed PreToolUse(Bash) events produced snapshots labeled `Bash: rm a.txt` / `then Bash: x` and `undo` restored the pre-command state. A live shell-command session was not run. |
| 3 | Start with `snapshot`, then inspect `undo --dry-run` | TRUE | `undo --dry-run` -> "Undo the last 1 snapshot: back to #1 ... remove c.txt / restore a.txt / recreate b.txt ... Dry run: nothing changed." |
| 4 | Runs locally and sends nothing | PARTIAL | Preload that exits on net connect / dns lookup / fetch: `snapshot --force` and `undo --yes` completed, 0 network attempts. |
| 5 | Snapshots write a local store; undo/redo/restore change project files after confirmation or explicit `--yes` | TRUE | Without a terminal and without `--yes`: "Nothing changed yet. Run again with --yes to apply." and a.txt unchanged; with `--yes` files restored. |
| 6 | Snapshot store is separate from Git; records project files regardless of which command changed them | TRUE | Store lives at `--store`; project `.git` untouched (git status unchanged except my files). |
| 7 | Restores files, not conversations, databases or remote services | CANNOT-VERIFY | Scope statement. |
| 8 | Command list: `snapshot --label`, `list`, `diff`, `undo --dry-run`, `undo`, `redo`, `restore 12`, `status` | TRUE | All ran. `restore 12` with no such snapshot: "codex-undo: there is no snapshot #12 for this project (see codex-undo list)" rc=2 (README example id is only an example). |
| 9 | `undo N` selects the earlier turn starts recorded by hooks, or snapshots when no turn markers exist | TRUE | No markers: "Undo the last 1 snapshot: back to #1". With hook turn markers: `undo` -> "Undo the last turn: back to #6 (... codex, turn start (apply_patch: patch))"; `undo 2` -> "Undo the last 2 turns: back to #5 (... claude-code, prompt: do it)". |
| 10 | A restore saves the current supported files first so `redo` can restore that state | TRUE | `undo --yes` -> "The state before this was saved as #2: codex-undo redo puts it back."; `redo --yes` restored a2/b removed/c.txt back. `list` shows safety rows "before undo to #1". |
| 11 | `--cwd` selects the project; `--store` selects a separate store | TRUE | Used throughout; a second folder `nogit` (no .git) got its own project store hash and snapshot #1. |
| 12 | Gitignored files, including an ignored `.env`, are excluded and remain unchanged; undo/redo/restore print the notice to stderr | TRUE (mechanism) | `local-only.txt` (gitignored) stayed `LOCAL=2` after `undo --yes`; notice "Gitignored files (including ignored .env files) are outside snapshots and remain unchanged." appeared with `2>&1 >/dev/null` (stderr only). A file literally named `.env` not tested. |
| 13 | Requires Node 22+; build with `npm ci --ignore-scripts` and `npm run build` | CANNOT-VERIFY (build) | dist committed, ran as-is on Node 26; build not run (would rewrite dist). `engines` not rechecked in package.json beyond Node 22 mention. |
| 14 | Claude Code: add repo as local marketplace, install `codex-undo@codex-undo`; hooks and commands run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js"` with explicit `--agent claude-code`; no package fetch at hook time | TRUE (as text) | marketplace.json name `codex-undo`, plugin `codex-undo`; hooks.json PreToolUse matcher `Bash|Edit|Write|MultiEdit|NotebookEdit|PowerShell` and UserPromptSubmit both run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" hook --agent claude-code`. `commands/undo.md` uses `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *`. Install itself not run. |
| 15 | Codex: `node dist/cli.js install-codex` prints the proposed configuration; preview never writes | TRUE | Printed JSON for `PreToolUse` (`^(Bash|apply_patch)$`) and `UserPromptSubmit` and "Add this to <scratch codex home>/hooks.json (or run codex-undo install-codex --write, which backs the file up first)"; the scratch folder stayed empty. |
| 16 | `install-codex --write` applies with a backup and migrates recognized older registry/absolute-path commands, including commands mixed with unrelated hooks | PARTIAL | Existing hooks.json with an unrelated `echo mine` group and `npx -y codex-undo hook --agent codex`: "updated 1 existing hook command and added UserPromptSubmit ... (backup: ...hooks.json.bak-<timestamp>)"; `echo mine` kept, npx command replaced by absolute `dist/cli.js`. Fresh dir: written with no backup (nothing to back up). A single group mixing codex-undo and unrelated commands in one `hooks` array: not tested. |
| 17 | Generated command references this installed directory's absolute `dist/cli.js` | TRUE | `node "<install dir>/dist/cli.js" hook --agent codex`. |
| 18 | `--codex-home` selects a scratch configuration | TRUE | Used for cx and cx2. Note: not listed in `--help`. |
| 19 | Hook-trust: review/trust through the client; no bypass supplied | TRUE (output text) | "Next: start Codex and run /hooks to review and trust the new hooks. Codex skips hooks it has not trusted." No bypass flag in `--help`. |
| 20 | Hook listens for tool/turn events and snapshots before supported changes | TRUE | UserPromptSubmit -> row "claude-code turn ... prompt: do it"; PreToolUse Bash/Edit/Write -> snapshots; `Read` tool event -> rc 0, no new snapshot visible (list count unchanged by exit; not separately counted). Hook prints nothing and exits 0 (stdout empty, stderr 0 bytes). |
| 21 | Explicit agent flags authoritative; auto detection uses recognized provenance; ambiguous events labeled `unknown` | TRUE | `--agent codex` -> row "codex"; `--agent claude-code` -> "claude-code"; no flag with a plain payload -> `"source": "unknown"` (`Edit: a.txt`). |
| 22 | Content is compressed and deduplicated | CANNOT-VERIFY | Store has `blobs/`, `index.jsonl`; compression not inspected. After 3+ snapshots of 6 tiny files store reported "3 KB, 6 stored copies". |
| 23 | Automatic retention after manual snapshots, changed hook snapshots and applied restores; defaults 300 snapshots, 1GiB; `--keep`, `--max-store-mb` adjust | PARTIAL | `--help`: "--keep <n> ... (default 300)", "--max-store-mb <n> ... (default 1024)". `snapshot --keep 2` left 2 rows; hook with `CODEX_UNDO_KEEP=1` left 1 row. Retention after applied restores not isolated. |
| 24 | Hooks also accept `CODEX_UNDO_KEEP` and `CODEX_UNDO_MAX_STORE_MB` | TRUE | `CODEX_UNDO_KEEP=1` on a hook run -> 1 snapshot left. (`CODEX_UNDO_KEEP` did NOT apply to a manual `snapshot`: count stayed 3. `CODEX_UNDO_MAX_STORE_MB` did apply to manual and hook runs.) |
| 25 | Newest snapshot and latest redo point protected; unmet budget reported (exit 3 for manual operations; stderr and error log for hooks) | PARTIAL | Manual `snapshot --max-store-mb 0.0001` -> "Store budget exceeded by protected newest/redo data; no protected snapshot was deleted." rc=3 (also via env). Hook run with the env: rc 0, stderr "codex-undo: store budget exceeded by protected newest/redo data". Error log file not inspected. `--max-store-mb 0` is refused ("must be positive", rc=2). |
| 26 | Different projects have separate budgets | CANNOT-VERIFY | Separate per-project store directories exist (hash dirs) but budget independence not measured. |
| 27 | `prune --keep 100 --dry-run`, `prune --older-than 30d --dry-run`; explicit prune can remove history | TRUE | "Nothing to prune." for both; `prune --keep 3 --dry-run` -> "Would delete 6 snapshots (#1..#6) and keep 3. Dry run: nothing changed."; `prune --keep 3 --yes` -> "Deleted 6 snapshots and 4 stored copies (1 KB); 3 kept." |
| 28 | Excluded: gitignore rules, `.codex-undo-ignore`, Git metadata, dependency directories, symlinks | PARTIAL | `local-only.txt` (gitignore), `x.tmp` (`.codex-undo-ignore`), `node_modules/m.js` edits -> "Changes since #15 ...: 0 files". `.git` implicit. Symlink: `ln -s` on Windows made no testable link; CANNOT-VERIFY. |
| 29 | Default limits: 5MiB per file, 500MiB content, 50,000 files; size exclusions reported | TRUE | `--help` defaults 5/500/50000. A 6 MB file: "Left out (over 5 MB): big.bin". `--max-files 2` -> "more than 2 files to snapshot (raise --max-files ...)" rc=3; `--max-total-mb 0.00001` -> "project is over 0 MB ..." rc=3. |
| 30 | Nothing outside the selected project is restored | CANNOT-VERIFY | Not tested adversarially. |
| 31 | Background process change after a hook snapshot only captured by a later snapshot | CANNOT-VERIFY | Timing statement. |
| 32 | Store holds included file contents and metadata (may contain private source and credentials) | TRUE | `blobs/` dir and `index.jsonl` in store. |
| 33 | Labels use heuristic redaction | TRUE | `--label "deploy with token <fake ghp token>"` -> list row "deploy with token [redacted]"; raw token count in list 0. |
| 34 | No network used by snapshot or restore | TRUE | See #4 (0 attempts). |
| 35 | `npm test` and `npm run demo`; demo creates and removes an invented project | PARTIAL | `node --test` (dist committed, no build): "tests 68 / pass 66 / fail 0 / skipped 2" (README gives no count). Side effect: it left an untracked test-output folder (migration hooks.json and its .bak) inside the tool directory. `npm run demo` not run (builds). |
| 36 | CI configured for Node22/24 on Windows/Linux/macOS; Windows skips POSIX executable-bit and symlink tests | CANNOT-VERIFY | CI not run; 2 tests skipped in my run (reasons not read). |
| 37 | `npx codex-undo@0.1.0 ...` commands | CANNOT-VERIFY | Unreleased; same behaviour via `node dist/cli.js`. |
| 38 | License Apache-2.0, Copyright 2026 <author> | TRUE | LICENSE present in folder (not content-diffed). |

## Install route
The README now has an "Install from the pack" section naming the pack marketplace route.

## Still in README
No row in this file is marked FALSE, so nothing carries over. (Checked against the README text at commit a43661c.)
