# Security policy

## Reporting a vulnerability

Please report security issues privately through GitHub's "Report a vulnerability" form at
https://github.com/thapliyalatul19/coding-agent-devtools/security/advisories/new. Do not open a public
issue for a security problem, and never paste a real secret into an issue. You should get a reply
within a week.

## What the tool does

- Reads agent settings, MCP configs, transcripts and session logs listed in the README ("What it
  reads"). `scan` is read-only.
- Writes only when you run `redact` (the changed files, `.bak` copies, a temporary file renamed into
  place) or pass `--sarif-file`.
- Runs `git log` only with `--git-history`. Otherwise it starts no programs.
- Sends nothing over the network. `npx` downloads the package from the npm registry when you run it
  that way.
- Prints secrets only masked: at most the first 4 characters and the length. JSON and SARIF output
  never contain the raw values or hashes of them.

## Things to know

- `.bak` files written by `redact` still contain the original secrets. Delete them once you have
  checked the result, and never commit them.
- Redacting a file does not un-leak a secret that was pushed, synced or sent to a model provider.
  Rotate it.
- A clean scan does not prove there are no secrets: detection is pattern based.

## Supported versions

Only the latest release gets fixes.
