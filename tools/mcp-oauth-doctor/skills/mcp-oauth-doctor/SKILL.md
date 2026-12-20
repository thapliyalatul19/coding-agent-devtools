---
name: mcp-oauth-doctor
description: Diagnose a supplied MCP server URL's public OAuth discovery, metadata and transport when connections fail. Uses the bundled CLI and reports the first observed failure without signing in or reading cached credentials.
---

# MCP OAuth Doctor

Use the supplied server URL. Do not search unrelated client configurations for it. If missing, ask for that input.

Run `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" check <server-url> --no-color`. Add --browser-client only for a requested browser/CORS diagnosis, and select --protocol only for the version being investigated.

Explain first FAIL and its step/fix, other warnings and skipped checks. Metadata PASS means an advertised capability met that check; it does not prove sign-in, consent, token exchange/refresh, account access or server security. Preserve that distinction.

Do not invoke deferred login, clients, --register, --token or credential routes. Do not edit client config or permissions. Missing dist/cli.js is an installation/build issue: no npx or other registry fallback. No automatic hook is supplied.
