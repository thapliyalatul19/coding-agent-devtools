<!-- launch-top -->
[![MCP OAuth Doctor: Find where MCP sign-in breaks.](banner.png)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md#install)

# MCP OAuth Doctor

**Find where MCP sign-in breaks.** An MCP connection fails before sign-in, and you reset credentials for what was a server configuration problem.

[Install in Claude Code](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md#install) · [npm](https://www.npmjs.com/package/mcp-oauth-doctor) · [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/mcp-oauth-doctor/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/mcp-oauth-doctor) · [Demo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md#demo) · [Features](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md#what-does-it-check) · [Getting started](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md#what-do-the-results-mean) · [Privacy](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md#privacy) · [Known limits](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md#install) [![npm](https://img.shields.io/npm/v/mcp-oauth-doctor?label=npm)](https://www.npmjs.com/package/mcp-oauth-doctor) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

Contacts only the server you name · Does not sign in or read saved credentials · No telemetry · Nothing sent to us · Open source

**Where did MCP OAuth discovery fail before sign-in?**

When an MCP connection fails before sign-in, you can waste time resetting credentials for a server configuration problem. **Find the failing step in MCP OAuth discovery before you try to sign in.**

**How this differs** You can compare the advertised resource and issuer paths without sending credentials or starting a login.

<img src="icon.png" width="24" height="24" alt=""> **MCP OAuth Doctor** by Atul Thapliyal · 0.1.0 · Node.js 22+

[![Install](../install.svg)](#install) [![Star on GitHub](../badges/github.svg)](https://github.com/thapliyalatul19/coding-agent-devtools) [![Apache 2.0](../license.svg)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE)

[Watch 20.0 s](#example) · [Features](#features) · [Privacy](#privacy) · [Questions](#questions) · [Plugin instructions](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/commands/mcp-auth-check.md)

## Example

**Two paths disagree at discovery**

The sanitized report flags steps 2 and 3. The resource paths are /wrong-path and /mcp. The issuer paths are /tenant1/ and /tenant1. A separate check rejects a URL that appears to contain a credential. The test server counts zero requests for that check.

[![MCP OAuth Doctor · Two paths disagree at discovery](../../launch-media/mcp-oauth-doctor/walkthrough.gif)](../../launch-media/mcp-oauth-doctor/wide.mp4)

[Command-line video · 20.0 s](../../launch-media/mcp-oauth-doctor/wide.mp4) · [Timestamped transcript](../../launch-media/mcp-oauth-doctor/transcript.md) · Sample data

<details>
<summary>Command-line screenshots</summary>

[![The sanitized report shows both pairs of mismatched paths.](../../launch-media/mcp-oauth-doctor/primary.png)](../../launch-media/mcp-oauth-doctor/primary.png)

[![The credential check refuses the URL before sending a request.](../../launch-media/mcp-oauth-doctor/secondary.png)](../../launch-media/mcp-oauth-doctor/secondary.png)

</details>

## Features

<img src="../ui/trace.svg" width="26" height="26" alt=""> &nbsp; **Check the public endpoint**

The tool contacts the server and the metadata endpoints it identifies. It rejects detected credential-like query or fragment values before sending a request.

<img src="../ui/diff.svg" width="26" height="26" alt=""> &nbsp; **Find the first failure**

Read the numbered checks in order. A skipped step still needs testing after the earlier failure is resolved.

<img src="../ui/list.svg" width="26" height="26" alt=""> &nbsp; **Share the relevant paths**

Choose Copyable sanitized report or use `--share`. It omits query strings, fragments, user info, response bodies and local file paths.

## Install

 Add the marketplace once and install the plugin. Start a new Claude Code session.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install mcp-oauth-doctor@coding-agent-devtools
```

**First run in Claude Code** · Replace the placeholder with your public endpoint.

```text
/mcp-oauth-doctor:mcp-auth-check https://mcp.example.com/mcp
```

Replace the example URL with the provider’s public MCP endpoint. Use an address without credentials, query parameters or fragments. Read the first failed step and its suggested fix.

**npm**

```sh
npx mcp-oauth-doctor@0.1.0 check https://mcp.example.com/mcp
```

## Privacy

> <img src="../ui/shield.svg" width="30" height="30" alt=""> &nbsp; Discovery sends unauthenticated network requests. It does not use cached credentials, register a client or change your settings. Review the report before sending it.

## Uninstall and undo setup

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall mcp-oauth-doctor@coding-agent-devtools
```

Discovery changes no MCP settings and saves no credentials. Delete any reports you redirected to files.

## Questions

<details>
<summary>Where do I find the correct URL?</summary>

Copy the public server address from the provider’s connection instructions. Avoid private sign-in links or token-bearing URLs.

</details>

<details>
<summary>Does a pass mean I can sign in?</summary>

Successful discovery does not test consent, account permissions or token exchange. Try signing in through your MCP client.

</details>

<details>
<summary>Can I check a local command?</summary>

This check requires an HTTP or HTTPS endpoint. A server that only runs as a local command has no public URL to test.

</details>

---

**Related tool** · [Agent Lockfile](../agent-lockfile/README.md) · Which plugins, skills and MCP servers changed since my last review?

## Help and feedback

[Report an issue](https://github.com/thapliyalatul19/coding-agent-devtools/issues/new) · [Security](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/SECURITY.md) · [Contribute](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/CONTRIBUTING.md) · [Apache-2.0](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) · [All tools](../README.md)

Use made-up data in bug reports. Include your operating system and the tool version.

These independent tools have no affiliation with or endorsement from Anthropic (Claude and Claude Code), OpenAI (Codex) or Anysphere (Cursor).

[Release evidence](../RC2-REPORT.md)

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
