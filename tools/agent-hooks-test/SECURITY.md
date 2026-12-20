# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub's "Report a vulnerability" form at
https://github.com/thapliyalatul19/coding-agent-devtools/security/advisories/new. Do not open a public
issue for a security problem. You should get a reply within a week.

## What the tool does

- Reads Claude Code and Codex settings and hook files (`~/.claude/settings.json`,
  `.claude/settings.json`, `.claude/settings.local.json`, managed settings, installed plugins'
  `hooks/hooks.json`, `~/.codex/hooks.json`, `config.toml`, `.codex/`). `list`, `match`, `lint`,
  `check` and `samples` only read.
- **`run` and `test` execute your hook commands**, with your user's permissions, exactly as the
  agent would. Only use them on hooks you trust. In CI, the GitHub Action runs the hooks committed
  to the repository; review hook changes in pull requests from forks before you let CI run them.
- `--evidence` reads tool names from recent Claude transcript files and writes a local cache by default;
  use `--no-cache` to avoid that cache write. It does not retain prompt or tool-input text.
- Writes other files only with `init` (`hooks.test.json`; overwrites only with `--force`) or
  `--junit FILE`.
- Sends nothing over the network. `npx` downloads the package from the npm registry when you run it
  that way. Your hooks may make network calls of their own when `run` or `test` starts them.
- Removes `CLAUDE_CODE_OAUTH_TOKEN` from the environment of hooks it starts, as Claude Code does.
  Other environment variables are passed through.
- Masks secret-looking values in its output. The masking is pattern-based; check output before you
  share it.

## A note on its results

A passing test shows that your hooks gave the expected answer for that sample event under the
documented rules. It is not proof that the agent can't get around them some other way.

## Supported versions

Only the latest release gets fixes.
