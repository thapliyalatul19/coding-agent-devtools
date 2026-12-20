# MCP OAuth Doctor README claims (build 0.1.0, Node v26.15.0, Windows 11)

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 81 tests, 81 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Credential-bearing URLs refuse before a request. Share output identifies failing steps and paths without query/fragment values, response bodies or local paths. Discovery makes network requests but performs no sign-in, credential verification or account repair.

Primary test: [`test/rc2.test.mjs`](../test/rc2.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/mcp-oauth-doctor:mcp-auth-check`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.
Checked against the README before commits 917f6fa, 4ddb49c and a43661c; every claim marked FALSE here was corrected in those commits.

Unauthenticated checks only: public servers plus synthetic loopback servers (the tool's own fake-server script and small raw loopback servers written for the run). No sign-in, no tokens, nothing written outside a scratch folder. `node --test`: "tests 77 / pass 77 / fail 0"; the tool folder stayed clean.

| # | claim | verdict | evidence |
|---|---|---|---|
| 1 | Checks public MCP authorization discovery, metadata and transport and names the failing step | TRUE | `check https://mcp.linear.app/sse` -> "FAIL HTTP 404: this URL does not accept MCP POST requests ... Result: 0 pass, 0 warn, 1 fail, 6 skipped. First failure: step 1, HTTP 404: ...". |
| 2 | Sends unauthenticated diagnostic requests; no sign-in, no client creation, no cached credentials, no config change | TRUE (behavior) | Linear/Sentry/Notion/GitHub/Figma runs: "4. Client registration  SKIP  Registration not tested; creating clients is deferred ..."; no files written. Cached-credential reads: CANNOT-VERIFY beyond help text. |
| 3 | stdio/local command gets exit 3 with "Not an http(s) URL" | TRUE | `check "npx some-server"` -> "mcp-oauth-doctor: Not an http(s) URL: npx some-server" rc=3. |
| 4 | Needs Node 22+, zero runtime dependencies | TRUE (declared) | package.json engines/dev-only deps checked; ran on Node 26. |
| 5 | Checks 401 + WWW-Authenticate challenge, protected-resource metadata, auth-server discovery | TRUE | Linear: "PASS 401 with WWW-Authenticate" challenge that names the resource metadata URL; "2. Protected resource metadata (RFC 9728)"; "3. Authorization server metadata". |
| 6 | Reports issuer, endpoints, code/PKCE, registration options, scopes | TRUE | Linear lines: "issuer matches exactly", "authorization_endpoint", "Metadata advertises PKCE S256 support (not exercised)", "Dynamic client registration at .../register", "5. Scopes ... Requested scopes are all offered". |
| 7 | Issuer strings must match exactly except empty path vs single "/" (passes with a note); other differences incl. trailing slash on non-root path fail | TRUE | Fake server: slash on root in metadata or in resource metadata -> "PASS issuer matches (differs only by the root slash) [RFC 8414 §3.3, RFC 3986 §6.2.3]" rc=0; `issuerPath=/tenant1` with trailing slash -> "FAIL issuer mismatch: metadata says ".../tenant1/", resource metadata says ".../tenant1"" rc=1. (Example `accounts.google.com` not run against Google.) |
| 8 | Request errors, redirects, response formats; optional CORS with `--browser-client` | TRUE | `--browser-client` on mcp.sentry.dev -> "6. CORS for browser-based clients FAIL Preflight to the MCP endpoint is not allowed for origin https://client.example ... PASS Resource metadata allows cross-origin reads". Without the flag: "SKIP Not checked. Add --browser-client ...". |
| 9 | A metadata PASS does not prove endpoints work; registration and token exchange not exercised | TRUE | Output wording "(not exercised)" and step 4 SKIP. |
| 10 | Human report names the selected probe protocol before steps; JSON records `extra.probeProtocol` | TRUE | Header "Public discovery only; probe protocol 2025-11-25; references ..."; `--json` -> `extra: {"probeProtocol":"2025-11-25", ...}`. |
| 11 | Terminal gets progress before network work; piped/JSON stays parseable | PARTIAL | JSON piped through `JSON.parse` OK (keys tool, version, command, target, specVersions, steps, summary, exitCode, extra). TTY progress not observable here: CANNOT-VERIFY. |
| 12 | `--protocol` selects one supported version shown by `--help`; `--timeout` positive, default 15 s | TRUE | `--protocol 2025-06-18` -> header "probe protocol 2025-06-18"; `--protocol 1999` -> "--protocol must be one of 2025-06-18, 2025-11-25, 2026-07-28" rc=3; `--timeout 0` / `-1` -> "--timeout must be a positive number of seconds within timer limits" rc=3; timeout text "No answer within 15s" at default (fake run). |
| 13 | Example commands `mcp-oauth-doctor check <url> --json`, `--browser-client`, `check http://127.0.0.1:8787/mcp --timeout 5` | TRUE | Equivalent `node dist/cli.js` forms ran. Bare `mcp-oauth-doctor` binary / npx CANNOT-VERIFY (not installed). `check` is default: `node dist/cli.js <url>` also ran. |
| 14 | Exit 0 no failure; 1 failure; `--strict` 2 for warnings without failures; 3 invalid usage or internal error | TRUE | Linear rc=0; `/sse` rc=1; GitHub with `--strict` rc=2 (2 WARN, 0 FAIL); stdio/`--timeout 0`/`login` rc=3. |
| 15 | PASS/WARN/FAIL/INFO/SKIP meanings; 404 on retired endpoint is wrong-path diagnosis | TRUE | Same labels in output; Linear /sse FAIL fix "Check the path (often /mcp)". |
| 16 | 2026-12-18 baseline: Linear, Sentry, Notion no failures | TRUE (re-run today) | Linear "15 pass, 0 warn, 0 fail"; Sentry "15 pass, 0 warn, 0 fail, 2 info"; Notion "15 pass, 0 warn, 0 fail, 3 info". |
| 17 | Cloudflare Docs answered the unauthenticated initialize probe | TRUE (re-run today) | `https://docs.mcp.cloudflare.com/mcp` -> "INFO The server answered initialize without a token (HTTP 200, docs-ai-search 0.5.0, protocol 2025-11-25): it does not require OAuth for this request" rc=0. |
| 18 | GitHub produced two warnings concerning registration options and scope declarations | TRUE (re-run today) | `https://api.githubcopilot.com/mcp/` -> "WARN No dynamic registration and no Client ID Metadata Documents" and "WARN Requested scopes not in the authorization server's scopes_supported: repo read:org ..." ; "12 pass, 2 warn, 0 fail". |
| 19 | Linear's retired /sse URL returned 404 at step 1 | TRUE (re-run today) | "FAIL HTTP 404: this URL does not accept MCP POST requests / HTTP 404, text/plain" at step 1. |
| 20 | Exact commands, reports, source links retained in a hardening report and an evidence directory | FALSE (file absent) | The README sentence said exact commands, native exits, reports, source links and candidate-specific validation were retained in a hardening report and a named evidence directory. That report was not in the tool folder or the pack (the import note listed it as excluded), and no evidence directory was named. A similar sentence in the last section pointed at the same missing report. |
| 21 | Login, dynamic client creation, cached-client inspection, access-token input, credential files are deferred; former commands/flags return usage errors before network | TRUE | `login` -> "login is deferred; use check <server-url>" rc=3; `--token abc` -> "--token is deferred; this release checks public discovery without credentials" rc=3; `--client-id x` rc=3; `clients` -> "clients is deferred; use check <server-url>" rc=3. |
| 22 | Check never opens a browser or writes client configuration | TRUE (behavior) | No browser/files in any run. |
| 23 | Response bodies bounded to 1 MB with explicit oversized-response error | TRUE | 3 MiB body from loopback -> "FAIL Could not reach the server: RESPONSE_TOO_LARGE / Response exceeds the 1000000-byte diagnostic limit" (limit is 1,000,000 bytes, i.e. decimal MB). |
| 24 | Streaming replies stop at the matching JSON-RPC id; other ids/notifications do not satisfy; a stream without the response reaches the timeout | TRUE | SSE server sending a notification and a different id then idling, `--timeout 4` -> "FAIL Could not reach the server: TIMEOUT ... No answer within 4s" after 4102 ms. Positive case (matching id) via Cloudflare HTTP 200 only; not tested on SSE. |
| 25 | Redirects limited to five hops with a named limit error | TRUE | Infinite 307 loop -> server saw 6 requests; "FAIL Could not reach the server: TOO_MANY_REDIRECTS / More than 5 redirects". |
| 26 | Requests go to supplied URL and metadata URLs; loopback HTTP supported; URL masking heuristic | PARTIAL | Loopback runs fine ("INFO The MCP server is on http://localhost: http endpoints on localhost are accepted"); metadata requests followed advertised URLs. Masking not exercised. |
| 27 | Plugin: add the per-tool marketplace, install `mcp-oauth-doctor@mcp-oauth-doctor`; skill and `/mcp-auth-check` call `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js"`; no automatic hook | TRUE as written for the tool folder; differs through the pack marketplace | `.claude-plugin/marketplace.json` name and plugin both `mcp-oauth-doctor`; `commands/mcp-auth-check.md` has `allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" check *)`; no `hooks/` folder. `claude plugin validate .` -> "Validation passed with warnings" (since fixed: validation now passes with no warnings). Repo not published: CANNOT-VERIFY. Through the pack marketplace the id ends in the pack's marketplace name instead. |
| 28 | Suite has 77 tests (`npm test`) and passed on Windows with Node 26.15.0 | TRUE | `node --test`: "tests 77 / pass 77 / fail 0" on Node v26.15.0 / Windows 11 (run without the build step). |
| 29 | CI configured for Node 22/24 on Windows/macOS/Linux | CANNOT-VERIFY | `.github/workflows/ci.yml` exists; contents not audited. |
| 30 | "Unreleased local candidate; npm/repository commands describe the intended distribution" | CANNOT-VERIFY | npm registry not checked. |
| 31 | `--help` supplied spec references 2025-06-18, 2025-11-25, 2026-07-28 (README implicit) | TRUE | `--help`: "Supported spec references: 2025-06-18, 2025-11-25, 2026-07-28." |
| 32 | README mentions `--origin`? | n/a | Not mentioned in README; exists in `--help` ("--origin <url> Origin for CORS checks (default https://client.example)"). |

## FALSE claims (all corrected)
1. Sentences saying exact commands, exits, reports and validation were retained in the hardening report and a named evidence directory, and that final results were in that report. Truth: the hardening report is not shipped (nor any evidence directory); remove the sentences or point to files that exist.

## Observations (not claims)
- Figma (`https://mcp.figma.com/mcp`) today: "14 pass, 1 warn" (token_endpoint_auth_methods_supported without "none"); not in README.
- Step label in the header says "MCP OAuth Doctor 0.1.0: check <url>"; the binary/CLI name is `mcp-oauth-doctor`.

## Still in README
None. Row 20 (FALSE): the current README says the exact commands, exits, reports and validation "were recorded during the validation run and are not shipped in this package"; no reference to the missing report remains. (Checked against the README text at commit a43661c.)
