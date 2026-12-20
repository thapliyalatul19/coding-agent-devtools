# Changelog

## RC2 final engineering

The combined project/date/header test runs scan, redact --dry-run and redact with identical --project-only --days 7 scope. Project A recent files change with recovery copies; project B, the 60-day-old transcript and the unreadable-header file remain byte-identical. Unreadable or missing-project session headers now produce an explicit skipped-session note without widening scope. Guided preview/apply remains a separate staged/log/project-files workflow; the combined transcript/date proof exercises the legacy scoped cleanup commands.

Runtime versions are unchanged; no publication is implied.

## 0.1.0

- Find likely secrets in supported agent settings, MCP configuration and transcript files.
- Mask detected values in reports; scanning is read-only by default.
- Redact selected files only when requested, with backups and a dry-run option.
- Includes optional hooks, a Claude Code plugin and a GitHub Action.
