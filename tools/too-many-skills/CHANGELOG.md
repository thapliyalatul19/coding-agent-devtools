# Changelog

## RC2 final engineering

Terminal conflict cancellation now ends with Cancelled; no files changed. It preserves all bytes and the existing exit-1 contract. Genuine restore mismatches still say Restore did NOT verify. Preview, safe repair, repair/Undo/Done choices and cost disclosure retain their prior behavior. The ranking, expansion, embedding, index and benchmark scoring paths are unchanged; no new model benchmark run was needed.

Runtime versions are unchanged; no publication is implied.

## 0.2.2 - 2026-12-19

README repair after a fresh-reader check and product questions.

- **Two different token numbers carried one label.** `tune` printed an estimate (`about 834`, characters / 4, your
  skills only) and, after a change, "List tokens per request (measured): 3000 -> 2000", which was the whole Skills row
  of `claude -p /context`: it includes about 2,000 tokens of built-in skills Claude Code lists itself and is rounded to
  0.1k. Now the summary says "estimate from text length"; the after-change line is your own skills' per-skill
  `/context` rows ("built-in skills not counted"), with "at most" when a row reads "< 20"; the report shows the
  whole row separately. Without a measurement the line says it is an estimate. Parser fixes: rows that read "< 20"
  (skills listed by name only) were dropped before, and a Skills row below 1,000 tokens (no "k") was read as thousands.
  Tests: `tests/test_measure.py`.
- **Hint "never fires": not a bug.** The hint goes to the model, not to the screen. The hook is silent by design when the
  best match is a skill still fully listed, below the confidence floor, a slash command, or non-JSON input. Verified
  end to end, including in a real `claude -p` session. Test: `tests/test_hint.py`. README shows how to run the hook by hand.
- **`tune --apply` starts Claude Code against the config folder** to run `/context` (no model call); Claude Code then
  creates its own entries there, which `undo` and `uninstall` do not remove. Documented, not changed.
- **`undo` and `uninstall` remove files the tool created.** Documented (output already said so).
- README: menu-to-command table, real screens from the test fixture, install layout for the pack repo
  (`tools/too-many-skills`), `CLAUDE_CONFIG_DIR` commands for bash and PowerShell, every number sourced to a named file
  or removed, claims about Claude Code commands I could not verify removed, `plugin validate` result stated.
- Evidence for the new statements: `reports/v0.2.2/`.
- **Public benchmark remeasured with 0.2.2 (2026-12-19).** 40 pinned public skills, `claude-haiku-5-5`, 30 probes per
  arm, one run: skill list in the request 4,100 -> 780 tokens; mean first-request input 13,192 -> 9,598 (-27.2%; the
  withdrawn 12-18 figures are no longer quoted); right skill or none 26/30 -> 27/30; router top-2 74/77 (96.1%), 2/30 false
  pushes. Commands and limits: [report](reports/public40-20261219/report.md). New `benchmarks/make_inputs.py`.
  Hook time was not remeasured; none is published.
- No result from the private skill estate is published. Its old report has been withdrawn.

## 0.2.1 - 2026-12-18

- Renamed to Too Many Skills (`too-many-skills`). One-line job: "Load only the skills this prompt needs."
  Plugin and marketplace name, entry script (`too-many-skills.py`), slash commands (`/too-many-skills:optimize`,
  `/too-many-skills:run`), Python package (`too_many_skills`), state folder (`~/.claude/too-many-skills/`) and
  environment variables (`TOO_MANY_SKILLS_*`) all follow. It ships as one plugin inside the public pack repo
  `thapliyalatul19/coding-agent-devtools` (folder `tools/too-many-skills/`).
  **Upgrading from 0.2.0 or earlier: run the old `python skill-router.py undo` (or `uninstall`) BEFORE updating.** An install
  made under the old name keeps its backups in `~/.claude/skill-router/` and its hook in `settings.json` points at
  `skill-router.py`; the new version does not read the old folder.
