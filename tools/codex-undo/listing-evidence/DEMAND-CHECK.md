# Demand check: Codex Undo

Date: 2026-12-18

## Decision

**PARTIAL.** Independent primary reports establish a real problem around recovering agent-created file changes. They do not establish that users will adopt this particular external hook and snapshot store, or that it is superior to the native and source-control options. The release bar's demand evidence is present as a pain signal, with an implementation-specific adoption gap that must remain visible.

The evidence set contains ten distinct reporters. Seven reports are from Codex users and three are from Claude Code users reporting adjacent checkpoint failures. Reactions and comments are not counted as additional users.

## Scope and method

Read-only sources and local artifacts checked:

- The tool's own README (read as claims only).
- The tool's internal hardening notes.
- The author's internal release checklist (item 8, demand evidence).
- Public primary reports linked below, retrieved 2026-12-18.

No source, configuration, user data, installation, live hook, credential, or publication operation was performed.

## What the candidate claims to do

The README describes a local compressed and deduplicated snapshot store with `snapshot`, `list`, `diff`, `undo`, `redo`, `restore`, `status`, and `prune`. Its hooks can snapshot before supported Codex and Claude Code tool/turn events, including shell-command file changes when the hook is active. It is separate from Git, restores files rather than conversations or remote state, and requires explicit confirmation or `--yes` before file mutation.

The README also states material boundaries: Gitignored files, dependency directories, Git metadata, symlinks, and size-excluded files are not backed up; databases, credentials, remote services, and background changes are outside the restore claim. The hardening notes say the candidate retained the ignored-file exclusion with a loud notice, added retention limits and redo safety, and removed registry fetching from installed hooks. It records 50 Windows tests passing with two explicit platform skips and a successful scratch snapshot/diff/undo/redo run, while cross-platform suites, live client hook firing/trust, independent final checks, and this demand check remained open. Those local test claims are not used as market-demand evidence.

## Current native scope verified

