---
description: Run too-many-skills (scan, optimize, route, status, undo, uninstall) on this machine's Claude Code skills
argument-hint: scan | optimize [--no-model] [--apply] | route --embeddings --yes [--trim-all] | status | undo | uninstall
allowed-tools: Bash(python:*), Bash(python3:*), Bash(py:*)
---

Run this command with the Bash tool and show the user its output unchanged:

python "${CLAUDE_PLUGIN_ROOT}/too-many-skills.py" $ARGUMENTS

If `python` is not found, try `python3`, then `py -3`. Do not change any argument. If the output says a step
costs a model call and asks for `--yes`, stop and ask the user before running it again with `--yes`.
After `route`, `undo` or `uninstall`, tell the user to start a new Claude Code session so the change loads.
