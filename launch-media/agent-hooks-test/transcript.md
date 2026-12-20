[0:00] $ node dist/cli.js check --cwd . --home home --file settings.json --managed-dir none --no-color
[0:03] 1 hook from 1 file (Claude Code: 1, Codex: 0)
[0:03] PreToolUse (1)
[0:03]   #1  matcher "bash"  file  settings.json
[0:03]        node "C:\demo\agent-hooks-test\harmless.mjs"  timeout 600s default
[0:03] Files read
[0:03]   file             settings.json  1 hook
[0:03] Lint: 1 error, 0 warnings, 0 notes
[0:03]   ERROR matcher-case  #1 PreToolUse "bash" (file)
[0:03]         "bash" never matches: names are case-sensitive and the tool is "Bash"
[0:03]         fix: write "Bash"
[0:03] Next: agent-hooks-test match PreToolUse Bash   |   agent-hooks-test run (runs your hook commands)
[0:03] Read-only: no hook script was run.
[0:05] $ node dist/cli.js match PreToolUse Bash --why --cwd . --home home --file settings.json --managed-dir none --no-color
[0:08] PreToolUse Bash: 0 of 1 PreToolUse hook would fire (0 on other events)
[0:08]   no    #1 matcher "bash"  file  settings.json
[0:08]         node "C:\demo\agent-hooks-test\harmless.mjs"
[0:08]         - exact names are case-sensitive: "bash" is not "Bash"
[0:08]         Suggested spelling: "bash" -> "Bash" (not saved).
[0:08]         Read-only example: agent-hooks-test match --sample bash-npm-test --why
[0:08]         Preview with that spelling: would fire. No script executed.
[0:08] Read-only: no hook script was run.
[0:09] $ node dist/cli.js run --event PreToolUse --tool Bash --dry-run --cwd . --home home --file settings.json --managed-dir none --no-color
[0:14] Script paths / commands selected (run with your user permissions, even with sample input):
[0:14] Dry run: these hook commands would run with sample input (0 hooks, 1 event; each run is capped at 60s)
[0:14]   PreToolUse Bash
[0:14]      no hook fires
[0:14] Nothing was run (--dry-run).
[0:15] $ node check.mjs absent
[0:16] marker.txt absent: no hook script has run
[0:17] $ node fix-hooks.mjs
[0:18] settings.json: PreToolUse matcher "bash" -> "Bash"
[0:19] $ node dist/cli.js test --cwd . --home home --file settings.json --managed-dir none --no-color
[0:22] Script paths / commands selected (run with your user permissions, even with sample input):
[0:22]   node "C:\demo\agent-hooks-test\harmless.mjs"
[0:22] hooks.test.json
[0:22]   PASS  PreToolUse Bash  (none, 1 hook)
[0:22] 1 passed, 0 failed
[0:23] $ node check.mjs present
[0:24] marker.txt present: the harmless script ran
