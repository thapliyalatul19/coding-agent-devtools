# Security policy

Report a suspected vulnerability privately at https://github.com/thapliyalatul19/coding-agent-devtools/security/advisories/new once the repository is published. This local candidate has no deployed reporting service.

The CLI reads selected configuration and declared extension folders. Explicit --home bounds implicit environment-root discovery; declared manifest paths can still reference elsewhere. It does not start MCP servers or execute extension content.

Only lock/accept write the selected lockfile and optional local text snapshot cache. Environment/header values are excluded from lock entries. Masking of secret-shaped command strings is heuristic; diffs and snapshots can retain other extension content and should be treated as local sensitive data. Do not commit caches.

The CLI performs no network requests; online age checks are deferred. npx may fetch this tool during initial setup. Installed plugin/action routes use their bundled build without a registry fallback.

Risk indicators are pattern matches that can miss malicious behavior and flag harmless text. No findings does not establish trust. Hashes identify local changes within supported inventory; they are not signatures or an isolation boundary. Concurrent filesystem changes and remote runtime behavior are outside this tool's guarantees.
