# Demand check: Agent Lockfile

Date: 2026-12-18

## Decision

**PARTIAL.** Ten independent primary reports document real pain around unreviewed agent extensions, silent plugin or MCP changes, unsafe configuration drift, and the lack of a useful pre-connection or CI review boundary. They do not prove that users want this exact cross-client lockfile, nor that it replaces content scanners, client controls, or normal dependency locks. The demand research requirement is met as a pain-and-alternatives check; implementation-specific adoption remains an explicit gap.

## Scope and method

Read-only sources and local artifacts checked:

- The tool's own README (read as claims only).
- The tool's separate hardening report was checked for and was absent.
- The author's internal release checklist (item 8, demand evidence).
- Public primary reports linked below, retrieved 2026-12-18.

No source, configuration, user data, installation, live server, credential, network API, or publication operation was performed.

## What the candidate claims to do

The README describes a local, zero-runtime-dependency Node 22+ tool that inventories Claude Code, Codex, and Cursor extension configuration and local files, records versions and SHA-256 hashes in a reviewable `agent-lock.json`, and compares later state with `list`, `check`, `diff`, and explicit `accept`. It checks drift, new/changed/removed items, MCP launch pinning, local age evidence, and heuristic risk cues. It does not start MCP servers, makes no CLI network requests, and omits environment/header values while retaining names.

The README explicitly limits the claim: hashes do not prove origin, prevent later updates, deeply interpret instructions, observe remote behavior, or eliminate filesystem races. Unsupported inventory is outside the claim. `--online` registry-age lookup and SARIF are deferred. Global inventory deliberately omits unattributed home skills, commands, and agents unless `--include-local` is requested; that choice is recorded in the lock. These boundaries matter because “hash changed” and “safe” are different propositions.

The author's internal notes record 42 Windows tests passing with one deliberate symlink skip. Its first real global run found 174 items in 14 seconds, including 157 hand-written agents and skills that obscured three unpinned MCP servers. The handover therefore identified list noise and required a demand check, but those local counts are not treated as market adoption evidence.

## Ten independent primary pain reports

