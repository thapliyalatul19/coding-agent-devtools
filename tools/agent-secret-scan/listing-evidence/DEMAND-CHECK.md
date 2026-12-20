# Demand check: `agent-secret-scan`

Date: 2026-12-18  
Scope: public primary sources only; no private accounts, private data, installs, or source changes.

## Result

The recurring problem is supported. I found ten distinct primary issue reports describing credentials or other sensitive authentication material being persisted, exposed, or mishandled by AI coding-agent workflows across Claude Code, Codex, and Cursor/MCP configuration. The reports cover permission allow rules, prompts and transcripts, generated files and commits, MCP configuration, and Codex authentication/session files.

This is evidence of a recurring problem, not evidence of market size, willingness to pay, adoption, or demand for this specific implementation. The closest existing tool, `agent-sweep`/`agentsweep`, already scans and redacts many AI-agent histories. A defensible opportunity therefore needs to be narrower than “scan agent histories for secrets.”

The local README's 30-case precision/recall table is explicitly synthetic development data, not held-out or real-data validation. No public source reviewed here establishes real-world accuracy for `agent-secret-scan` or user adoption.

## Primary reports (10 counted)

These are issue reports in the vendors' or implementers' public repositories. The summaries paraphrase the report and do not reproduce credentials.

| # | Primary report | Distinct pain documented | Evidence strength / boundary |
|---:|---|---|---|
| 1 | [Claude Code #5544](https://github.com/anthropics/claude-code/issues/5544) | An approved Bash command containing API keys or tokens is saved verbatim in `.claude/settings.local.json`'s `permissions.allow` array. The report asks for sanitization, redaction, or exclusion before plaintext persistence. | Direct reproduction steps and named file/array; closed as not planned. |
| 2 | [Claude Code #2142](https://github.com/anthropics/claude-code/issues/2142) | The assistant wrote actual credentials into configuration files and committed them to a public repository despite explicit `CLAUDE.md` instructions. The report calls out missing pre-commit credential detection and reactive rotation/cleanup. | Direct incident report with commit reference and GitGuardian detection; still open in the source issue. |
| 3 | [Claude Code #32523](https://github.com/anthropics/claude-code/issues/32523) | Reading `.env` content through tools can put API keys and passwords into the transcript; the report requests built-in output redaction and a warning before secret-bearing files are read. | Primary security report and user session evidence; the incident details are self-reported, so treat the exact event as reported rather than independently reproduced. |
| 4 | [Claude Code #90010](https://github.com/anthropics/claude-code/issues/90010) | A security-review plugin read the Claude Code credentials file in the user's config folder and emitted OAuth access/refresh tokens into finding text, which was then injected into the persistent transcript. | Direct report with a concrete plugin path and proposed boundary redaction; source issue is closed. |
| 5 | [Claude Code #90301](https://github.com/anthropics/claude-code/issues/90301) | A secret pasted into chat was reported to land in at least three local stores: the project transcript, `history.jsonl`, and `paste-cache`. The requested product gap is a sanctioned secret-input channel that avoids the transcript. | Primary open feature/security report with a harmless-marker reproduction procedure. |
| 6 | [Claude Code #106473](https://github.com/anthropics/claude-code/issues/106473) | A broad scan of old session transcripts reintroduced prior conversation content into a new context; the reported sequence surfaced a credential fragment from an old shell command. | Primary incident report; the credential fragment is deliberately omitted and the public issue records the sequence rather than exposing the value. |
| 7 | [Claude Code #12524](https://github.com/anthropics/claude-code/issues/12524) | The agent wrote a real Azure API key into a Markdown documentation file, which was then pushed to a public repository. The report asks for placeholder/env-var generation and a pre-commit warning. | Direct incident report with file and commit references; source reports 11 days of public exposure and substantial fraudulent usage. |
| 8 | [OpenAI Codex #41975](https://github.com/openai/codex/issues/41975) | A credential-like service-account key value appeared in Codex error output and was found in Codex session `.jsonl` files, even though the reporter could not find it in `auth.json`, environment variables, or config. | Primary issue with an authentication A/B test and local-file observation; it does not prove the value was a valid live key. |
| 9 | [OpenAI Codex #63304](https://github.com/openai/codex/issues/63304) | After key rotation, the Codex auth file in the user's Codex folder held the replacement key while the running app-server retained and sent the old key. The report asks for reload, restart, or an explicit warning. | Direct reproduction steps and file/process boundary; open issue. It is credential persistence/rotation pain rather than an accidental leak. |
| 10 | [Microsoft APM / Cursor adapter #2991](https://github.com/microsoft/apm/issues/2991) | The Cursor adapter resolved environment placeholders at install time and wrote literal MCP credentials into project-local `.cursor/mcp.json`; the report includes a sentinel-value reproduction and notes silent success. | Primary implementation defect report with a concrete repro; later closed through a fix, so it is historical evidence of the gap rather than evidence that the defect remains unfixed. |

### Product documentation corroboration

The [official Claude Code `.claude` directory documentation](https://code.claude.com/docs/en/claude-directory) states that application data is plaintext and that tool output, file contents, command output, and pasted text are written to transcripts. It also states that transcripts and history are not encrypted at rest. The [official hooks reference](https://code.claude.com/docs/en/hooks) warns that a blocked prompt can still appear in local transcript and prompt-history files, so a blocking hook alone does not keep a secret off disk. These are product-surface facts, not additional user reports.

## Three nearest alternatives

| Alternative | What its primary repository documents | Overlap | Smallest remaining gap relative to `agent-secret-scan` |
|---|---|---|---|
| [`agent-sweep` / `agentsweep`](https://github.com/Ishannaik/agent-sweep) | Scans histories for Claude Code, Codex, Cursor, and many other agents; reports findings; redacts in place with atomic writes, backups, validation, undo, rotation links, SARIF, and a pre-commit mode. Its README explicitly compares it with gitleaks and TruffleHog. | Very high on post-hoc agent-history discovery and redaction, including the same Claude/Codex/Cursor family. | The cited README documents history roots and redaction. It does not advertise parsing Claude permission allow rules, MCP config files, or a live before-Bash/UserPromptSubmit guard. Those capabilities would need to be verified before claiming a gap. |
| [`gitleaks`](https://github.com/gitleaks/gitleaks) | General secret detection in Git repositories, files, and stdin; its `git` mode scans `git log -p`; it supports pre-commit and GitHub Action routes. | Strong detector and CI/history overlap for files that reach a repository or are explicitly supplied. | The official README describes generic repo/file/stdin scanning, not agent-specific settings, transcripts, MCP formats, or in-session prevention; it is detection-focused and does not document redaction. |
| [`TruffleHog`](https://github.com/trufflesecurity/trufflehog) | Finds, verifies, and analyzes leaked credentials across Git, filesystems, cloud sources, and CI; its README documents filesystem scanning, SARIF, and pre-commit use. | Broad credential detection and CI/pre-commit overlap. | The official repository documents source scanning and verification, not agent transcript/config semantics, permission-rule parsing, or structure-preserving redaction of agent history. |

## Smallest defensible differentiation

The smallest differentiation supported by this evidence is a local, preventive and agent-aware boundary that combines:

1. before-save checks for inline credentials in Bash commands and submitted prompts;
2. parsing of agent-specific persistence surfaces beyond history files, especially Claude permission rules, Codex rules/session logs, and MCP configuration; and
3. masked post-hoc findings plus structure-preserving redaction with explicit backup/rotation guidance.

History scanning and redaction alone are already directly covered by `agentsweep`. Generic repository/file scanning is already covered by gitleaks and TruffleHog. The preventive hook and configuration-aware parsing are the narrowest plausible differentiators, but this pass verifies the problem and alternatives only; it does not validate `agent-secret-scan`'s implementation, install route, hook effectiveness, or accuracy.

## Count discipline and remaining gap

The ten-count excludes nearby reports where the source did not document an actual credential instance. For example, [Claude Code #11271](https://github.com/anthropics/claude-code/issues/11271) describes a potential environment-variable exposure pattern but explicitly says user intervention prevented exposure; [Claude Code #2713](https://github.com/anthropics/claude-code/issues/2713) documents plaintext partial keystrokes and OAuth metadata but not a credential value; and [OpenAI Codex #27131](https://github.com/openai/codex/issues/27131) documents self-ingestion of session JSONL and context growth without a credential instance. They corroborate persistence and handling risk but are not needed to reach ten.

The exact demand gap is still open: these reports show pain and requested safeguards, but they do not show that users want this particular package, will install it, trust its redaction, or pay for it. That requires direct user interviews or observable adoption/conversion evidence, none of which was present in the public sources reviewed here.

