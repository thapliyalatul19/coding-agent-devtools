# Security policy

Report vulnerabilities privately at https://github.com/thapliyalatul19/coding-agent-devtools/security/advisories/new when the repository is published.

The hook reads the selected project and writes snapshots to the shared Codex Undo store. It honors canonical ignore rules and size limits, does not follow symlinks, and emits no prompt context. Hook errors go to the store log; exit0 does not establish capture success.

The extension reads the selected project and store. Keep writes review state; Undo changes project files. Undo All and deleting a newly created file require confirmation. The public extension does not send text to terminals. Hook installation previews configuration until --write is supplied, then backs up the existing file before updating owned commands.

Snapshot copies can contain secrets in files that are not ignored. Protect the store as a local backup. Use .gitignore or the canonical .codex-undo-ignore file to exclude sensitive project files. The default root is CODEX_UNDO_HOME or ~/.codex-undo; explicit store overrides are supported. The tool runtime makes no network requests; package installation/build dependencies are separate.
