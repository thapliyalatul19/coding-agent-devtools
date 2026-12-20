---
name: mcp-oauth-doctor
description: "Diagnose why an MCP server sign-in fails by checking its public OAuth discovery and metadata, without signing in. Use when the user cannot connect or authorize a remote MCP server, sees an OAuth error, or is building an MCP server and wants its auth setup checked."
---

# MCP OAuth Doctor

This skill drives the `mcp-oauth-doctor` command-line tool. The tool is a separate, open-source program that the
user installs themselves; this plugin ships instructions only and runs nothing on its own. Every command
below goes through Claude Code's normal permission prompt.

## Before the first command

Check that the tool is present by asking it for its version (`mcp-oauth-doctor --version`). If the command is not
found, stop and tell the user: the tool is not installed, and its install instructions are at
https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/mcp-oauth-doctor#install . Do not install it for them and do not look for another copy.

## What to do

Use the server URL the user supplied. If none is available, ask for it before making a request. Run the installed command:

```sh
mcp-oauth-doctor check <the options the user asked for> --no-color
```

Summarize the first observed FAIL, its step and suggested fix, then relevant warnings. Distinguish metadata declarations from tested behavior. A clean public check does not establish a working sign-in. Do not pass credentials or run deferred login, clients, --register or --token routes. Do not edit client settings. If the command is missing, say so and point to the install instructions; do not fetch it yourself.

Offer **Copyable sanitized report** after the check: run the same public URL with --share and show
that bounded output for copying. It names failing steps and differing URL paths and omits query values,
fragments, userinfo, response bodies and local paths. Never reconstruct hidden values.
Use a public server address from the server owner's connection documentation, for example
https://mcp.example.com/mcp. A sign-in callback or token URL is not the server address.

## More

Source, privacy notes, known limits and uninstall steps: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/mcp-oauth-doctor
