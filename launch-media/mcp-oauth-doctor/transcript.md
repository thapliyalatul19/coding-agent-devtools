[0:00] $ node scene.mjs report
[0:01] Invented loopback fixture: discovery only; no sign-in performed.
[0:02] MCP OAuth Doctor 0.1.0: check http://127.0.0.1:60844/mcp
[0:02] Public discovery only; probe protocol 2025-11-25; references 2025-06-18, 2025-11-25, 2026-07-28
[0:02] 1. Unauthenticated MCP request
[0:02]   INFO  The MCP server is on http://localhost: http endpoints on localhost are accepted as a local test setup  [OAuth 2.1 §1.5]
[0:02]   PASS  401 with WWW-Authenticate: Bearer resource_metadata="http://127.0.0.1:60844/.well-known/oauth-protected-resource/mcp"  [MCP 2025-06-18+, RFC 9728 §5.1]
[0:02]   INFO  The challenge asks for scope "mcp:read"  [MCP 2025-11-25+ scope selection]
[0:02] 2. Protected resource metadata (RFC 9728)
[0:02]   FAIL  resource "https://public.example/wrong-path?…#…" is not this server (http://127.0.0.1:60844/mcp)  [RFC 9728 §3.3, MCP 2025-06-18+]
[0:02]         Clients MUST NOT use metadata whose resource differs from the URL they connected to.
[0:02]         fix: Set "resource" to exactly "http://127.0.0.1:60844/mcp" (one metadata document per MCP endpoint).
[0:02]   PASS  authorization_servers lists http://127.0.0.1:60844/tenant1  [MCP 2025-06-18+]
[0:02] 3. Authorization server metadata
[0:02]   PASS  Found OAuth metadata at http://127.0.0.1:60844/.well-known/oauth-authorization-server/tenant1  [RFC 8414 §3]
[0:02]   FAIL  issuer mismatch: metadata says "http://127.0.0.1:60844/tenant1/", resource metadata says "http://127.0.0.1:60844/tenant1"  [RFC 8414 §3.3, MCP 2025-11-25+ / MCP 2026-07-28 discovery]
[0:02]         Clients MUST NOT use authorization server metadata whose issuer differs from the URL they built it from (mix-up protection).
[0:02]         fix: Make both strings identical, including the trailing slash.
[0:02]   PASS  authorization_endpoint: http://127.0.0.1:60844/authorize
[0:02]   PASS  token_endpoint: http://127.0.0.1:60844/token
[0:02]   PASS  response type "code" supported
[0:02]   PASS  Metadata advertises PKCE S256 support (not exercised)  [MCP 2025-06-18+ PKCE]
[0:02]   PASS  grant types include authorization_code and refresh_token
[0:02]   PASS  Dynamic client registration at http://127.0.0.1:60844/register  [RFC 7591; MCP 2025-06-18 SHOULD, MCP 2025-11-25 MAY, deprecated in MCP 2026-07-28]
[0:02]   INFO  No client_id_metadata_document_supported: newer clients prefer Client ID Metadata Documents  [MCP 2025-11-25+]
[0:02]   PASS  Metadata advertises iss in authorization responses (not exercised)  [RFC 9207, MCP 2026-07-28]
[0:02] 4. Client registration
[0:02]   SKIP  Registration not tested; creating clients is deferred from the public diagnostic CLI
[0:02] 5. Scopes
[0:02]   INFO  Clients will request: mcp:read  [MCP 2025-11-25+ scope selection]
[0:02]         From the scope in the 401 challenge (rule 1 of the scope selection strategy).
[0:02]   PASS  Requested scopes are all offered by the authorization server
[0:02]   INFO  The authorization server offers offline_access; clients may add it to get a refresh token  [MCP 2026-07-28 refresh tokens]
[0:02]   INFO  In Claude Code, oauth.scopes in the server config replaces these scopes
[0:02]         If the server later answers insufficient_scope, add that scope to oauth.scopes and authenticate again (code.claude.com/docs/en/mcp).
[0:02] 6. CORS for browser-based clients
[0:02]   SKIP  Not checked. Add --browser-client if web apps (like the MCP Inspector in a browser) must sign in
[0:02] 7. Transport: TLS, redirects, timeouts, content types
[0:02]   PASS  3 requests, no observed TLS errors or timeouts
[0:02] Result: 12 pass, 0 warn, 2 fail, 6 info, 2 skipped. First failure: step 2, resource "https://public.example/wrong-path?…#…" is not this server (http://127.0.0.1:60844/mcp)
[0:02] Observed CLI exit: 1
[0:03] $ node scene.mjs share
[0:04] Invented loopback fixture: discovery only; no sign-in performed.
[0:04] MCP OAuth discovery report (sanitized)
[0:04] Version: 0.1.0
[0:04] Step 2: Protected resource metadata (RFC 9728) — FAIL
[0:04] Paths to compare: /wrong-path versus /mcp
[0:04] Step 3: Authorization server metadata — FAIL
[0:04] Paths to compare: /tenant1/ versus /tenant1
[0:04] Query strings, fragments, userinfo, response bodies and local paths omitted.
[0:04] Clean example: https://mcp.example.com/mcp
[0:04] Get the public server address from the server owner’s connection documentation; do not use a login callback or token URL.
[0:04] Observed CLI exit: 1
[0:05] $ node scene.mjs refusal
[0:07] Invented loopback fixture: discovery only; no sign-in performed.
[0:07] mcp-oauth-doctor: URL query or fragment appears to contain a credential; no request sent. Get the public server address from its connection documentation. Example: https://mcp.example.com/mcp
[0:07] Run with --help for usage.
[0:07] Observed CLI exit: 3
[0:07] Counting fixture: 0 requests made.
[0:08] $ node scripts/demo.mjs --no-color
[0:09] $ npx mcp-oauth-doctor check http://127.0.0.1:8787/mcp
[0:10] MCP OAuth Doctor 0.1.0: check http://127.0.0.1:8787/mcp
[0:10] Public discovery only; probe protocol 2025-11-25; references 2025-06-18, 2025-11-25, 2026-07-28
[0:10] 1. Unauthenticated MCP request
[0:10]   INFO  The MCP server is on http://localhost: http endpoints on localhost are accepted as a local test setup  [OAuth 2.1 §1.5]
[0:10]   PASS  401 with WWW-Authenticate: Bearer resource_metadata="http://127.0.0.1:8787/.well-known/oauth-protected-resource/mcp"  [MCP 2025-06-18+, RFC 9728 §5.1]
[0:10]   INFO  The challenge asks for scope "tickets:read"  [MCP 2025-11-25+ scope selection]
[0:10] 2. Protected resource metadata (RFC 9728)
[0:10]   PASS  resource matches the server URL: http://127.0.0.1:8787/mcp  [RFC 9728 §3.3, MCP 2025-06-18+]
[0:10]   PASS  authorization_servers lists http://127.0.0.1:8787/tenant1  [MCP 2025-06-18+]
[0:10] 3. Authorization server metadata
[0:10]   PASS  Found OAuth metadata at http://127.0.0.1:8787/.well-known/oauth-authorization-server/tenant1  [RFC 8414 §3]
[0:10]   FAIL  issuer mismatch: metadata says "http://127.0.0.1:8787/tenant1/", resource metadata says "http://127.0.0.1:8787/tenant1"  [RFC 8414 §3.3, MCP 2025-11-25+ / MCP 2026-07-28 discovery]
[0:10]         Clients MUST NOT use authorization server metadata whose issuer differs from the URL they built it from (mix-up protection).
[0:10]         fix: Make both strings identical, including the trailing slash.
[0:10]   PASS  authorization_endpoint: http://127.0.0.1:8787/authorize
[0:10]   PASS  token_endpoint: http://127.0.0.1:8787/token
[0:10]   PASS  response type "code" supported
[0:10]   PASS  Metadata advertises PKCE S256 support (not exercised)  [MCP 2025-06-18+ PKCE]
[0:10]   WARN  refresh_token grant not advertised  [MCP 2026-07-28 refresh tokens, OAuth 2.1 §4.3]
[0:10]         Without refresh tokens, users must sign in again in the browser each time the access token expires.
[0:10]         fix: Issue refresh tokens to public clients (rotated) and add "refresh_token" to grant_types_supported.
[0:10]   PASS  Dynamic client registration at http://127.0.0.1:8787/register  [RFC 7591; MCP 2025-06-18 SHOULD, MCP 2025-11-25 MAY, deprecated in MCP 2026-07-28]
[0:10]   INFO  No client_id_metadata_document_supported: newer clients prefer Client ID Metadata Documents  [MCP 2025-11-25+]
[0:10]   PASS  Metadata advertises iss in authorization responses (not exercised)  [RFC 9207, MCP 2026-07-28]
[0:10] 4. Client registration
[0:10]   SKIP  Registration not tested; creating clients is deferred from the public diagnostic CLI
[0:10] 5. Scopes
[0:10]   INFO  Clients will request: tickets:read  [MCP 2025-11-25+ scope selection]
[0:10]         From the scope in the 401 challenge (rule 1 of the scope selection strategy).
[0:10]   INFO  The challenge scope differs from resource scopes_supported (mcp:read)
[0:10]         Allowed by the spec, but clients that ignore the challenge scope will ask for the other set.
[0:10]   WARN  Requested scope not in the authorization server's scopes_supported: tickets:read
[0:10]         The authorization server lists: read:tickets offline_access
[0:10]         A scope mismatch is a common cause of invalid_scope errors at sign-in.
[0:10]         fix: Make the scopes the MCP server asks for match scopes the authorization server issues.
[0:10]   INFO  The authorization server offers offline_access; clients may add it to get a refresh token  [MCP 2026-07-28 refresh tokens]
[0:10]   INFO  In Claude Code, oauth.scopes in the server config replaces these scopes
[0:10]         If the server later answers insufficient_scope, add that scope to oauth.scopes and authenticate again (code.claude.com/docs/en/mcp).
[0:10] 6. CORS for browser-based clients
[0:10]   SKIP  Not checked. Add --browser-client if web apps (like the MCP Inspector in a browser) must sign in
[0:10] 7. Transport: TLS, redirects, timeouts, content types
[0:10]   PASS  3 requests, no observed TLS errors or timeouts
[0:10] Result: 11 pass, 2 warn, 1 fail, 7 info, 2 skipped. First failure: step 3, issuer mismatch: metadata says "http://127.0.0.1:8787/tenant1/", resource metadata says "http://127.0.0.1:8787/tenant1"
[0:10] $ npx mcp-oauth-doctor check http://127.0.0.1:8787/mcp
[0:10] MCP OAuth Doctor 0.1.0: check http://127.0.0.1:8787/mcp
[0:10] Public discovery only; probe protocol 2025-11-25; references 2025-06-18, 2025-11-25, 2026-07-28
[0:10] 1. Unauthenticated MCP request
[0:10]   INFO  The MCP server is on http://localhost: http endpoints on localhost are accepted as a local test setup  [OAuth 2.1 §1.5]
[0:10]   PASS  401 with WWW-Authenticate: Bearer resource_metadata="http://127.0.0.1:8787/.well-known/oauth-protected-resource/mcp"  [MCP 2025-06-18+, RFC 9728 §5.1]
[0:10]   INFO  The challenge asks for scope "mcp:read"  [MCP 2025-11-25+ scope selection]
[0:10] 2. Protected resource metadata (RFC 9728)
[0:10]   PASS  resource matches the server URL: http://127.0.0.1:8787/mcp  [RFC 9728 §3.3, MCP 2025-06-18+]
[0:10]   PASS  authorization_servers lists http://127.0.0.1:8787  [MCP 2025-06-18+]
[0:10] 3. Authorization server metadata
[0:10]   PASS  Found OAuth metadata at http://127.0.0.1:8787/.well-known/oauth-authorization-server  [RFC 8414 §3]
[0:10]   PASS  issuer matches exactly  [RFC 8414 §3.3]
[0:10]   PASS  authorization_endpoint: http://127.0.0.1:8787/authorize
[0:10]   PASS  token_endpoint: http://127.0.0.1:8787/token
[0:10]   PASS  response type "code" supported
[0:10]   PASS  Metadata advertises PKCE S256 support (not exercised)  [MCP 2025-06-18+ PKCE]
[0:10]   PASS  grant types include authorization_code and refresh_token
[0:10]   PASS  Dynamic client registration at http://127.0.0.1:8787/register  [RFC 7591; MCP 2025-06-18 SHOULD, MCP 2025-11-25 MAY, deprecated in MCP 2026-07-28]
[0:10]   INFO  No client_id_metadata_document_supported: newer clients prefer Client ID Metadata Documents  [MCP 2025-11-25+]
[0:10]   PASS  Metadata advertises iss in authorization responses (not exercised)  [RFC 9207, MCP 2026-07-28]
[0:10] 4. Client registration
[0:10]   SKIP  Registration not tested; creating clients is deferred from the public diagnostic CLI
[0:10] 5. Scopes
[0:10]   INFO  Clients will request: mcp:read  [MCP 2025-11-25+ scope selection]
[0:10]         From the scope in the 401 challenge (rule 1 of the scope selection strategy).
[0:10]   PASS  Requested scopes are all offered by the authorization server
[0:10]   INFO  The authorization server offers offline_access; clients may add it to get a refresh token  [MCP 2026-07-28 refresh tokens]
[0:10]   INFO  In Claude Code, oauth.scopes in the server config replaces these scopes
[0:10]         If the server later answers insufficient_scope, add that scope to oauth.scopes and authenticate again (code.claude.com/docs/en/mcp).
[0:10] 6. CORS for browser-based clients
[0:10]   SKIP  Not checked. Add --browser-client if web apps (like the MCP Inspector in a browser) must sign in
[0:10] 7. Transport: TLS, redirects, timeouts, content types
[0:10]   PASS  3 requests, no observed TLS errors or timeouts
[0:10] Result: 14 pass, 0 warn, 0 fail, 6 info, 2 skipped
