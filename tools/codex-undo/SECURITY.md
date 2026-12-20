# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub's "Report a vulnerability" form at
https://github.com/thapliyalatul19/coding-agent-devtools/security/advisories/new. Do not open a public issue
for a security problem. You should get a reply within a week.

## What the tool does

- Reads files in the project folder, except gitignored ones, `.git`, `node_modules` and similar
  folders. Never follows symlinks.
- Writes gzipped copies of those files and snapshot lists to `~/.codex-undo/` (or `CODEX_UNDO_HOME`).
  That folder holds a copy of your code, and of any gitignored file you re-include in
  `.codex-undo-ignore`; protect it like a backup.
- `undo`, `redo` and `restore` change files in the project only after you confirm or pass `--yes`,
  save the current state first, and refuse to write through symlinks or outside the project folder.
- `install-codex --write` edits `~/.codex/hooks.json` after making a backup copy.
- Sends nothing over the network. `npx` downloads the package from the npm registry when you run it
  that way, including from the hooks.
- Snapshot labels summarise prompts and commands with secret-looking values redacted. The redaction is
  pattern-based and can miss a secret; check `codex-undo list` before you share its output.

## Supported versions

Only the latest release gets fixes.
