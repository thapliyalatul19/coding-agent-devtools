<!-- launch-top -->
[![MCP OAuth Doctor: Find where MCP sign-in breaks.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/banner.png)](#install)

# MCP OAuth Doctor: Find where MCP sign-in breaks.

Find the failing step in MCP OAuth discovery before you try to sign in.

## Where did MCP OAuth discovery fail before sign-in?

When an MCP connection fails before sign-in, you can waste time resetting credentials for a server configuration problem.

**Install:** [Claude Code](#claude-code) · [npm](#npm)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/mcp-oauth-doctor/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/mcp-oauth-doctor)

**On this page:** [Demo](#demo) · [Features](#what-does-it-check) · [Getting started](#what-do-the-results-mean) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](#install) [![npm](https://img.shields.io/npm/v/mcp-oauth-doctor?label=npm)](https://www.npmjs.com/package/mcp-oauth-doctor) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** Contacts only the server you name · Does not sign in or read saved credentials · No telemetry · Nothing sent to us · Open source

> The tool sends unauthenticated requests to the server and discovery endpoints. It does not sign in.

## What you can use it for

*The sign-in problem might be a single slash.*

- **Locate the first failure**
- **Spot mismatched addresses**
- **Know what to fix first**

**How this differs:** You can compare the advertised resource and issuer paths without sending credentials or starting a login.

## Install

### Claude Code

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install mcp-oauth-doctor@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### npm

Needs Node 22 or newer. [View package on npm](https://www.npmjs.com/package/mcp-oauth-doctor).

```sh
npm install -g mcp-oauth-doctor
```

### First useful result

Run `/mcp-oauth-doctor:mcp-auth-check https://mcp.example.com/mcp` inside Claude Code, or run `mcp-oauth-doctor check https://your-server.example/mcp` after installing from npm (replace the example with your server’s public URL).

The report names failing discovery steps and relevant paths. Use it to decide what to investigate; it does not sign in or edit settings.

Details, options and first run: [Install from the pack](#install-from-the-pack).

## Demo

[![MCP OAuth Doctor — Two issuer paths. One extra slash.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/mcp-oauth-doctor.png)](#demo)

### Find the extra slash in an issuer path

An MCP connection fails during OAuth discovery. The report identifies two mismatches: `/wrong-path` versus `/mcp`, and `/tenant1/` versus `/tenant1`.

**Result:** The developer has specific server paths to investigate instead of guessing whether the login or credentials are broken. The demo performs no sign-in.

[![Find the extra slash in an issuer path · Command line · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/mcp-oauth-doctor/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/mcp-oauth-doctor/wide.mp4)

*Command line · Sample data* · [Watch 20.0 s](https://extensions.flowmarshal.ai/launch-media/mcp-oauth-doctor/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/mcp-oauth-doctor/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/mcp-oauth-doctor/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/mcp-oauth-doctor/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![The sanitized report shows both pairs of mismatched paths.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/mcp-oauth-doctor/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/mcp-oauth-doctor/primary.png)

*The sanitized report shows both pairs of mismatched paths.*

[![The credential check rejects a sample URL before sending a request.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/mcp-oauth-doctor/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/mcp-oauth-doctor/secondary.png)

*The credential check rejects a sample URL before sending a request.*

</details>

## Why won't my MCP server connect?

Checks public MCP authorization discovery, metadata and transport, then names the failing step.

Run `mcp-oauth-doctor check https://your-server.example/mcp`.

The check sends unauthenticated diagnostic requests; it does not sign in, create clients, read cached credentials or change configuration.

**How this differs:** a narrow CLI report for public OAuth discovery problems, with named steps and protocol references. It does not replace an interactive MCP Inspector or a full authenticated client test.

This tool checks remote http(s) MCP servers only; a stdio/local server command is not a URL and gets exit code 3 with "Not an http(s) URL".

Requires Node.js 22 or later, zero runtime dependencies.

> Where this README shows `mcp-oauth-doctor ...`, install it from npm (`npm install -g mcp-oauth-doctor`), or run `node dist/cli.js ...` from a built checkout of this folder (`npm ci && npm run build`), or use the plugin's slash command.

## Install from the pack

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install mcp-oauth-doctor@coding-agent-devtools
```

## What does it check?

- Unauthenticated MCP response and WWW-Authenticate challenge.
- Protected-resource metadata and authorization-server discovery.

- Advertised issuer, endpoints, authorization-code/PKCE support, registration options and scopes. The two issuer strings (authorization-server metadata and protected-resource metadata) must match exactly, except that an empty path and a single "/" are the same URL under RFC 3986 section 6.2.3 (for example `https://accounts.google.com` and `https://accounts.google.com/`), which passes with a note; any other difference, including a trailing slash on a non-root path, still fails.

- Request errors, redirects and response formats; optional CORS observations with --browser-client.

A metadata PASS means the declaration met that check.

It does not prove the endpoint works, credentials are accepted, consent succeeds, tokens refresh, or a user has access.

Registration and token exchange are not exercised. Methods other than the probe may have different access requirements.

The human report names the selected probe protocol before the steps. JSON records extra.probeProtocol.

A terminal receives progress before network work; piped/JSON output remains parseable. --protocol selects one supported version shown by --help; --timeout is a positive per-request timeout, default: 15 seconds.

```sh
mcp-oauth-doctor check https://your-server.example/mcp --json
mcp-oauth-doctor check https://your-server.example/mcp --browser-client
mcp-oauth-doctor check http://127.0.0.1:8787/mcp --timeout 5
```

## What do the results mean?

### Report statuses

- **PASS:** A bounded successful observation.
- **WARN:** Needs interpretation.
- **FAIL:** Identifies the first observed failure.
- **INFO:** Adds context.
- **SKIP:** Identifies untested steps.

### Exit codes

- **0:** No observed failure.
- **1:** At least one failure.
- **2:** Warnings without failures, when using `--strict`.
- **3:** Invalid usage or an internal error.

An HTTP 404 on a retired endpoint is a wrong-path diagnosis, not proof that the provider's service is broken.

OAuth metadata can advertise features inaccurately. This tool checks discovery and declarations, not cryptographic strength or end-to-end account access. It does not certify a server's security.

## What was observed on real endpoints?

On 2026-12-18, read-only baseline calls reached public endpoints for Linear, Sentry, Cloudflare Docs, Notion and GitHub.

Linear/Sentry/Notion metadata checks had no failures. Cloudflare Docs answered the unauthenticated initialize probe. GitHub produced two warnings concerning registration options and scope declarations. Linear's retired /sse URL returned 404 at step 1.

These point-in-time observations do not promise later availability or completed authentication.

Exact commands, native exits, reports, source links and candidate-specific validation were recorded during the validation run and are not shipped in this package. No sign-in, registration, access token or account data was used in those calls.

## What is intentionally excluded?

Login, dynamic client creation, cached-client inspection, access-token input and credential files are deferred from the public CLI.

Their former commands/flags return usage errors before network operations. Internal synthetic compatibility tests remain in source; login/client modules are excluded from the npm package. Check never opens a browser or writes client configuration.

## What are the transport limits?

Response bodies are bounded to 1 MB while read, with an explicit oversized-response error.

For streaming MCP replies, the reader stops at the complete JSON-RPC response matching the probe ID; notifications and other IDs do not satisfy it. A stream without the response reaches the timeout.

Redirects are limited to five hops, with a named limit error. These bounds describe retained response data and request behavior, not total process-memory guarantees.

The supplied URL and URLs declared in its metadata receive requests.

Use this local diagnostic only for endpoints you intend to inspect; it is not an SSRF isolation service.

Loopback HTTP is supported for synthetic/local development. Do not put secrets in URL query parameters; URL masking is heuristic.

## How does the plugin run?

Add the pack marketplace `thapliyalatul19/coding-agent-devtools`, then install `mcp-oauth-doctor@coding-agent-devtools` (see Install above). For a repository checkout, run npm ci and npm run build first.

The skill and /mcp-oauth-doctor:mcp-auth-check command call `node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js"`; they do not fetch a package at invocation. There is no automatic hook.

Manifest validation does not prove live command/skill discovery.

## What remains to be validated?

The suite has 77 tests (run `npm test`); it passed on Windows with Node 26.15.0.

CI is configured for Node 22/24 on Windows/macOS/Linux, but configured jobs are not executed evidence. Other platforms, scratch plugin discovery and independent final release review remain explicit gates. No publication or live owner installation was performed.

## Known limits

A successful metadata check does not prove that an endpoint works after sign-in, that credentials are accepted, or that a user has access. The tool checks remote HTTP(S) URLs and is not an SSRF isolation service; login and token exchange are not exercised.

Installed plugin command: `/mcp-oauth-doctor:mcp-auth-check`. npm command (after npm release): `npx mcp-oauth-doctor@0.1.0`.

Credential-like URL query parameters are refused before any request. Rejection messages omit the supplied value. Use the public server address from the server connection documentation, such as https://mcp.example.com/mcp.

## Share a diagnostic

`check <public-server-url> --share` gives a copyable report naming failed steps and differing URL paths.
It omits query values, fragments, userinfo, response bodies and local paths, and includes a clean
address example and where to find the public server address. The existing --json report remains
unchanged; it is not the sanitized sharing view.

## Workflow guidance

Credential-bearing URLs refuse before a request. Share output identifies failing steps and paths without query/fragment values, response bodies or local paths. Discovery makes network requests but performs no sign-in, credential verification or account repair.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Privacy

> Discovery sends unauthenticated network requests. It does not use cached credentials, register a client or change your settings. Review the report before sending it.

## Uninstall

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall mcp-oauth-doctor@coding-agent-devtools
```

Discovery changes no MCP settings and saves no credentials. Delete any reports you redirected to files.

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/icon.png" width="20" height="20" alt=""> [Context Loss Check](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/context-loss-check/README.md) — Compare a Claude Code summary with the original chat and preview missing instructions to paste back.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