- Version is 0.2.1 in `plugin.json`, the marketplace entry (it said 0.1.0 and `claude plugin validate .` warned),
  `pyproject.toml` and the package. `claude plugin validate .` now passes with no warning.
- Usage history (30 days of session files): the 20 s limit now covers the whole read, including listing the
  folders (before, only the file loop was timed); a single line over 8 MB is skipped instead of loaded; a progress
  line (files read of total) goes to stderr at most every 2 s; an incomplete count (time limit, or more than 2,000
  recent files) is labelled `PARTIAL usage history` in the terminal, the summary, `--summary --json`
  (`usage_partial`) and the report, and the never-used count is marked "may be too high".
- `tune` and the menu print one stderr line before reading, so the first screen never looks hung.
- Hook hint now starts "Too Many Skills (a local keyword match ...)".
- Old-name history kept for the record: 0.2.0 and 0.1.0 below were released as `skill-router`.

## 0.2.0 - 2026-12-18

- `python skill-router.py` with no arguments: five-line summary and a four-choice numbered menu; `/skill-router:optimize`
  shows the same choices inside Claude Code.
- `tune`: one command, dry run by default; every proposed change with a class (safe, medium, risky) and a reason;
  `--apply safe|all`; `--summary`; HTML report; `undo --last`.
- Default trim rule changed: only your own long descriptions that have not been used recently (v0.1 trimmed
  everything). Old before-and-after probe outcomes are not carried forward as current evidence.
- Fix: plugin-marketplace skills are never trimmed or hinted (Claude Code ignores `skillOverrides` for them).
- New: skill usage counted from local session files (30 days, 20 s cap); never-used skills flagged, never deleted.
- Experimental, off: should-not-match examples per skill and a quiet rule (measured too small to ship on).
- README: compared with Claude Code's own `/skill-doctor`, `/skills`, `claude plugin validate`, and other routers;
  session, cost and speed numbers.

## 0.1.0 - 2026-12-18

First release.

- `scan`: every skill (user, project, enabled plugins) with listed length, text past the 1,536-character cap,
  trigger visible or not, broken YAML that makes Claude Code drop the description, duplicate and shadowed
  names, near-duplicate descriptions, shared trigger phrases, dead file references.
- `optimize`: rules-only rewrite (quote, move the trigger first, trim) or one headless model call; shown as a
  diff; written only with `--apply`; every file backed up; skill bodies never edited; plugin skills never edited.
- `route`: a local UserPromptSubmit hook. Keyword arm (BM25 over name, description, body terms and a one-time
  vocabulary expansion) plus an optional meaning arm (a 30 MB static embedding model read in pure Python).
  Names one or two skills, or nothing below a confidence floor. Optionally lists chosen skills by name only
  (`skillOverrides: "name-only"`), which keeps them invocable.
- The hint carries the named skill's own short description (first 300 characters) when the skill is listed by name
  only, and tells the model to ignore it when it does not fit. With a trimmed list the hint names only trimmed
  skills, and says nothing when the best match is still fully listed.
- The runner-up is also named when it is within 0.03 of the first match.
- Hook start-up: one prebuilt cache file (`index.cache`, Python `marshal`, tagged with the Python version; rebuilt
  from `index.json` when another version reads it), no `json`, `re` or `runpy` import on the hot path, packed
  vocabulary. The historical timing figure is not retained as a current performance claim.
- `undo` and `uninstall`: restore every changed file byte for byte.
- Claude Code plugin: `.claude-plugin/plugin.json`, a marketplace file and the `/skill-router:run` command.
- `skill-router.py` runs the tool from a clone without installing anything.
- Benchmarks: the 40 most-starred public skills (pinned list and fetch scripts), blind-judged prompt sets
  including no-skill near-miss requests, router and model before/after runs (`benchmarks/estate_flow.py`,
  `benchmarks/router_bench.py`, `benchmarks/hook_time.py`).
