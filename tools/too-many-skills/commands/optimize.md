---
description: Check your Claude Code skills, then fix them with one choice (shows the report first, changes only what you pick)
allowed-tools: Bash(python:*), Bash(python3:*), Bash(py:*), AskUserQuestion
---

Step 1. Run this with the Bash tool (it changes nothing) and show the report and proposed repairs it prints:

python "${CLAUDE_PLUGIN_ROOT}/too-many-skills.py" tune --preview

If `python` is not found, try `python3`, then `py -3`.

Step 2. Use the AskUserQuestion tool with ONE question and four options in this order. Only the repairs have numbers; Undo and Done are separate actions:

1. Repair unreadable skill descriptions - no model calls
2. Repair descriptions, shorten rarely used entries and install routing (uses Claude model calls on your login; 30 MB download)

U. Undo the last repair
D. Done - leave everything unchanged

After those choices, offer a separate S action: Save the report - no repairs or model calls. This is available by free-text request; it is not a fifth AskUserQuestion option.

If AskUserQuestion is not available, show repairs as 1 and 2, then separate actions U Undo, D Done and S Save the report, in that order. Accept words as well as these letters.
Do not invent or estimate a numeric model-call count. State only the cost information printed by the CLI.
The choice is the consent: ask nothing more.

Step 3. Run the matching command with the Bash tool and show its output unchanged:

- 1: python "${CLAUDE_PLUGIN_ROOT}/too-many-skills.py" tune --apply safe --no-open
- 2: python "${CLAUDE_PLUGIN_ROOT}/too-many-skills.py" tune --apply all --yes --no-open
- U: python "${CLAUDE_PLUGIN_ROOT}/too-many-skills.py" undo --last
- D: Stop without running another command; the preview is already visible.
- S: python "${CLAUDE_PLUGIN_ROOT}/too-many-skills.py" tune --no-open

Step 4. After option 1 or 2, show the five "after" lines and use AskUserQuestion once more with two options:
`Undo` (run `python "${CLAUDE_PLUGIN_ROOT}/too-many-skills.py" undo --last`) and `Done`. Without AskUserQuestion, show U Undo and D Done as separate actions, not repair numbers. Ask at most two questions in a row. After any change, tell the user to start a new Claude Code
session so it loads.

If Undo detects later edits, show the affected paths and offer Cancel first or Keep those edits. Never overwrite them. The noninteractive CLI cancels rather than silently choosing.
After an explicit Keep choice, rerun the same undo with --keep-changed. It preserves every conflicting
path and undoes only untouched files. Cancel runs nothing.