The current OpenAI Codex CLI documentation tells users to create Git checkpoints before and after a task so they can revert changes: [Codex CLI overview](https://learn.chatgpt.com/docs/codex/cli). The current official command reference lists `/diff`, `/fork`, `/resume`, and related session commands but does not list `/undo` or `/rewind`: [Codex developer commands](https://learn.chatgpt.com/docs/developer-commands) and [Codex CLI command reference](https://learn.chatgpt.com/docs/cli/reference). This is a documentation-bounded statement about the current documented CLI surface.

The current ChatGPT desktop documentation describes a different, Git-backed review surface: the review pane can show the current Git state or a “Last turn” view, and can stage or revert whole files, hunks, or the entire diff. That is a native review/revert control, but the documentation does not describe it as a persistent per-turn snapshot store or as the CLI `/undo`/`/rewind` command. The desktop app's generic undo shortcut is documented separately as an app-action shortcut, so it is not counted here as workspace rollback: [Codex troubleshooting](https://learn.chatgpt.com/docs/reference/troubleshooting), [Codex desktop commands](https://learn.chatgpt.com/docs/reference/commands), and [Codex code review](https://learn.chatgpt.com/docs/code-review). The native scope therefore differs by surface: CLI guidance is Git checkpoints; desktop has Git-state review/revert; neither official reference establishes a cross-client shell-change snapshot history. This distinction avoids treating the CLI documentation as evidence about every Codex IDE or desktop surface.

The current Claude Code checkpoint documentation says `/rewind` (alias `/undo`) restores tracked file changes and optionally conversation state. It tracks Claude's file-editing tools, retains the 100 most recent checkpoints by default, and has a default retention sweep of about 30 days. A file changed only by Bash is not tracked, most subagent edits are not restored, external changes can be overwritten, and symlinked or hard-linked paths are skipped: [Claude Code checkpointing](https://code.claude.com/docs/en/checkpointing). Claude's general documentation also states that remote effects such as databases, APIs, and deployments cannot be checkpointed: [How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works).

## Ten independent primary pain reports

| # | Reporter and primary report | What was actually reported | Relation to this candidate |
|---:|---|---|---|
| 1 | OpenAI Codex issue [#67953](https://github.com/openai/codex/issues/67953), 2026-12-14 | Requested undo of one turn's edits, deletions, and creations while preserving later work and avoiding a broad Git command. | Direct Codex demand for turn-scoped file snapshots and safe partial reporting. |
| 2 | OpenAI Codex discussion [#9618](https://github.com/openai/codex/discussions/9618), 2026-01-21 | Said a `/rewind` or `/revert` feature was needed and that committing every change was too costly. OpenAI's maintainer replied that an experimental `/undo` had been removed after low use and design problems. | Direct demand, with a material counter-signal against assuming broad adoption. |
| 3 | OpenAI Codex discussion [#9642](https://github.com/openai/codex/discussions/9642), 2026-01-22 | Reported that clicking Undo did not return a changed file to its original contents. | Direct report of failed native recovery. |
| 4 | OpenAI Codex issue [#9774](https://github.com/openai/codex/issues/9774), 2026-01-23 | Reported that “undo” could blindly check out files from Git and erase hours or hundreds of prompts; expected only the last change to be undone. | Direct demand for a separate, precise snapshot history rather than a HEAD restore. |
| 5 | OpenAI Developer Community [restore-to-pre-prompt](https://community.openai.com/t/add-a-restore-to-pre-prompt-state-feature-in-codex-for-vscode/1378856), 2026-04-12 | Reported that Git was heavy and broke quick iteration; requested a pre-prompt workspace snapshot. OpenAI Support called the friction real and said the feature was not supported there at the time. | Direct Codex/VS Code demand for low-friction workspace restore. |
| 6 | OpenAI Developer Community [missing undo/review](https://community.openai.com/t/undo-and-review-buttons-missing-from-codex-extension-for-vscode/1382246), 2026-06-01 | Said Undo and Review had been part of the workflow for inspecting changes before commit and that their removal was a serious downgrade. | Direct Codex extension workflow pain around review and rollback. |
| 7 | OpenAI Developer Community [unable to revert](https://community.openai.com/t/unable-to-revert-changes-in-vs-code-codex-extension/1382706), 2026-06-05 | Reported that Revert Changes skipped files, left them modified, and offered no clear reason; expected all Codex changes to return to their prior state. | Direct report of partial native restore failure and need for visible skipped-path evidence. |
| 8 | Claude Code issue [#87575](https://github.com/anthropics/claude-code/issues/87575), 2026-08-18 | Reproduced auto-mode Bash and Python/sed writes that `/rewind` silently left on disk, including new files, while the user believed the change was undone. | Adjacent agent pain that maps directly to this candidate's hook-before-shell coverage. |
| 9 | Claude Code issue [#86324](https://github.com/anthropics/claude-code/issues/86324), 2026-08-13 | Reported that rewind restored files but left conversation context describing reverted code, causing confident stale answers and follow-on work. | Adjacent evidence that file restore and conversation state are separate problems; this candidate explicitly does not restore conversations. |
| 10 | Claude Code issue [#101188](https://github.com/anthropics/claude-code/issues/101188), 2026-10-11 | Reported a failed Windows rewind that nevertheless overwrote about 20 hours of files and deleted newly created files, without rewinding the conversation. | Adjacent high-severity restore failure; supports the need for preview, recovery safety, and truthful partial outcomes. |

These are reports of pain, not proof that every requested behavior is correct or reproducible in the latest client. The Claude reports are especially useful for defining the gap, while the seven Codex reports are the stronger evidence for a Codex-specific recovery need.

## Three nearest alternatives

| Alternative | What it provides | Boundary relative to Codex Undo |
|---|---|---|
| [Git restore and stash](https://git-scm.com/docs/git-restore), [Git stash](https://git-scm.com/docs/git-stash) | Mature, inspectable recovery for tracked working-tree/index state; stash can save local modifications and later apply them. | It is manual and Git-state-oriented. It does not automatically capture each agent tool/turn, attribute a change to a supported agent event, or create a separate local redo path for shell-induced edits. Git itself also requires deliberate handling of untracked and ignored files. |
| [Claude Code `/rewind`](https://code.claude.com/docs/en/checkpointing) | Native prompt checkpoints with code-only, conversation-only, or combined restore. | It is native to Claude Code and convenient, but its documented limits exclude files changed only by Bash, most subagent-only edits, symlinks/hard links, and remote effects. It also includes conversation semantics that Codex Undo does not attempt. |
| [OpenCode snapshots](https://opencode.ai/docs/snapshots) | Native `/undo` and `/redo` for recent conversation and attributed file changes, with a staged rollback and per-step snapshots. | It requires a Git worktree for filesystem snapshots, captures only the active directory and eligible files, excludes ignored files and large untracked files, and does not reverse shell, database, process, or remote side effects. It is tied to OpenCode's session rather than a cross-client Codex/Claude hook. |

## Truthful differentiation

The candidate's plausible differentiator is a client-independent local store that can observe supported Codex and Claude Code tool/turn events, capture shell-command file effects when the hook is firing, expose a dry-run path list, and retain a redo safety point. That is a narrower and more defensible claim than “undo all agent work.” The candidate does not cover conversations, remote systems, databases, background writes after capture, ignored files, symlinks, or excluded-size paths. It must not be marketed as a backup or as protection against data loss outside those boundaries.

The evidence does not support a superiority claim. Native Claude and OpenCode already provide convenient prompt-linked restore for their covered files, Git is the established recovery substrate, and one OpenAI maintainer explicitly reported that Codex's prior experimental `/undo` had low use and design problems. The candidate's cross-client shell coverage and separate store are a product hypothesis, not an observed adoption advantage.

## Demand conclusion and open gap

There is credible broad pain: seven distinct Codex reporters asked for, lost, or could not reliably use file rollback, and three distinct Claude reporters exposed gaps in native checkpoint coverage or safety. The most actionable pain themes are exact turn boundaries, created/deleted files, shell edits, skipped-file visibility, preserving unrelated work, and a safe redo or pre-restore state.

The implementation-specific demand remains unproven. The source set contains feature requests and incident reports, but no willingness-to-install, repeat-use, download, retention, or buyer evidence for this external plugin. The low-use history of Codex's experimental `/undo` is a direct counterweight. Treat this report as satisfying the “ten linked pain reports plus alternatives” research requirement while leaving adoption and release-worthiness as an explicit follow-up gate.

## Local evidence status

The author's internal notes record a real scratch run with correct snapshot/diff/undo/redo behavior and 50 passing Windows tests with two explicit platform skips. It also records unresolved release gates: independent current full-suite evidence, Node 22/24 and macOS/Linux runs, live client hook firing/trust, and independent final review. Those are separate from this demand check and are not upgraded by this report.
