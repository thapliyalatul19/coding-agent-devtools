# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub's "Report a vulnerability" form at
https://github.com/thapliyalatul19/coding-agent-devtools/security/advisories/new. Do not open a public
issue for a security problem. You should get a reply within a week.

## What the tool does

- Reads Claude Code settings files and transcripts (`~/.claude/settings.json`,
  `<project>/.claude/settings.json`, `<project>/.claude/settings.local.json`, managed settings,
  `~/.claude/projects/**/*.jsonl`). Read-only.
- Never writes or changes a file. Suggestions are printed for you to copy.
- Sends nothing over the network. `npx` downloads the package from the npm registry when you run it
  that way.
- Output can include commands and file paths from your sessions. Transcripts can contain secrets you
  typed into commands; check output before you share it.

## A note on its advice

The suggestions are a starting point. A rule marked "low risk" still lets Claude run that command
without asking. Read each rule before you add it.

## Supported versions

Only the latest release gets fixes.
