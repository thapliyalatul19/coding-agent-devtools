<!-- launch-top -->
[![Context Loss Check: See what the summary forgot.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/context-loss-check/banner.png)](#install)

# Context Loss Check: See what the summary forgot.

Compare a Claude Code summary with the original chat and preview missing instructions to paste back.

## Which decisions disappeared from my Claude Code compaction summary?

If Claude Code drops a constraint while summarizing a long chat, you may have to correct the same mistake twice.

**Install:** [Claude Code](#claude-code) · [npm](#npm)

**Read:** [Website](https://extensions.flowmarshal.ai/coding-agent-devtools/context-loss-check/) · [View on GitHub](https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/context-loss-check)

**On this page:** [Demo](#demo) · [Features](#how-are-verdicts-decided) · [Getting started](#what-can-i-run-locally) · [Privacy](#privacy) · [Known limits](#known-limits)

[![Claude Code plugin 0.1.0](https://img.shields.io/badge/Claude%20Code%20plugin-0.1.0-D97757)](#install) [![npm](https://img.shields.io/npm/v/context-loss-check?label=npm)](https://www.npmjs.com/package/context-loss-check) ![Node 22+](https://img.shields.io/badge/Node-22%2B-339933) [![Tested on Claude Code 2.1.295](https://img.shields.io/badge/Claude%20Code-tested%202.1.295-D97757)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/COMPATIBILITY.md) [![License Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/LICENSE) [![CI](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thapliyalatul19/coding-agent-devtools/actions/workflows/ci.yml)

**Privacy:** Runs on your machine · No account · No telemetry · Nothing uploaded · Open source

> The check is manual. It does not restore context automatically. Check the source messages and paste back only the instructions that still apply.

## What you can use it for

*You specified port 4173. The handoff says 3000.*

- **Check the handoff against the conversation**
- **Spot a changed number or exception**
- **Recover unfinished work**

**How this differs:** You can check each flagged omission against a source message or compare the chat with a handoff you wrote yourself.

## Install

### Claude Code

Add the marketplace once, then install the plugin.

```sh
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install context-loss-check@coding-agent-devtools
```

Inside Claude Code, the same two lines work as `/plugin ...`.

Start a new Claude Code session after installing.

### npm

Needs Node 22 or newer. [View package on npm](https://www.npmjs.com/package/context-loss-check).

```sh
npm install -g context-loss-check
```

### First useful result

Run `/context-loss-check:what-did-compact-drop` inside Claude Code and select a chat with a compaction summary. From npm, `context-loss-check report` checks the most recently modified session in the selected project.

You get potential omissions with source evidence. Decide which instructions still apply before copying them into a handoff.

Details, options and first run: [Install from the pack](#install-from-the-pack).

## Demo

[![Context Loss Check — What did the summary leave out?](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/docs/readme/context-loss-check.png)](#demo)

### Check a different chat and preview a handoff

The user switches to a payments chat to check what its compaction summary left behind.

**Result:** The handoff preview identifies two instructions and shows their source message references. The user can inspect and paste back the ones that still apply. Nothing is written to disk.

[![Check a different chat and preview a handoff · Claude Code plugin · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/plugin/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/context-loss-check/plugin/wide.mp4)

*Claude Code plugin · Sample data* · [Watch 34.1 s](https://extensions.flowmarshal.ai/launch-media/context-loss-check/plugin/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/context-loss-check/plugin/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/plugin/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/context-loss-check/plugin/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![The privacy notice appears before the chat menu.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/plugin/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/plugin/secondary.png)

*The privacy notice appears before the chat menu.*

[![Switch chat lists two sample conversations with their compaction counts.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/plugin/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/plugin/primary.png)

*Switch chat lists two sample conversations with their compaction counts.*

</details>

<details>
<summary>Also watch the Command line demo · 29.7 s</summary>

### Inspect a handoff before saving it

The preview lists two instructions that may need to be carried forward.

**Result:** The user can inspect the draft without replacing an existing handoff file.

[![Inspect a handoff before saving it · Command line · Sample data](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/walkthrough.gif)](https://extensions.flowmarshal.ai/launch-media/context-loss-check/wide.mp4)

*Command line · Sample data* · [Watch 29.7 s](https://extensions.flowmarshal.ai/launch-media/context-loss-check/wide.mp4) · [Transcript](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch-media/context-loss-check/transcript.md) · [Poster](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/poster.png) · [Vertical video](https://extensions.flowmarshal.ai/launch-media/context-loss-check/vertical.mp4)

<details>
<summary>View 2 screenshots at full size</summary>

[![The report compares the chat with the summary and flags potential omissions.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/primary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/primary.png)

*The report compares the chat with the summary and flags potential omissions.*

[![The handoff preview lists the instructions. An existing file prevents the write.](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/secondary.png)](https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch-media/context-loss-check/secondary.png)

*The handoff preview lists the instructions. An existing file prevents the write.*

</details>

</details>

## Does my handoff still contain my instructions and unfinished work?

Compare a Claude Code transcript with a compaction summary or any handoff/checkpoint file.

Run `context-loss-check report session.jsonl --against handoff.md` (see the note below for how to run it today).

Runs locally and changes nothing by default.

**How this differs:** Claude Code produces the summary; this tool compares its text, or a handoff you wrote, with source messages and shows matching excerpts. It cannot inspect what a model remembers.

> Where this README shows `context-loss-check ...`, install it from npm (`npm install -g context-loss-check`), or run `node dist/cli.js ...` from a built checkout of this folder (`npm ci && npm run build`), or use the plugin's slash command.

## Install from the pack

```text
claude plugin marketplace add thapliyalatul19/coding-agent-devtools
claude plugin install context-loss-check@coding-agent-devtools
```

## What can I run locally?

Node 22 or newer, zero runtime dependencies. In this unpublished source checkout:

```sh
npm ci --ignore-scripts
npm run build
node dist/cli.js report session.jsonl --against handoff.md
node dist/cli.js report session.jsonl --compaction latest --json
node dist/cli.js restore session.jsonl --preview
```

With no session argument, the CLI selects the most recently modified transcript in the current project's Claude Code session directory.

Pass an explicit file to avoid selecting a different session. `--cwd` selects a project directory; `--home` selects a home containing `.claude`; otherwise `CLAUDE_CONFIG_DIR` or the current user's `.claude` directory is used. `list` reports sessions, and its output can contain a first-prompt excerpt.

`report --against <file>` works even when a session has never compacted. An empty handoff is a valid comparison target. `--compaction <n|latest>`, `--index`, `--last`, `--cumulative`, `--json`, `--markdown`, and `--all` support inspection.

Default text/Markdown output focuses on user instructions, decisions and open tasks. Observation-only reports show command/file facts directly; `--all` includes them alongside instructions.

JSON retains all extracted facts with provenance. Subagent transcript files are scored too, and a compaction with nothing checkable says so in plain words (`nothingCheckable` in `--json`).

That note appears only when no fact of any supported kind was extracted. Commands and named/edited files count as checkable observations.

Existing command execution status is preserved; additive retentionStatus describes whether its text survives in the summary.

`--fail-on-missing` exits 1 when an active user instruction is not mentioned or possibly contradicted; usage/read errors exit 2. This is a heuristic report gate, not an enforcement policy.

## How are verdicts decided?

Each fact carries its source message id, 1-based transcript line, character offset, role, identifiers, numeric values, polarity and lifecycle.

Matching checks one summary excerpt at a time using light stemming and content-word overlap.

Paths, identifiers and numeric values must also match before a fact is called kept. Windows paths are normalized; POSIX path case is preserved. Changed values or reversed prohibitions can produce a possible contradiction.

| Verdict | Meaning |
|---|---|
| kept | The selected excerpt meets the lexical threshold and exact-value checks. |
| partly kept | Some wording matches, or a required identifier/value is absent. |
| not mentioned | No sufficiently matching excerpt was found. |
| possible contradiction | Related wording appears to change a value, prohibition or exception. Review it. |
| resolved/superseded | An explicit later user statement resolved or replaced the earlier fact. |
| uncertain | The available wording or provenance does not support a firm comparison. |

Only recognizable user messages supply instructions. Assistant text, tool results, known task notifications, metadata, previous generated summaries and this tool's own preview blocks are excluded.

A short approval referring to an assistant question is retained as uncertain, not automatically restored. Role labels and wrapper recognition cannot prove that every user-role record was actually typed by a person.

Multiline fenced commands and heredocs remain one command item. Tool command observations have assistant provenance and never enter restore previews. Explicit success can resolve an earlier identical failed invocation; missing outcome metadata stays unknown. File-read inventories and generic tool error text are outside the default task view.

PostCompact records count completed compactions when present. Older transcripts fall back to compact-boundary plus summary records and disclose that source. Interrupted boundaries without a summary emit no missing-fact verdicts.

Only the `<summary>` portion is scored when wrappers are present; analysis blocks are excluded. All retention claims refer to summary text, not the complete post-compaction model context.

## What has been measured?

The independent synthetic development corpus contains five handoffs: complete, incomplete, paraphrased, contradictory and outdated. Its labels were prepared separately from the implementation. These are worker labels, not human-validated labels or a held-out benchmark.

| Literal or structural check | Result |
|---|---|
| Exactly three omitted active facts in the incomplete handoff | Exactly those three listed |
| Changed port and reversed prohibition | Both possible contradictions |
| Superseded decision and resolved task | Separate from active missing facts |
| Assistant/tool-result/task-notification decoys | No instruction promotion in these fixtures |
| Preview bound | At most 1,000 UTF-8 bytes and 12 facts, tested synthetically |
| Real planted compaction retention | Not measured; live quota gate remains open |

| Worker-assessed meaning check | Result |
|---|---|
| Expected verdict plus lifecycle across five development handoffs | 19/20 matches; 4/5 entire cases |
| Remaining mismatch | One retained owner/checklist paraphrase is called partly kept instead of kept |
| Held-out semantic accuracy | Not measured |
| Owner's 30-item spot-check | Not performed |

These small development results do not establish recall or precision on arbitrary sessions.

The author ran it on 51 real compactions from their own sessions (read-only): all 51 gave a result to check. That shows the tool reads real sessions; it does not measure how well a summary keeps facts.

Real checkpoint comparisons and planted-fact retention on real sessions remain open. CI runs the tests on Windows, macOS and Linux with Node 22 and 24.

## How do restore previews work?

`restore --preview` is the default restore behavior. It prints active user instructions, decisions and tasks that were not mentioned; `--include-partial` adds partial matches.

Possible contradictions, uncertain approvals, resolved/superseded facts, assistant text and tool output are never automatically restored.

Review the excerpts before using them.

The preview redacts common credential-shaped assignments, token prefixes, JWT-like strings, long values and private-key blocks. This is pattern-based redaction, not a guarantee against every secret.

The conservative 1,000-byte ceiling is not a measured token count. `--out <file>` explicitly writes the preview to a chosen file.

Automatic hooks are **off**: the shipped `hooks/hooks.json` has no registrations. An optional paired PostCompact capture / SessionStart restore implementation exists, but a live attempt on Claude Code 2.1.295 is blocked: both hook events precede persisted boundary identity, and SessionStart(compact) runs before PostCompact. Capture refuses safely and no state file is written.

It requires explicit `--hook --state-dir <private-directory>` configuration.

The state directory contains captured summary text and source references; do not share it.

Capture records only a completed event tied to a transcript boundary. Restore requires the same session, transcript, boundary and persisted summary, consumes the cycle once, and avoids restoring the same source fact across later compactions.

Missing/malformed/stale evidence emits nothing.

Hook errors exit 0 so a failed optional preview does not interrupt the host session. A crash after consuming state can omit a preview.

Use the preview workflow on this client; the live hook attempt did not pass. No hook or settings file is installed or edited by this CLI.

## How is the plugin run?

The skill and `/context-loss-check:what-did-compact-drop` command invoke the bundled file:

```sh
node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" report session.jsonl --against handoff.md
```

They do not fetch a registry package. Install it from the pack marketplace:

```text
/plugin marketplace add thapliyalatul19/coding-agent-devtools
/plugin install context-loss-check@coding-agent-devtools
```

## What does it read or send?

It reads selected local transcripts and optionally the handoff file. Session discovery reads project-directory metadata; `list` reads session files. It sends no telemetry or transcript content over the network and never executes commands found in the transcript.

Ordinary reports include source text and paths and may contain private information. They are not redacted diagnostic bundles. Only restore previews apply the redaction described above.

Writes require `--out` or optional hook `--state-dir`; the latter intentionally persists summary text. Fixtures and demos are entirely synthetic. Never put personal sessions into public bug reports.

## What are the limits?

This is an English lexical heuristic, with no runtime model. Paraphrases, implicit reversals, complex exceptions, unusual paths and unmarked injected user-role messages can be missed or misclassified.

Contradictions are possible contradictions, not semantic proofs. Extraction recall and matching accuracy are separate, currently unmeasured live properties.

The CLI currently loads one transcript into memory; large-file throughput has not been benchmarked. Unknown JSONL shapes and malformed lines are counted, and unsupported facts remain gaps.

Run `npm test` for synthetic regression checks and `node scripts/score-handoffs.mjs` for the development-corpus table. The latter currently exits 1 for the documented partial-versus-kept mismatch. See `docs/demo.txt` for generated synthetic CLI output.

## Known limits

Matching is an English lexical heuristic, not a semantic proof. Paraphrases and implicit reversals may be missed or misclassified; live recall and matching accuracy are unmeasured, and large-file throughput has not been benchmarked.

Installed plugin command: `/context-loss-check:what-did-compact-drop`. npm command (after npm release): `npx context-loss-check@0.1.0`.

“Nothing to check” means no checkable facts were extracted, including supported command and file observations. This is different from a session with no compaction.

## Select a chat and prepare a handoff

The plugin offers Check this chat, Switch chat or Cancel using chat IDs and first-prompt labels.
Reports identify the selected chat. Privacy reminders precede raw text and paths, including JSON/list
output on stderr. `restore <session-id> --preview` prepares a bounded editable draft without writing
or injecting it. Repeat `--source <message-id>` for selected source messages. Edit before sharing;
--out is optional. The CLI refuses an existing destination unless --force is supplied; the plugin must obtain explicit approval before that overwrite.

## Workflow guidance

Command and file observations are now checkable without user instructions. The invented fixture corpus improves from 3/5 to 4/5 usable compactions; the new observation-only fixture scores two items. All 20 pre-existing facts retained every old field value. Existing command execution lifecycle/status fields remain unchanged; additive retentionStatus and retentionMatchingExcerpt fields describe summary retention independently. Truly empty input still gets the existing note.

Manual live hooks were attempted on Claude Code 2.1.295: SessionStart(compact) precedes PostCompact, and both see zero persisted boundaries. Capture refuses the missing boundary identity and writes no state. This lifecycle is blocked on that installed client; automatic registration remains off.

Exact install routes and proof limits are in the [release report](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/launch/RC2-REPORT.md).

## Privacy

> Reports can expose conversation text and local paths. A preview does not change the transcript. Check saved handoffs for private details before sharing.

## Uninstall

Remove the Claude Code plugin from your terminal.

```sh
claude plugin uninstall context-loss-check@coding-agent-devtools
```

A manual preview saves no handoff. Delete files you explicitly saved with `--out` and any optional state you created in `--state-dir`. Leave your chat history in place.

## More tools in this pack

- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-diff-review/icon.png" width="20" height="20" alt=""> [Agent Diff Review](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-diff-review/README.md) — Review changes in VS Code and keep or undo individual edits, or inspect the diff in Claude Code.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-hooks-test/icon.png" width="20" height="20" alt=""> [Agent Hooks Test](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-hooks-test/README.md) — See why a hook missed an event and test its matcher without running the script.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-lockfile/icon.png" width="20" height="20" alt=""> [Agent Lockfile](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-lockfile/README.md) — Compare plugins, skills and MCP servers with your last reviewed configuration.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/agent-secret-scan/icon.png" width="20" height="20" alt=""> [Agent Secret Scan](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/agent-secret-scan/README.md) — Find API keys, passwords and tokens saved in your coding agent's files, and preview fixes before you commit or share them.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/codex-undo/icon.png" width="20" height="20" alt=""> [Codex Undo](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/codex-undo/README.md) — Preview which project files would change before restoring a local snapshot.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/mcp-oauth-doctor/icon.png" width="20" height="20" alt=""> [MCP OAuth Doctor](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/mcp-oauth-doctor/README.md) — Find the failing step in MCP OAuth discovery before you try to sign in.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/permission-rules-debugger/icon.png" width="20" height="20" alt=""> [Permission Rules Debugger](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/permission-rules-debugger/README.md) — See how today’s Claude Code permission rules would handle a recorded command.
- <img src="https://raw.githubusercontent.com/thapliyalatul19/coding-agent-devtools/main/launch/too-many-skills/icon.png" width="20" height="20" alt=""> [Too Many Skills](https://github.com/thapliyalatul19/coding-agent-devtools/blob/main/tools/too-many-skills/README.md) — Find skill descriptions Claude Code cannot read and preview repairs before changing files.

All nine, with demos: [Coding Agent Devtools](https://github.com/thapliyalatul19/coding-agent-devtools#readme).
