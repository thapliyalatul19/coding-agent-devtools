# Security policy and limits

This unreleased candidate has no deployed support service. After publication, report suspected vulnerabilities privately at https://github.com/thapliyalatul19/coding-agent-devtools/security/advisories/new.

The public CLI sends unauthenticated requests to the chosen URL and metadata/redirect endpoints. It does not execute server tools beyond the protocol probe, sign in, register clients, read cached credentials, or change local client configuration. It is a local diagnostic, not an isolated URL-fetch service: inspect only endpoints you intend to contact. Avoid secrets in URLs; masking is heuristic.

Response bodies are limited to1MB and redirects to five hops. Reports describe observed transport and advertised metadata. They do not prove endpoint behavior, token correctness, account access or cryptographic/security guarantees. Remote responses are untrusted data.

Deferred login/client/token helpers remain covered by synthetic source tests, but their public routes are disabled and login/client modules are not packaged. No owner credentials or account data were used in validation.
