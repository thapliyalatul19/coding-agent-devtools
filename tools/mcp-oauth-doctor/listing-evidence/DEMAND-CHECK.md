# Demand check: MCP OAuth Doctor

Date: 2026-12-18 (Mountain; public probe records are 2026-12-19 UTC)

## Decision

**PARTIAL.** Independent first-party issue reports show a real and recurring problem: an MCP OAuth connection can fail in discovery, registration, redirect handling, token refresh, scope negotiation, or protocol-era negotiation while the client exposes only a generic authentication error. The exact demand for this particular standalone CLI remains unproven because the official MCP Inspector, MCPJam OAuth Debugger, and Postman already cover substantial portions of the same workflow.

The defensible product claim is narrower: a read-only, no-login probe can inspect the unauthenticated discovery and metadata path, label the first observed failure against the selected MCP revision, and emit CI-readable results without creating an OAuth client or storing a token. That is useful evidence, but it does not prove a complete sign-in or a server-side fix.

## Scope and method

Read-only inputs checked:

- The tool's source (the report and protocol-probe modules).
- The tool's README and the author's internal release checklist.
- Official MCP specification pages and first-party issue trackers linked below.
- Retained public probe results (a summary file plus one JSON file per endpoint).

No login, dynamic client registration, token exchange, browser callback, credential read, or server mutation was performed. The five public endpoint checks sent only unauthenticated discovery/probe requests and metadata reads; their retained JSON is the evidence for the results table below.

## What the candidate does

The current release intentionally exposes only `check <server-url>`: a diagnostic walk over the unauthenticated MCP request, RFC 9728 protected-resource metadata, authorization-server metadata, registration availability, scopes, optional browser CORS, and transport behavior. The current README states that login, client inspection, registration, token input, and credential files are excluded. `src/main.ts` rejects positional `login`/`clients` and the deferred credential/registration flags before any network work, then calls `runCheck` with `register: false`. The package allowlist includes the check/report modules and excludes the former login/client modules. Authenticated flows are intentionally out of scope for this release; they are not unfinished routes that this report should imply are covered.

`report.ts` exports the three protocol labels `2025-06-18`, `2025-11-25`, and `2026-07-28`, then renders PASS/WARN/FAIL/INFO/SKIP checks and a first-failure summary. `mcp.ts` uses the legacy `initialize` request for the first two revisions. For `2026-07-28`, it sends a per-request `tools/list` body with `_meta` protocol/client fields and the `mcp-protocol-version` and `mcp-method: tools/list` HTTP headers. This is a transport probe, not proof that an authenticated tool call or a browser sign-in succeeds.

## Official version availability and `tools/list` rules

The three dated specification pages are live official MCP pages, not inferred names in the candidate:

