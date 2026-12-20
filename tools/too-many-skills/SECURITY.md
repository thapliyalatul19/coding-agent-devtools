# Security and privacy

## What the tool reads and writes

- It reads your skill files, your Claude Code `settings.json`, and the list of installed plugins.
- It reads your local Claude Code session files (`projects/*/*.jsonl`) only to count how often each skill was
  called: names and counts leave that code, no prompt or message text is stored or printed.
- `optimize --apply` rewrites only the `description` line of a skill's frontmatter. `route` adds one hook entry
  and, if you ask, `skillOverrides` entries to `settings.json`, and writes its index under
  `~/.claude/too-many-skills/`. Every file is copied to `~/.claude/too-many-skills/backups/` before it changes.
- The hook runs on every prompt you type. It reads the prompt from stdin, scores it against the local index and
  prints at most one short sentence. It opens no network connection and calls no model.

## What leaves your machine

Nothing, unless you agree to a stated cost:

- `optimize` without `--no-model` and `route` without `--no-expand` make headless calls through your own
  Claude Code login. They send skill names, descriptions and the first part of each skill body to the model,
  the same as any Claude Code session that loads those skills.
- `route --embeddings` downloads a public model file once from Hugging Face.

## Plugin skills

Skills that come from a plugin are never edited: an update of the plugin would overwrite the change.

## Reporting a problem

Open an issue on the repository.
