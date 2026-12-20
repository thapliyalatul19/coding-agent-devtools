[0:00] $ node dist/cli.js scan --cwd project --home home --no-home --no-color
[0:03] Scanning 2 transcript files (0.0 MB)...
[0:03] Found 1 secret in 2 places
[0:03] Scanned 2 files (Claude Code, MCP configs), 0 transcript lines.
[0:03] 0 low-confidence matches held back; add --all to see them.
[0:03] .claude/settings.local.json  Claude Code local settings (allow/ask/deny rules)
[0:03]   HIGH  GitHub token  allow rule #1
[0:03]         Bash(echo «ghp_…(40 chars)»)
[0:03] .mcp.json  MCP servers (project .mcp.json)
[0:03]   HIGH  GitHub token  mcpServers.invented.env.TOKEN
[0:03]         «ghp_…(40 chars)»
[0:03] What to do
[0:03]   1. Rotate every secret above: revoke it and make a new one. Deleting it does not un-leak it.
[0:03]   2. Clean local rules and transcripts: npx agent-secret-scan@0.1.0 redact --dry-run, then without --dry-run (plugin: /agent-secret-scan:secret-scan).
[0:03]   3. MCP configs: reference an env var instead of the token, e.g. "GITHUB_TOKEN": "${GITHUB_TOKEN}".
[0:03]   4. Next time, use env vars, and don't pick "Yes, and don't ask again" for a command with a
[0:03]      password in it: Claude Code saves that exact command in .claude/settings.local.json.
[0:04] $ node dist/cli.js preview --scope project-files --cwd project --home home --no-color
[0:07] Cleanup preview (project-files; no files changed):
[0:07]   C:\demo\agent-secret-scan\project\.claude\settings.local.json: 1 edits
[0:07]   C:\demo\agent-secret-scan\project\.mcp.json: 0 edits
[0:07]   needs manual edit: C:\demo\agent-secret-scan\project\.mcp.json
[0:07] Approval fingerprint: 68877a34fcef110800b8829366ca6002ed991a832a7fde7928481a3a15d393d6
[0:07] Exclude a file with --exclude <path> and preview again. Apply requires the same arguments, --expected <fingerprint> and --yes.
[0:08] $ node dist/cli.js apply --scope project-files --cwd project --home home --expected 68877a34fcef110800b8829366ca6002ed991a832a7fde7928481a3a15d393d6 --yes --no-color
[0:13] Exact approved paths and edit counts before writing:
[0:13]   C:\demo\agent-secret-scan\project\.claude\settings.local.json: 1 edits
[0:14] Recovery destination for C:\demo\agent-secret-scan\project\.claude\settings.local.json: C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh\0.bak
[0:14] Recovery for C:\demo\agent-secret-scan\project\.claude\settings.local.json: C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh\0.bak
[0:14] Fixed: 1
[0:14]   C:\demo\agent-secret-scan\project\.claude\settings.local.json
[0:14] Skipped: 0
[0:14] Unresolved: 0
[0:14] Needs manual edit: 1
[0:14]   C:\demo\agent-secret-scan\project\.mcp.json
[0:14] Recovery run: C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh
[0:14] Choices: Keep for now, Restore original, Delete this backup (recover --run <directory>).
[0:15] $ node dist/cli.js recover --run C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh
[0:18] 0: C:\demo\agent-secret-scan\project\.claude\settings.local.json
[0:18]   backup: C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh\0.bak
[0:18] Choices: Keep for now, Restore original, Delete this backup.
[0:19] $ node dist/cli.js recover --run C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh --backup-id 0 --action keep
[0:23] Kept for now: C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh\0.bak
[0:25] $ node dist/cli.js recover --run C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh --backup-id 0 --action restore
[0:29] Preview only: restore C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh\0.bak -> C:\demo\agent-secret-scan\project\.claude\settings.local.json. Confirm with --yes; Cancel changes nothing.
[0:30] $ node dist/cli.js scan --cwd project --home home --no-home --no-color
[0:32] Scanning 2 transcript files (0.0 MB)...
[0:32] Skipped 1 backup file (separate from findings; original secrets may remain):
[0:32]   C:\demo\agent-secret-scan\home\.agent-secret-scan\recovery\run-5i3Fgh\0.bak
[0:32] Zero findings does not mean these recovery copies are safe to share.
[0:32] Found 1 secret in 1 place
[0:32] Scanned 2 files (Claude Code, MCP configs), 0 transcript lines.
[0:32] 0 low-confidence matches held back; add --all to see them.
[0:32] .mcp.json  MCP servers (project .mcp.json)
[0:32]   HIGH  GitHub token  mcpServers.invented.env.TOKEN
[0:32]         «ghp_…(40 chars)»
[0:32] What to do
[0:32]   1. Rotate every secret above: revoke it and make a new one. Deleting it does not un-leak it.
[0:32]   2. MCP configs: reference an env var instead of the token, e.g. "GITHUB_TOKEN": "${GITHUB_TOKEN}".
[0:32]   3. Next time, use env vars, and don't pick "Yes, and don't ask again" for a command with a
[0:32]      password in it: Claude Code saves that exact command in .claude/settings.local.json.