| Revision | Official availability and auth meaning | `tools/list` / transport rule relevant to this tool |
|---|---|---|
| `2025-06-18` | The [dated specification](https://modelcontextprotocol.io/specification/2025-06-18) and [authorization section](https://modelcontextprotocol.io/specification/2025-06-18/basic/authorization) are available. Authorization is optional; an HTTP implementation that supports it uses Protected Resource Metadata and Authorization Server Metadata. | The [tools section](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) uses stateful connections. A server declaring `tools` exposes `tools/list`; the request supports pagination and the result contains `tools` and an optional `nextCursor`. There is no 2026 per-request `_meta` or cache-hint requirement on this page. |
| `2025-11-25` | The [dated specification](https://modelcontextprotocol.io/specification/2025-11-25) and [authorization section](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization) are available. Client ID Metadata Documents are recommended, Dynamic Client Registration remains permitted, and clients must support the documented discovery mechanisms. | The [tools section](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) still uses the handshake/session era and paginated `tools/list`; tool definitions add fields such as icons and optional execution/task support. It is not the stateless per-request model. |
| `2026-07-28` | The [dated specification](https://modelcontextprotocol.io/specification/2026-07-28), [authorization section](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), and [release announcement](https://blog.modelcontextprotocol.io/posts/2026-07-28/) are available. Requests are stateless and self-contained; capabilities are carried per request. Dynamic Client Registration is deprecated but retained for compatibility, while Client ID Metadata Documents are preferred. | The [tools section](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) says every request carries the required MCP `_meta` context, and a tools-capable server MUST answer `tools/list` with the set currently available to the requesting client. The set may vary with the authorization presented on that request, but MUST NOT vary per connection or as a side effect of another request. Pagination remains supported; results may include `ttlMs` and `cacheScope`; deterministic ordering is recommended. Streamable HTTP uses the `Mcp-Method`/protocol headers, so a `tools/list` probe must be self-describing rather than relying on an `initialize` session. |

The implementation's three labels are therefore appropriate as compatibility targets, but a successful legacy `initialize` result must not be presented as proof of modern `2026-07-28` per-request behavior. Conversely, a modern `tools/list` response that is unauthenticated does not prove that an authenticated caller receives the same tool set: the official 2026 rule explicitly allows the set to vary with credentials.

## Public official endpoint checks

The five endpoint results below are the pre-repair baseline artifacts: a summary file and one JSON file per endpoint. I inspected that retained data; I made no fresh candidate or network call for this report. The baseline used `check` only and did not perform `login`, `--register`, `--token`, or `tools/call`.

| Official service | Endpoint | Result in the baseline summary | What the result establishes |
|---|---|---:|---|
| [Linear MCP documentation](https://linear.app/docs/mcp) | `https://mcp.linear.app/mcp` | Exit 0; 15 PASS, 0 WARN, 3 INFO, 2 SKIP | 401 authentication challenge, matching PRM, issuer/authorization metadata, PKCE S256, authorization-code plus refresh grant, CIMD and DCR metadata were readable without a token. |
| Sentry MCP service | `https://mcp.sentry.dev/mcp` | Exit 0; 15 PASS, 0 WARN, 2 INFO, 2 SKIP | 401 challenge, PRM, issuer/authorization metadata, PKCE, refresh grant, CIMD and DCR metadata were readable without a token. |
| [Cloudflare MCP server directory](https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/) | `https://docs.mcp.cloudflare.com/mcp` | Exit 0; 0 PASS, 0 WARN, 2 INFO, 5 SKIP | This public documentation server answered `initialize` with HTTP 200 and did not require OAuth; both PRM well-known paths returned 404. A non-OAuth server is a valid control and should not be reported as an OAuth failure. |
| [Notion MCP setup](https://developers.notion.com/guides/mcp/get-started-with-mcp) | `https://mcp.notion.com/mcp` | Exit 0; 15 PASS, 0 WARN, 3 INFO, 2 SKIP | 401 challenge, matching PRM, issuer/authorization metadata, PKCE, refresh grant, CIMD and DCR metadata were readable without a token. |
| [GitHub MCP setup](https://docs.github.com/en/copilot/how-tos/copilot-in-your-ide/customize-copilot/extend-copilot-with-tools-and-context/set-up-the-github-mcp-server) | `https://api.githubcopilot.com/mcp/` | Exit 0; 12 PASS, 2 WARN, 4 INFO, 2 SKIP | 401 challenge, PRM, issuer/authorization metadata and PKCE were readable. The server advertised neither DCR nor CIMD and its advertised scopes did not match the authorization-server metadata; those are useful warnings, not a completed sign-in failure. |

These are endpoint-shape observations at the recorded time. They do not establish uptime, authenticated access, permission correctness, tool availability after sign-in, or production safety. The Cloudflare check also confirms why a diagnostic must distinguish “OAuth is not required” from “OAuth discovery failed.”

## Ten independent primary pain reports

These are first-party issue reports or security/design reports, not marketing pages. Some have since been fixed or closed; they remain evidence that the failure modes are real enough to be reported and that generic authentication errors are costly to diagnose.

| # | Primary report | Observed pain | Fit to this candidate |
|---:|---|---|---|
| 1 | [Claude Code #65036](https://github.com/anthropics/claude-code/issues/65036) | A remote MCP connection repeatedly showed daily “Connection expired” despite a valid refresh token; the report isolated the behavior to the client path. | Supports a diagnostic that distinguishes discovery, refresh, and server rejection instead of repeating “sign in.” |
| 2 | [Claude Code #89862](https://github.com/anthropics/claude-code/issues/89862) | A refresh request omitted `scope`, producing a token with the wrong scope and a downstream 401. | Directly maps to the candidate's scope and metadata checks; the candidate cannot inspect a private refresh request unless the user supplies a trace. |
| 3 | [Claude Code #92518](https://github.com/anthropics/claude-code/issues/92518) | A valid token receiving `403 insufficient_scope` was reported to the user as “token expired.” | Shows why status, `WWW-Authenticate`, and scope errors must be named separately. |
| 4 | [Claude Code #59460](https://github.com/anthropics/claude-code/issues/59460) | Repeated Dynamic Client Registration orphaned a prior client and refresh token, leaving the server in “needs authentication.” | Supports checking whether a registration route exists and warning that the check does not test registration state. |
| 5 | [Claude Code #54727](https://github.com/anthropics/claude-code/issues/54727) | Intermittently corrupted authorization requests and cross-client code/token state led to repeated re-authentication with little user-facing explanation. | Supports step-labeled transport and authorization-request diagnostics. |
| 6 | [MCP Inspector #1379](https://github.com/modelcontextprotocol/inspector/issues/1379) | The web client had an OAuth pipeline in its core but never invoked it, so a protected server returned 401 and the UI only showed connection failure. | Shows the value of identifying whether failure is before the browser flow, at callback handling, or at the server request. |
| 7 | [MCP Inspector #1805](https://github.com/modelcontextprotocol/inspector/issues/1805) | Modern/auto protocol-era negotiation hid an OAuth challenge, so the browser flow never started while legacy mode worked. | Supports testing protocol-era and per-request behavior separately from legacy initialization. |
| 8 | [MCP Go SDK #1423](https://github.com/modelcontextprotocol/go-sdk/issues/1423) | A 401 during modern `server/discover` fell back to `initialize` and started the authorization flow twice. | Shows that the first failing request and retry path matter; a single generic auth error is insufficient. |
| 9 | [MCP specification #544](https://github.com/modelcontextprotocol/modelcontextprotocol/issues/544) | A security report argued that weak resource binding could enable phishing or tokens being obtained for the wrong MCP resource. | Supports checks and explanations around resource identity and issuer validation, while leaving threat protection outside this tool's claim. |
| 10 | [MCP specification #205](https://github.com/modelcontextprotocol/modelcontextprotocol/issues/205) | Server authors reported that requiring every MCP server to implement authorization-server endpoints made adoption unnecessarily complex and proposed use of an external authorization server. | Shows ecosystem-level integration friction; a doctor can explain discovery and registration requirements but cannot remove provider architecture work. |

The reports establish pain around refresh, scopes, DCR/CIMD, redirects, protocol-era negotiation, resource binding and confusing client messages. They do not establish that users will install this exact CLI, keep it in CI, or prefer it over the existing inspectors.

## Three nearest alternatives

| Alternative | What it provides | Boundary relative to MCP OAuth Doctor |
|---|---|---|
| [MCP Inspector](https://github.com/modelcontextprotocol/inspector) | Official interactive/web, CLI and TUI clients; it can connect, authenticate, list tools and, in current CLI docs, emit `--oauth-debug` request/response lines. | Broader and more established for live testing, but it can start browser OAuth and persist secrets. MCP OAuth Doctor's narrow advantage is a default no-login, no-registration, read-only discovery report. |
| [MCPJam OAuth Debugger](https://www.mcpjam.com/blog/oauth-debugger) | A direct visual competitor that walks discovery, registration, authorization, token exchange and authenticated request, supports registration modes and multiple spec versions, and shows raw requests. | It is closer to a full conformance debugger and may be the better choice for interactive implementation work. The candidate must not claim to be the only or deepest OAuth debugger; its value is the small, non-interactive CLI check. |
| [Postman MCP Client](https://www.postman.com/product/mcp-client/) | Interactive and scripted MCP requests with OAuth discovery, DCR, PKCE, authenticated calls and collection-run tests. | Stronger for teams already using Postman and for scripted request assertions; it is a general API workspace rather than a small first-failure report with no sign-in. |

`mcp-remote` is another practical connection alternative: its [official repository](https://github.com/punkpeye/mcp-remote) is a remote proxy with OAuth support. It helps a stdio-only client connect, but it is not a protocol conformance or first-failure diagnostic, so it is not counted as one of the three closest diagnostic alternatives above.

## Truthful differentiation and limits

The candidate can make a defensible claim only for the following behavior:

- It can identify the first observable failure in an unauthenticated HTTP discovery path and attach the relevant MCP/RFC label.
- It can show whether an endpoint appears to require OAuth, whether PRM/authorization-server metadata is reachable, whether issuer/resource/PKCE/registration/scope metadata is internally compatible, and whether transport failures occur.
- It can run without a token, browser, registration, or write operation and produce JSON/strict exit codes for CI.
- With the 2026 option, it can issue the candidate's per-request `tools/list` probe. The current public endpoint evidence above does not prove that all five services support that modern request shape.

It cannot prove that a user can complete consent, that a token is valid, that a refresh token rotates safely, that a protected tool is authorized, that a server's scopes match its private identity provider, or that a client stores credentials correctly. It also does not verify JWT signatures, inspect authorization-server logs, or fix the server. A PASS means the observed unauthenticated checks passed at that time; it is not an OAuth security guarantee.

## Demand conclusion and open gate

The demand signal is credible: first-party reports repeatedly describe OAuth failures that look identical at the client surface but originate in different protocol steps. The direct alternatives are strong and overlap the candidate's intended job, especially MCP Inspector and MCPJam. Treat this as a **PARTIAL** demand check, not a release or market-acceptance claim. The README should avoid “complete flow” or “works for every MCP server” wording for the default `check`; it should say exactly which requests were made and which routes require explicit credentials or consent.

## Local evidence status

- A focused test run: 56 tests pass; the modern-probe test specifically asserts a per-request `tools/list` with `Mcp-Method`.
- The baseline summary: pre-repair retained results for five public endpoint checks, all with native exit 0; this is baseline evidence, not fresh post-repair candidate proof.
- The public endpoint JSON files retain only diagnostic metadata and URLs; no access token or credential was included.
- Cross-platform execution, live browser sign-in, authenticated tool calls, and independent release review remain separate gates.
