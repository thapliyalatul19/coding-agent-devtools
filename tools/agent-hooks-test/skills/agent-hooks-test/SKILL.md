---
name: agent-hooks-test
description: Use when the user asks whether their Claude Code or Codex hooks work, why a hook doesn't fire or doesn't block, which hooks run for a tool call, wants to test or debug a PreToolUse or Stop hook, or wants hook tests in CI. Runs the agent-hooks-test CLI, which reads settings and hook files without running anything unless the user asks for run or test.
---

# Hook Tester

`agent-hooks-test` loads hooks from every Claude Code source (`~/.claude/settings.json`,
`.claude/settings.json`, `.claude/settings.local.json`, managed settings, enabled plugins'
`hooks/hooks.json`) and from Codex (`~/.codex/hooks.json`, `config.toml`, the project's
`.codex/`). It applies Claude Code's documented matcher rules: exact names are case-sensitive,
`"Edit|Write"` is a list of exact names, anything with other characters is a regex, `if` only works
on tool events.

## Steps

1. Read-only overview (safe to run any time; it runs no hooks):

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" --no-color
   ```

   Other read-only forms:
   - `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" match PreToolUse Bash --input '{"command":"rm -rf dist"}'`: which hooks would fire, and why the
     others would not.
   - `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" lint` (add `--codex-compat` to check that Claude hooks would also work in Codex).
   - `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" samples`: the built-in sample events.

2. Only when the user asks to run or test their hooks (these execute the hook commands):
   - `run` (all samples) or `run bash-rm-rf write-env`: exit code, time, decision, stderr.
   - `test`: checks `hooks.test.json`; exits 1 on a mismatch.
   - `init` writes a starter `hooks.test.json`; run it only when the user asks for one.

3. Tell the user in a few lines what can never fire and why, what crashed or timed out, and any
   `bash-gap` finding: in auto mode Claude often edits files through Bash, so a guard on Edit/Write
   alone does not stop the same change.

4. Edit settings or hook scripts only when the user asks, and only the file a finding names. Re-run
   the same command afterwards.

The matcher and `if` logic follow the documented rules; `/hooks` in Claude Code shows what is
actually registered in a running session.
