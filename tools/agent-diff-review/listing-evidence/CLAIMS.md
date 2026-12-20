# agent-diff-review README claims (build 0.1.0, Node v26.15.0, Windows 11)

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 62 tests, 62 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Available comparisons auto-open once per window; explicit Open and Cancel-first deletion warnings remain. The final release artifact is agent-diff-review-0.1.0-rc2-final.vsix. Packaging and the clean-profile installed Keep/Undo walk run after this documentation commit, as required by the release order. The final engineering hand-back supplies the observed result, exact source/docs commit, artifact SHA256 and installed-byte comparison. This documentation snapshot does not fabricate that post-commit result.

Primary test: [`test/extension.test.mjs`](../test/extension.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/agent-diff-review:review-changes`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.
Checked against the README before commits 917f6fa, 4ddb49c and a43661c; every claim marked FALSE here was corrected in those commits.

Scratch projects only; `CODEX_UNDO_HOME` pointed at scratch stores. "The validation walk" below means a separate independent walk of the packaged extension that produced its own report.

| # | claim | verdict | evidence |
|---|---|---|---|
| 1 | Run "Agent Diff Review: Start Review Baseline Now", then Source Control > Agent Changes shows changes | CANNOT-VERIFY | VS Code UI not driven. Command titles exist in package.json contributes (`Start Review Baseline Now`, `Set Up Claude Code and Codex Hooks`, `Review Changes Since...`, `Keep All`, `Undo All`, `Refresh`). CLI equivalent `baseline` then edit then `status` works: "1 agent change since baseline #1 ... M a.txt +1 -0". |
| 2 | Runs locally; viewing and Keep leave project files unchanged | TRUE (CLI) | After `baseline/status/diff/list`, `git status --porcelain` showed only my own edits; nothing written into project. Help: "Nothing in your project or its git repo is written". Keep (UI) CANNOT-VERIFY. |
| 3 | Reads shared Codex Undo snapshots | TRUE | `where` store = `<store dir>/<hash>` under CODEX_UNDO_HOME; default store `<home>/.codex-undo/<hash>`. dist/undo-source-provenance.json lists 7 files from `../codex-undo/src`. |
| 4 | Install packaged .vsix via Extensions: Install from VSIX | CANNOT-VERIFY | GUI step. No .vsix is in the tool folder; the independent validation walk built one and found its dist byte-identical to the committed dist. The README does not say where a user gets the .vsix. |
| 5 | Requires VS Code 1.106 or later | TRUE (declared) | package.json engines.vscode `^1.106.0`. Not run on older VS Code. |
| 6 | CLI requires Node 22 or later | TRUE (declared) | package.json engines.node `>=22`. Run only on Node 26.15; 22 not tested. |
| 7 | Typography "VS Code1.106" and "Node22" | FALSE (typo) | README.md literally contains `VS Code1.106` and `Node22` (missing space). |
| 8 | Keep accepts current content into a review sidecar without changing the original Undo snapshot | CANNOT-VERIFY | Extension UI; not run. |
| 9 | Undo applies an editor edit and saves by default | CANNOT-VERIFY (setting TRUE) | package.json `agentDiffReview.saveAfterUndo` default `true`. Behaviour is UI. |
| 10 | Deleting a created file asks confirmation; deletion cannot be recovered with Ctrl+Z or tool Undo | CANNOT-VERIFY | The independent validation walk found the confirmation prompt present and mutation-tested; tool-Undo half accurate; Ctrl+Z half "NOT PROVEN" (that half is no longer in the README). |
| 11 | Keep All and Undo All ask first | CANNOT-VERIFY | UI; commands exist in package.json. |
| 12 | "Review Changes Since..." selects an older retained baseline | CANNOT-VERIFY | UI; command exists. CLI analogue `--baseline <id>` listed in help. |
| 13 | Run "Set Up Claude Code and Codex Hooks" copies a command that previews config; preview writes nothing; `--write` applies it with a backup | PARTIAL: TRUE for CLI | `install-hooks` printed "Would add UserPromptSubmit and PreToolUse. The file would then read:" and created no file (`ls codexhome` = no such dir; `.claude/` not created). `--write` with backup: the validation walk ("install-hooks --write into a scratch settings file works"); I did not run `--write` myself. The UI command that copies it: CANNOT-VERIFY. |
| 14 | Codex hooks also need the client's normal trust step | CANNOT-VERIFY | Depends on Codex; the validation walk says "Codex needs /hooks trust, not done". |
| 15 | Hook invocation uses the installed CLI, no package download | TRUE | Preview command is `node "<install dir>/dist/cli.js" hook --agent claude-code`; plugin hooks.json uses `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" hook ...`. No npx/npm. |
| 16 | An existing Codex Undo hook writes the shared snapshots this view reads | CANNOT-VERIFY | Needs a live Codex Undo hook; same store layout/provenance (claim 3) supports it. |
| 17 | A shell edit is visible only when a baseline existed before the edit; human edits after baseline also appear | TRUE | Edited a.txt by shell after `baseline`: shown as M. A file edited before the baseline is not shown (baseline #2 then `status` = "nothing changed"). Tool is file-diff based, no attribution. |
| 18 | Default store is `CODEX_UNDO_HOME` or the `.codex-undo` folder in the home directory | TRUE | `where` with env set: store under CODEX_UNDO_HOME; unset: `<home>/.codex-undo/<hash>`. |
| 19 | `--store` selects another root | CANNOT-VERIFY (listed in help) | Flag in `--help` ("--store <dir>"); I did not run it. |
| 20 | `AGENT_DIFF_REVIEW_HOME` is a compat override when `CODEX_UNDO_HOME` is absent | TRUE (absent half) | `AGENT_DIFF_REVIEW_HOME=<scratch> where` -> "Store: <scratch>/<hash>". Precedence when both set not run. |
| 21 | Old `.agent-diff-review` baselines in the home directory left untouched, not migrated | CANNOT-VERIFY | No old store present to test. |
| 22 | If `.agent-diff-review-ignore` exists, capture/current-state reads stop with a migration notice | TRUE | `status` with the file: "legacy project ignore file ... is present. Diff Review is fail-closed: merge its intended rules into \".codex-undo-ignore\" ..." rc=2. |
| 23 | Never edits/deletes either ignore file automatically | TRUE | File still present after the failing `status` (I removed it myself afterward). |
| 24 | Gitignored files excluded | TRUE | `ign.log` (in .gitignore) modified after baseline: not in `status` output. |
| 25 | Symlinks excluded | CANNOT-VERIFY | `ln -s` on this Windows Git Bash produced a plain copy (listed as untracked `sym`); real symlink not creatable. |
| 26 | Files above configured limits excluded; oversized files appear with limit notice when detectable | TRUE with a caveat | `--max-file-mb 1`: 3 MB file -> `M big.txt too large to diff`; new baseline with that flag stored 1 file. A 6 MB untracked file at default limit was silently absent (no notice) - README hedges "when detectable". Caveat (not a README claim): `--help` says default 2 MB, yet a 3,000,000-byte file was captured and diffed with no flag. |
| 27 | Binary content has whole-file operations only | PARTIAL | `status` shows `M bin.dat binary` (no line counts). Whole-file Undo is UI: CANNOT-VERIFY. |
| 28 | No merge against concurrent edits | CANNOT-VERIFY | UI Undo behaviour. |
| 29 | An agent pruning the shared store may remove an older baseline | TRUE | `prune --keep 1` on the store: "Deleted 4 baseline(s): #1 #2 #3 #4", `list` then showed only #5. |
| 30 | CLI subcommands `status`, `diff`, `list`, `baseline`, `where`, `install-hooks` exist | TRUE | Each run, rc=0 (outputs above); `--version` = 0.1.0. |
| 31 | `prune --keep N` preserves current review pointer and last redo point | PARTIAL | Kept the newest (#5, marked `>` reviewed). Redo point not exercised. |
| 32 | CLI commands operate on same project store as the panel | CANNOT-VERIFY | Panel not run; same store resolution code per provenance. |
| 33 | Settings `baselineMode` (unreviewed, latest prompt, session start, latest manual, oldest), `autoRefresh`, `codeLens`, `saveAfterUndo`, `maxFileSizeMB`, `storePath` | TRUE | package.json configuration: baselineMode enum [unreviewed, latestPrompt, sessionStart, latestManual, oldest]; all six keys present (defaults: unreviewed,true,true,true,2,""). |
| 34 | Review comments and terminal sending are outside this version | TRUE | No such commands in package.json contributes; commands/review-changes.md says "Comments and sending to terminals are deferred." |
| 35 | Build: `npm ci` then `npm test`, needs sibling codex-undo/src | TRUE (via evidence) | `npm test` = `npm run build && node --test` (would rewrite dist, so not rerun). The author's test log tail: "fail 0". Sibling `tools/codex-undo/src` exists in the tool pack. |
| 36 | Build writes source hashes to dist/undo-source-provenance.json | TRUE | File exists; I recomputed sha256 of all 7 listed files: 0 mismatches. |
| 37 | Packaged runtime files need no sibling checkout or runtime dependencies | TRUE | package.json has only devDependencies; cli.js ran from dist alone in scratch. |

## Newcomer / install notes
- The plugin also bundles hooks (UserPromptSubmit + PreToolUse) that auto-capture baselines; the README describes only the manual "Set Up Hooks" route and does not say plugin install already wires hooks, so a user could double-install hooks.
- Step 1 "Install .vsix": the README does not say where to obtain the .vsix; none ships in the tool folder.
- A newcomer cannot follow the build step without the whole `tools/` folder (it needs the sibling codex-undo source); the README does say so.

## Still in README
None. Row 7 (FALSE, spacing typo): the current README reads "VS Code 1.106" and "Node 22" with the space. (Checked against the README text at commit a43661c.)
