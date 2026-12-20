---
name: permission-rules-debugger
description: Use when the user asks why Claude Code keeps asking for permission, wants fewer permission prompts, asks which allow or deny rules to add to settings.json, asks what a permission rule grants or why a rule doesn't work, or asks what a command would need to run without a prompt. Runs the permission-rules-debugger CLI, which reads settings files and recent session transcripts without changing anything.
---

# Permission Rules Debugger

`permission-rules-debugger` reads the user's Claude Code settings files (`~/.claude/settings.json`,
`.claude/settings.json`, `.claude/settings.local.json`, managed settings) and the transcripts of
recent sessions in this project. It re-checks each past tool call against the current rules in the
order Claude Code uses (deny, then ask, then allow; every part of a compound Bash command must be
allowed), groups what would prompt, and suggests narrow allow rules. It never edits settings.

## Steps

1. Run the report for the current project:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" --no-color
   ```

   Other forms:
   - `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" check "<command or Tool(arg)>" --no-color` explains one call,
     for example `check "npm run build && npm test"` or `check "Edit(src/app.ts)"`.
   - `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" test-rule "Bash(npm run *)" --no-color` shows what a new allow
     rule would have covered in past sessions, and warns if it is risky.
   - `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" lint --no-color` lists risky or broken rules only.
   - Add `--days 30` or `--all-projects` for more history, `--json` for machine output.

2. Separate observed refusal evidence, current-rule predictions, and unknown history. Explain what each proposed grant permits.
   Present "review" and "keep prompting" items as such; never recommend allowing a command the
   report marks high risk (rm, curl, git push, sudo, interpreters, cloud CLIs).

3. Do not edit settings as part of this diagnostic workflow. Give the user the rule and its scope for separate review. Never execute the command being inspected: pass it as a quoted data argument, preserving dollar signs, backticks, semicolons and other shell syntax literally.

Predictions are conditional on supported rule semantics and recorded context. Auto-classifier outcomes and dynamic PowerShell expressions remain unknown. The CLI warns when live conformance does not cover the installed version. Use Claude Code's /permissions for the current enforcing configuration.
