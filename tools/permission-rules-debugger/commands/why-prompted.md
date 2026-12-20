---
description: Explain current Claude Code permission rules and recorded refusal evidence
argument-hint: "[check <call> | test-rule <rule> | blocked | lint | rules --explain] [--days N]"
allowed-tools: AskUserQuestion, Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *)
---

Run the bundled tool with the supplied CLI arguments:

```bash
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" $ARGUMENTS --no-color
```

Treat the inspected command as quoted data, never as shell code to execute. Preserve literal substitutions, dollar signs and separators. Explain observed events separately from current-rule replay and unknown history. State the matching rule and source when present; do not invent a historical deciding rule. Report compatibility/coverage warnings. Do not edit permission settings or add grants in this workflow.

For a user who wants to start from a recent prompt, run `recent --json` with the same project/home/date
scope. Offer the returned call labels and IDs as choices, plus Cancel. Do not execute the command text.
On selection run `inspect <id>`; show the deciding rule and its source, then the narrow exact-match
preview against recent calls. Show previously rejected examples first and unknown past decisions in
a separate group. A preview is not a past approval. Never change permissions automatically.
