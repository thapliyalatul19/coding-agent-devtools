---
description: Diagnose public MCP OAuth discovery and metadata without signing in
argument-hint: "<server-url> [--browser-client] [--protocol version]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" check *)
---

Use the server URL the user supplied. If none is available, ask for it before making a request. Run the installed checkout's bundled CLI:

```sh
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" check $ARGUMENTS --no-color
```

Summarize the first observed FAIL, its step and suggested fix, then relevant warnings. Distinguish metadata declarations from tested behavior. A clean public check does not establish a working sign-in. Do not pass credentials or run deferred login, clients, --register or --token routes. Do not edit client settings. If the bundled dist file is missing, report the installation/build problem; do not substitute a registry download.

Offer **Copyable sanitized report** after the check: run the same public URL with --share and show
that bounded output for copying. It names failing steps and differing URL paths and omits query values,
fragments, userinfo, response bodies and local paths. Never reconstruct hidden values.
Use a public server address from the server owner’s connection documentation, for example
https://mcp.example.com/mcp. A sign-in callback or token URL is not the server address.
