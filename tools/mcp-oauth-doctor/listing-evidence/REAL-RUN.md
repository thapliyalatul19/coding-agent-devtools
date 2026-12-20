# MCP OAuth Doctor: what was run on real data

## RC2 final evidence update

Product commit: `655c768797cc7a69564ca46132d7e44ccfe173ba`. Current local suite: 81 tests, 81 passed, 0 skipped, 0 failed, native exit 0. This is automated invented-fixture evidence unless a live check is explicitly identified below.

Credential-bearing URLs refuse before a request. Share output identifies failing steps and paths without query/fragment values, response bodies or local paths. Discovery makes network requests but performs no sign-in, credential verification or account repair.

Primary test: [`test/rc2.test.mjs`](../test/rc2.test.mjs). The [consolidated RC2 report](../../../launch/RC2-REPORT.md) separates fixture results, actual client observations and installed-package evidence. Claude Code 2.1.295 local command registration listed `/mcp-oauth-doctor:mcp-auth-check`; a live slash-menu walk belongs to the lane after CI. Public publication belongs to launch day.

## Earlier retained evidence (historical)

The following record predates the consolidated RC2 report; use the update above for current totals and scope.

## Real-data run
- Source: eight public MCP server hosts the author uses, checked unauthenticated and read-only (no sign-in, no tokens).
- Result: six Google issuer FAIL results were fixed in the tool (an issuer with an empty path and one with a single trailing slash are the same URL, RFC 3986 section 6.2.3).

## First output
- 73 ms for `--help`; a live check of one hosted MCP server took 17 s end to end. Measured piped (not a terminal) on Windows.

## Continuous integration
- CI: 18 of 18 jobs green on Windows, macOS and Linux with Node 22 and Node 24 (the run also carries a few Python jobs), and the CI also checks that a fresh build equals the committed dist.

## Named residuals
- One private-network host was skipped because its URL path acts as a secret.