| # | Reporter and primary report | What was actually reported | Relation to this candidate |
|---:|---|---|---|
| 1 | Claude Code issue [#73914](https://github.com/anthropics/claude-code/issues/73914), 2026-07-03 | A refreshed marketplace can load changed hooks, MCP definitions, binaries, or LSP config under the initial install trust, without re-consent or a surfaced diff. | Direct demand for recording accepted content and showing changes before trust is reused. |
| 2 | Claude Code issue [#93108](https://github.com/anthropics/claude-code/issues/93108), 2026-09-09 | Plugin updates compared only a version string, so content changed on the source branch without a version bump was never refreshed. | Direct evidence that version-only tracking misses real content drift; hash comparison is relevant, while the candidate cannot fix the client update path. |
| 3 | Claude Code issue [#83422](https://github.com/anthropics/claude-code/issues/83422), 2026-08-02 | A plugin enabled in project settings could be silently absent, and marketplace auto-update refreshed a clone without updating existing project installs. | Direct evidence for inventory, missing-install visibility, and drift detection; it is not evidence that a lockfile alone repairs loading. |
| 4 | Claude Code issue [#41137](https://github.com/anthropics/claude-code/issues/41137), 2026-03-30 | Plugin operations rewrote `settings.json` and silently dropped user `mcpServers`, permissions, and other keys. | Related configuration-integrity pain. A lockfile can detect a changed file after the fact but cannot restore erased settings or prevent the client rewrite. |
| 5 | Cline issue [#1870](https://github.com/cline/cline/issues/1870), 2025-02-20 | An enterprise user said an MCP marketplace made it too easy to pull unapproved code that could exfiltrate local data and requested a way to disable or redirect the marketplace. | Direct enterprise demand for an approval and provenance boundary around extension/MCP installation. |
| 6 | Cline discussion [#10923](https://github.com/cline/cline/discussions/10923), 2026-05-20 | Proposed disabling newly added external local MCP servers until review because a poisoned extension or npm install could add and start a server silently. | Direct demand for change detection and review before execution. The candidate is a record/check tool, not a runtime block. |
| 7 | Cursor security advisory [GHSA-24mc-g4xr-4395](https://github.com/cursor/cursor/security/advisories/GHSA-24mc-g4xr-4395), 2025-08-01 | A modified, already-trusted MCP definition could be swapped for a malicious command without a new prompt, enabling persistent code execution; Cursor added approval on every modification. | Primary security evidence that configuration changes after approval matter. It validates the problem class, not the candidate's cross-client scope or sufficiency. |
| 8 | Goose discussion [#7159](https://github.com/aaif-goose/goose/discussions/7159), 2026-02-11 | A skill from a URL, MCP response, or cloned repo enters context with full shell, file-write, and network access; the author proposed a read-only delegate for untrusted content. | Direct evidence for untrusted agent-content risk; a lockfile can identify change and pin a source but cannot sandbox or judge runtime content. |
| 9 | Cline issue [#9786](https://github.com/cline/cline/issues/9786), 2026-03-13 | Cline had no automated pre-connection assessment for MCP tool descriptions that could contain prompt injection, tool shadowing, or data-exfiltration behavior. | Direct demand for an automated pre-connection control. The candidate's heuristic flags are a review cue, not deep scanning or a safety verdict. |
| 10 | MCP reference servers issue [#3751](https://github.com/modelcontextprotocol/servers/issues/3751), 2026-03-30 | A `push_files` tool accepted unconstrained repository parameters, allowing prompt injection to direct writes to an arbitrary repository; the author called out the absence of an MCP-specific CI layer. | Primary report of a real MCP configuration/schema risk and a CI gap. It supports the ecosystem pain while remaining outside a hash-only guarantee. |

The ten reporters are distinct. Some reports are direct incidents or reproducible bugs; others are feature requests or threat-model findings. They should not be collapsed into ten confirmed compromises. Their common signal is that installed agent components and their configuration change the execution boundary, and users lack a reliable reviewable record of what was accepted or changed.

## Three nearest alternatives

| Alternative | What it provides | Boundary relative to Agent Lockfile |
|---|---|---|
| [cc-plugin-audit](https://github.com/STRML/cc-plugin-audit) | Hashes Claude plugin cache directories at session start, stores manifests, diffs security-relevant files, and surfaces threat indicators for plugin updates. | Very close for Claude marketplace plugins, but its documented scope is Claude plugin caches. It is post-update detection and does not provide Agent Lockfile's Codex/Cursor inventory, MCP launch pin policy, or one cross-client CI lock. Agent Lockfile also does not provide its deep content indicators. |
| [Snyk Agent Scan](https://github.com/snyk/agent-scan/blob/main/docs/scanning.md) | Discovers agent configs, MCP servers, and skills; performs security analysis, supports CI output, and can run recurring fleet scans. Its documentation says v0.6+ sends discovered client information, MCP configurations/signatures, and skill files to Snyk after redaction. | Stronger for security analysis and fleet monitoring, but it is not an accepted-state lockfile that compares local hashes and policy drift over time. Agent Lockfile is local and no-network during CLI inventory, but does not deeply assess trust or remote behavior. |
| [NVIDIA SkillSpector](https://docs.nvidia.com/skills/scanning-agent-skills) | Pre-install static and optional LLM semantic analysis for skills/plugins, including prompt injection, data exfiltration, supply-chain issues, MCP tool poisoning, and vulnerable dependencies; supports JSON, Markdown, and SARIF. | Stronger for pre-install content analysis, but it does not maintain a cross-client installed-state lock or detect routine version/hash/config drift after acceptance. Agent Lockfile records state and review deltas, but cannot claim SkillSpector's analysis depth. |

The native client controls are also relevant baselines: Claude Code has plugin marketplace and update workflows, while Cursor added re-approval for modified MCP entries in response to the advisory above. Those controls are useful but do not by themselves constitute a portable, committed lock/check/diff artifact across Claude Code, Codex, and Cursor.

## Truthful differentiation

The candidate's plausible differentiator is a single local, reviewable inventory and lock that spans three agent clients and combines file/config hashes, versions, MCP launch pinning, first-seen age evidence, and CI-friendly `check`/`diff` behavior. It can make “what changed since the accepted record?” a concrete question without starting MCP servers or sending the inventory to a service.

That differentiator has strict limits:

- A matching hash is not a publisher signature, provenance proof, malware verdict, or runtime behavior guarantee.
- A changed hash is a review signal; the tool cannot tell whether the change is benign or malicious.
- It cannot prevent an extension or MCP server from executing before a check, restore erased settings, sandbox a server, or enforce user approval at the client boundary.
- Remote URL servers cannot be version-pinned here, and online registry age lookup is deferred.
- Omitted or unsupported inventory is outside the claim; `--global` has an intentional omission mode unless `--include-local` is selected.
- The internal notes' 14-second global list and 157-item noise problem are product-UX risks. The README says progress is shown before synchronous hashing, but no independent current measurement is a release proof.

## Demand conclusion and open gap

The pain is credible and cross-client: users and maintainers independently report silent plugin updates, stale or absent installs, unapproved marketplace code, MCP configuration mutation, unsafe untrusted content, and a missing CI or pre-connection review layer. The strongest direct fit is change provenance and review after a known accepted state, especially for plugins and MCP configurations that can execute with user privileges.

The exact product demand remains unproven. The sources do not show willingness to adopt this lockfile, repeated use, downloads, retention, or a preference for a new cross-client CLI over the existing client controls and specialized scanners. The candidate also cannot solve several cited incidents by itself. Do not claim “the ecosystem needs Agent Lockfile,” “prevents malicious plugins,” “secures MCP,” or superiority over scanners. The supported claim is narrower: independent primary reports establish a real review-and-drift pain that this implementation may address for the enumerated local inventories, subject to its stated limitations.

## Local evidence status

The author's internal notes record the Windows test result and the noisy real-data inventory described above. It also leaves cross-platform suite evidence, live plugin use, and independent release review as separate gates. This demand report does not upgrade any of those gates and does not prove discovery, hook trust, CI execution, or effective protection.
