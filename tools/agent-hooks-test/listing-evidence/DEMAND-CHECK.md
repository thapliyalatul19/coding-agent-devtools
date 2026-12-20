# agent-hooks-test demand check, 2026-12-19

Ten public reports from people who could not tell whether Claude Code or Codex hooks were loading or firing. Every link below was opened (GitHub ones through `gh issue view`, the rest through a page fetch). All are closed unless noted. Summaries are paraphrased.

## Ten pain reports

| # | Link | What the person struggled with |
|---|---|---|
| 1 | https://github.com/anthropics/claude-code/issues/20265 | Hooks do not always fire and the reporter cannot see why. |
| 2 | https://github.com/anthropics/claude-code/issues/5093 | Hooks in the config file are detected but never run; no way to see the reason. |
| 3 | https://github.com/anthropics/claude-code/issues/2891 | A written test of hook scripts shows none firing even though the docs were followed. |
| 4 | https://github.com/anthropics/claude-code/issues/3179 | Pre and post tool hooks do not trigger on WSL2 though the config looks right. |
| 5 | https://github.com/anthropics/claude-code/issues/6403 | Post-tool hooks never run, though they work when the script is called by hand. |
| 6 | https://github.com/anthropics/claude-code/issues/14493 | Pre-tool hooks configured with a Bash matcher do not execute; reporter shows the config is right. |
| 7 | https://github.com/anthropics/claude-code/issues/10401 | Session and prompt hooks only fire when the CLI is started in debug mode. |
| 8 | https://github.com/anthropics/claude-code/issues/30143 | Project hooks do not fire in non-interactive `-p` mode and nothing says so. |
| 9 | https://github.com/anthropics/claude-code/issues/15585 | Post-tool hooks do not fire on macOS. |
| 10 | https://github.com/openai/codex/issues/35863 | Codex Desktop shows a trusted startup hook but its command never runs (Codex side). |

Extra context, not counted: https://dev.to/rulestack/claude-code-hooks-not-firing-how-to-verify-what-actually-ran-44f (a write-up saying a working hook and a missing hook look identical, so it gives a manual checklist) and https://aident.ai/blog/fix-codex-desktop-project-hooks-not-running-trust (Codex project hooks need review and trust before they run).

Reading of the pattern: the common complaint is "configured, no error, nothing happens". Most of these are the cases agent-hooks-test targets (which file loaded, which matcher matches, which hook is skipped and why). Several are real product bugs it cannot fix (extension host, `-p` mode, regressions); it can only show what is loaded and what would match.

## Three nearest alternatives

| Tool | Link | How it differs |
|---|---|---|
| hookprobe | https://github.com/kVadrum/hookprobe | Runs ONE PreToolUse hook script against synthetic input and prints its allow/ask/deny decision, with batch fixtures. It executes the script. It does not read your settings, list what is loaded, or explain why a hook would not match. Claude only. |
| Hook Gym | https://pypi.org/project/hook-gym/ (details read from https://pypi.org/pypi/hook-gym/json) | Python harness that feeds 64 built-in violation cases to your hook scripts and shows which are blocked. It is a security guardrail test suite, not a loaded-config or matcher diagnosis. Claude only. |
| HookLab | https://dev.to/felipeelias/hooklab-watch-your-claude-code-hooks-in-real-time-42n3 | Live browser dashboard (Docker) that shows hook events as they arrive, using Claude Code HTTP hooks. It observes what fired after the fact; it does not lint config or predict matches, and needs hooks changed to post to it. Claude only. |

One more found but NOT opened (page returned 404 to my fetch, so not counted): the browser "Claude Code Hooks Simulator" at claudhq.com.

What is different about agent-hooks-test: reads the real settings and plugin files for both Claude Code and Codex, shows every hook with its file, lints matchers, and answers "would this hook fire for this event, and if not why", without running anything unless asked.
