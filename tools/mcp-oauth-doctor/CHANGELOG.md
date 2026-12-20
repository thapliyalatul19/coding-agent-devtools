# Changelog

## RC2 final engineering

Credential-bearing URLs refuse before a request. Share output identifies failing steps and paths without query/fragment values, response bodies or local paths. Discovery makes network requests but performs no sign-in, credential verification or account repair.

Runtime versions are unchanged; no publication is implied.

## 0.1.0

- Check unauthenticated MCP authorization discovery, metadata, scopes and transport behavior.
- Report observed steps as PASS, WARN, FAIL, INFO or SKIP with protocol references.
- Supports JSON output, timeout controls and an optional browser-client CORS check.
- Does not sign in, create clients, inspect cached credentials or prove end-to-end access.
