# Backlog

## Completed in RC2 final round

1. ~~Expanded Cursor release coverage.~~ Proven: invented skills, subagents, commands, hooks, plugins and AGENTS.md all flagged by check and diff after lock. The read-only installed-home count is recorded in listing-evidence/REAL-RUN.md.
2. ~~Snapshot cache location in --help.~~ Help uses the same defaultCacheDir function as snapshot storage, including LOCALAPPDATA, XDG and explicit-home precedence, and prints a privacy warning. Explicit --cache-dir is also displayed. JSON output is unchanged.
