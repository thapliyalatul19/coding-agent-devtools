# Changelog

## RC2 final engineering

Successful hook observations are recorded even when content is unchanged. Snapshot and capture times use local offsets. Bare undo previews, warns about later human edits, and applied rollback offers Redo. Hand-fed hook evidence is distinct from a live client lifecycle.

Runtime versions are unchanged; no publication is implied.

## 0.1.0

- Save local snapshots of supported project files and inspect them with list, diff and status commands.
- Undo, redo or restore changes after reviewing the plan; a safety snapshot is saved first.
- Install optional hooks for Claude Code and Codex, or use the Claude Code plugin command.
- Gitignored files, dependency directories and symlinks are excluded from snapshots.
