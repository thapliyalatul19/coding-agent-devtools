# agent-diff-review demand check

Date: 2026-12-18. Scope: read-only demand and overlap research for the existing Agent Diff Review claims. I read the tool's own preflight notes and README as claims only. I did not install, run tests, launch an editor, use account data, or infer user adoption.

## Grade

**PARTIAL demand.** The problem signal is strong: ten first-party issue/discussion reports across Claude Code, Codex, Cursor, and VS Code describe missing or unreliable review, accept/reject, shell-edit visibility, or rewind behavior. The product signal is incomplete: the reports are feature requests and bug reports, native review surfaces are already shipping and changing, and there is no evidence here of install conversion, recurring usage, willingness to use a separate extension, or demand from users outside issue threads. Issue reactions and comment counts are visible interest signals, not adoption.

## Ten linked primary pain reports

| # | Primary report | Observed pain | Fit to Agent Diff Review | Public signal visible on the page |
|---|---|---|---|---|
| 1 | [Claude Code #33932: VS Code diff review UI](https://github.com/anthropics/claude-code/issues/33932) | Claude Code changes in the VS Code extension require leaving the chat for Source Control or `git diff`; the request is a file list, inline diff, per-change/per-file accept or reject, and bulk actions. | Direct fit for the cross-agent IDE review surface and hunk/file controls. | 239 thumbs-up, 55 hearts, 27 eyes, plus other reactions were visible when read. |
| 2 | [Claude Code #87575: `/rewind` fails on Bash-edited files](https://github.com/anthropics/claude-code/issues/87575) | Auto mode steers edits through Bash, so checkpoint tracking misses them; `/rewind` reports success while files and new files remain changed. | Direct fit for snapshotting shell/script writes before a turn and showing the remaining change. | Detailed reproduction with multi-file edits and `git status`; report is marked with a reproduction. |
| 3 | [Claude Code #6808: declining an edit clears the proposed patch](https://github.com/anthropics/claude-code/issues/6808) | Choosing “No, and tell Claude what to do differently” replaces the visible patch with “No changes,” making line-level feedback and comparison harder. | Fit for preserving a reviewable change artifact and keeping the diff available while a user decides. | Reproducible terminal UX regression; closed as not planned. |
| 4 | [Codex #2998: IDE-integrated diff / approval](https://github.com/openai/codex/issues/2998) | Codex has red/green approval in the terminal, but the request is an IDE diff with approve/reject and a decision sent back to Codex. | Direct fit for terminal-agent-to-IDE review. It is the clearest separate-extension demand signal found. | 247 thumbs-up and 30 thumbs-up on a JetBrains follow-up were visible. |
| 5 | [Codex Discussion #9618: `/rewind` or `/revert`](https://github.com/openai/codex/discussions/9618) | The author says a rewind/revert feature is needed; an OpenAI contributor says an experimental `/undo` was removed and asks users to upvote the request. | Fit for persistent turn snapshots and undo independent of committing after every prompt. | 25 comments and 36 replies were visible; the thread also records disagreement about whether Git/Codex self-reversal is enough. |
| 6 | [Codex #3567: Undo does not work](https://github.com/openai/codex/issues/3567) | The VS Code diff says “Changes reverted” while the file still contains the updated content on Windows. | Fit for a local snapshot-backed restore path with an inspectable result instead of trusting a UI notification. | 30 thumbs-up were visible; the report includes repeated attempts and a Windows environment. |
| 7 | [Codex #36839: Diff review crashes on missing artifacts](https://github.com/openai/codex/issues/36839) | Codex Diff can fail to load and crash its diff webview after a missing internal artifact, especially in multi-root or reused-thread situations. | Fit for a local, project-keyed baseline store that does not depend on a fragile session artifact, while still requiring its own reliability proof. | Reproduction covers multi-root and single-folder paths; the report is open and labeled code review/extension. |
| 8 | [Cursor forum #162348: terminal/script edits absent from inline review](https://forum.cursor.com/t/agent-edits-made-via-the-terminal-script-shell-writes-dont-appear-in-the-inline-edit-review-ui/162348) | Python/shell writes are real on disk and visible in Source Control, but not in Cursor’s inline accept/reject review; the author says reviewability depends on how the edit was made. | Direct fit for snapshotting shell edits and presenting them with edits from native agent tools. | First-party Cursor forum report with reproduction, expected/actual behavior, impact, and a snapshot-before/after suggestion. |
| 9 | [Cursor forum #174469: bring back the per-change review tool](https://forum.cursor.com/t/bring-back-the-review-tool-from-earlier-cursor-ide-versions/174469) | A user wants the earlier section/file Keep/Undo flow; Cursor replies that the Editor has per-change controls but the Agents Window currently has a Git-style diff with file-level discard. | Fit for a consistent per-hunk review surface across agent windows and terminal agents. | First-party product response confirms the surface split; it is also evidence of direct overlap from a native alternative. |
| 10 | [Cursor forum #152581: Agent mode applies changes without review](https://forum.cursor.com/t/agent-mode-no-longer-shows-review-accept-interface-and-applies-file-changes-automatically-after-recent-update/152581) | After an update, the user reports that changes were applied without the prior review UI or Accept/Reject controls and asks for explicit file-level and bulk approval. | Fit for a review boundary that remains available when an agent applies edits automatically. | First-party forum report with Windows reproduction details; current fix status was not inferred from the report. |

The reports cluster around recurring pain rather than ten independent product categories:

- Granular accept/reject or full diff in the IDE: #33932, #2998, #174469, #152581.
- Shell/script edits missing from review or rewind: #87575, #87971-related behavior, and #162348.
- Restore/undo trust and correctness: #87575, #9618, #3567, and #36839.
- Preserving a review artifact for feedback: #6808 and #33932.

Those counts overlap. They do not represent ten customer segments or ten adopters.

## Three closest alternatives and actual overlap

### 1. VS Code’s built-in agent review and Changes view

The current [VS Code review guide](https://code.visualstudio.com/docs/agents/run/review-code-edits) says Copilot-harness edits can be kept or undone in a working set, while Claude or Codex harness sessions are reviewed by comparing diffs. It also states that edits from terminal commands, scripts, and other untracked tools do not appear in the working set and must be reviewed separately through Source Control. The official [VS Code release notes](https://code.visualstudio.com/updates/v1_144/) likewise say terminal-command changes do not appear in the working set.

Overlap is high for the file list, diff editor, reviewed state, and Keep/Undo controls. The proposed wedge is a prompt/turn baseline that captures terminal writes for Claude Code and Codex and exposes the same per-file/per-hunk decision model across those harnesses. VS Code already covers much of the UI, so a separate extension must prove that cross-agent shell coverage and baseline semantics are worth an additional install.

### 2. Claude Code’s `/diff` and `/rewind`

The current [Claude checkpointing docs](https://code.claude.com/docs/en/checkpointing) document `/rewind` and explain that file-editing tools are tracked while a file changed only by Bash remains outside checkpoint restore. The current [interactive-mode docs](https://code.claude.com/docs/en/interactive-mode) document `/diff`: it shows the working tree and turn views, but a shell-command change appears only in the `Current` working-tree view. Claude’s [hooks reference](https://code.claude.com/docs/en/hooks) documents `UserPromptSubmit`, `PreToolUse`, and `FileChanged`, which are relevant native integration points.

Overlap is high for terminal diff/restore and prompt-scoped history. The proposed wedge is an external, agent-independent snapshot that includes shell changes even when Claude’s own checkpoint does not, plus IDE Keep/Undo at file and hunk granularity. Claude’s native `/diff` and `/rewind` are a direct threat because they are already installed and are improving; the extension cannot rely on the old “Claude has no diff” claim.

### 3. Cursor’s Editor Review, Agents Window Changes, and Checkpoints

Cursor’s [official changelog](https://cursor.com/changelog/0-49) documents a built-in Review changes diff after an agent message, and its [agent best-practices guide](https://cursor.com/blog/agent-best-practices) tells users to inspect diffs and use review workflows. Cursor’s first-party forum response in [#174469](https://forum.cursor.com/t/bring-back-the-review-tool-from-earlier-cursor-ide-versions/174469) says the Editor has per-change Keep/Undo while the Agents Window is Git-style and file-level. [#162348](https://forum.cursor.com/t/agent-edits-made-via-the-terminal-script-shell-writes-dont-appear-in-the-inline-edit-review-ui/162348) records the remaining shell/script tracking gap.

Overlap is high for inline review, file review, and checkpoint restore. The proposed wedge is a common snapshot layer for terminal Claude/Codex sessions, with a stable view in VS Code/Cursor/VSCodium and CLI. Cursor already has a polished user-facing review path, so the product must win on agent-agnostic shell coverage and turn history rather than on generic diff rendering.

Codex’s own current surface is also relevant even though it is not counted as one of the three alternatives: the official [Codex review guide](https://developers.openai.com/codex/app/review) says the review pane reflects the Git repository, including Codex edits, user edits, and other uncommitted changes, with scopes such as uncommitted, staged, branch, commit, and last turn. The official [Codex CLI guide](https://developers.openai.com/codex/cli) advertises `/review` for local changes without modifying the working tree. Agent Diff Review therefore needs a clear distinction from Git-based review: it should be about prompt-scoped, shell-inclusive snapshots and selective restore, not another generic Git diff viewer.

## What the proposed tool claims to add

Based on the local README and preflight, the intended differentiators are:

1. One review surface for Claude Code, Codex, and manual baselines in VS Code/Cursor/VSCodium, with a CLI fallback.
2. A baseline at prompt/turn boundaries, so shell commands, scripts, file tools, created files, and deleted files are compared as one change set.
3. Per-file and per-hunk Keep/Undo backed by snapshots outside the Git repository, with a review baseline that can span prompts.
4. Optional review comments and terminal feedback. The preflight already records this as a 0.1.0 scope trim; it should not be used as a current differentiator until implemented and tested.

The first three are a plausible wedge, but they remain source-level claims. The preflight records no live VS Code, Cursor, VSCodium, Claude hook, Codex hook, packaging, or screenshot run. No useful-effect claim follows from the README or the ten reports alone.

## Current official packaging/testing and module guidance

These findings were directly encountered while checking the VS Code route:

- [VS Code publishing guidance](https://code.visualstudio.com/api/working-with-extensions/publishing-extension) says `vsce package` creates an installable `.vsix`, which can then be installed locally to test an extension. It also requires non-SVG images for the icon and README/CHANGELOG marketplace content, and recommends a 128x128-or-larger PNG icon.
- [VS Code extension testing guidance](https://code.visualstudio.com/api/working-with-extensions/testing-extension) runs tests in an Extension Development Host with the full VS Code API; [CI guidance](https://code.visualstudio.com/api/working-with-extensions/continuous-integration) points to `@vscode/test-electron` for Windows, macOS, and Linux integration tests.
- The current [VS Code 1.100 release notes](https://code.visualstudio.com/updates/v1_100/) say the NodeJS extension host supports JavaScript modules when `package.json` has `"type": "module"`. The [bundling guidance](https://code.visualstudio.com/api/working-with-extensions/bundling-extension) still shows a CommonJS esbuild target for a typical Node extension. Therefore the existing Diff Review package is currently CJS, but an ESM migration is technically supported by current VS Code; either choice needs a real Extension Development Host and packaged `.vsix` check. This updates the older README claim that the extension host simply requires CommonJS.

## Recommended next decision boundary

Keep the demand status at **PARTIAL** until one of these is evidenced:

- a live packaged run showing shell edits, multi-file changes, per-hunk Keep/Undo, and restore behavior in a supported editor;
- a focused comparison showing the same workflow against VS Code, Claude Code, Cursor, and Codex native surfaces;
- a small user validation set or measured installs/retention showing that the cross-agent shell-inclusive workflow is worth a separate extension.

The existing reports justify finishing a bounded prototype and validating the wedge. They do not decide whether Agent Diff Review should remain a separate extension or be folded into the author's other extensions; that choice remains with the author.

## Sources checked

Official product documentation: [VS Code review](https://code.visualstudio.com/docs/agents/run/review-code-edits), [VS Code packaging](https://code.visualstudio.com/api/working-with-extensions/publishing-extension), [VS Code testing](https://code.visualstudio.com/api/working-with-extensions/testing-extension), [VS Code ESM support](https://code.visualstudio.com/updates/v1_100/), [Cursor changelog](https://cursor.com/changelog/0-49), [Cursor agent best practices](https://cursor.com/blog/agent-best-practices), [Claude checkpointing](https://code.claude.com/docs/en/checkpointing), [Claude interactive mode](https://code.claude.com/docs/en/interactive-mode), [Claude hooks](https://code.claude.com/docs/en/hooks), [Codex review](https://developers.openai.com/codex/app/review), [Codex CLI](https://developers.openai.com/codex/cli), and [Codex hooks](https://learn.chatgpt.com/docs/hooks).

Primary reports are linked inline in the ten-report table above. They are treated as evidence of reported pain, not as proof of active users or market size.
