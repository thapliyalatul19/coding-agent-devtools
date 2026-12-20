# Security policy

## Scope

The CLI reads selected transcripts, handoff files and local session metadata. Ordinary reports can contain private source text and paths. Do not publish real transcripts or reports. Restore previews apply pattern-based redaction, which cannot detect every secret.

Writes are opt-in through restore --out or hook --state-dir. Optional hook state contains captured summary text and source references. Store it in a private directory. Automatic hooks are not registered by default; the real host lifecycle remains unverified. The tool never runs commands found in a transcript, changes host settings or sends telemetry.

Report rendering and lexical matching are not an authorization boundary or a semantic truth oracle. An unmarked synthetic message with user-role provenance can be mistaken for a user instruction. Review preview text before using it.

## Reporting

This package is unreleased. After the repository is published, report vulnerabilities privately at https://github.com/thapliyalatul19/coding-agent-devtools/security/advisories/new. Do not include secrets, personal prompts or live configuration contents. Use minimal synthetic examples.
