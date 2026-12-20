---
description: Check a commit or a log, preview exact edits and manage private recovery copies.
argument-hint: "[preview|apply|recover] [--scope staged|log|project-files] [--log file]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *), AskUserQuestion
---
Arguments: `$ARGUMENTS`

With no explicit scope, offer these choices with AskUserQuestion:
- **Check what I'm about to commit**: only staged added/modified files in this project. Refuse a file
  whose working bytes differ from the index. Cleanup edits the working copy; the user reviews and
  stages it again. No personal settings or unrelated logs.
- **Check a log I want to share**: exactly the log the user selects. Ask for that file if absent;
  never search unrelated history. No other project files or personal settings.
- **Project files only**: recognized agent configuration and rules in this project; no home files.
  Subfolders are included only with --recursive.
If a menu is unavailable, use project-files and state its scope.

Run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" preview --scope <choice> --no-color` with the selected
--cwd, --home, --days, --log and every --exclude unchanged. Treat each argument as one shell argument.
Show all exact paths, edit counts, exclusions and manual-edit files. Never print secret values.
Offer **Exclude a file**, **Apply these edits**, **Cancel**. Excluding adds --exclude and reruns the
preview. Cancel makes no writes. Applying needs the fingerprint the user just approved:
`node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" apply <same scope arguments> --expected <fingerprint> --yes --no-color`.
A stale or missing fingerprint is a stop: show a new preview and ask again. Never auto-approve it.
Keep --no-backup if the user deliberately selected it; this run will have no recovery.

Report fixed, skipped, unresolved and needs-manual-edit separately. With recovery, show the exact
per-run directory outside the project and each original/backup pair. Run recover --run <directory>
to list IDs, then offer **Keep for now**, **Restore original**, **Delete this backup** per entry.
Keep writes nothing. Restore/delete first run without --yes to preview the exact paths; after approval
repeat with --yes. Refusal on changed backups or later edits must not be overridden. Never use wildcards.
Show rotation advice only when the user says it was shared (--exposed) or tracked files imply possible
exposure. Local cleanup does not revoke a credential.

Explicit legacy scan/redact invocations remain supported. Preserve all scope options from scan to
redact --dry-run, redact and follow-up scan. Show the exact paths and counts, obtain cleanup consent,
and name every in-place .bak copy. Never silently switch a legacy invocation to a wider scope.
