# Demand check: Too Many Skills

Date: 2026-12-19

## Decision

**Pain signal present; product adoption unproven.** Public discussions and issue reports show people asking how to
manage skill-list context, noticing descriptions omitted from large catalogs, or trying to reduce context overhead.
This supports the problem area, not the effectiveness or adoption of this particular tool.

## Scope and method

Ten public report pages and three alternative product pages were fetched on 2026-12-19. The sources include firsthand
community threads and issue reports. Community posts are anecdotal, several mix skills with commands or MCP tools, and
some threads disagree about how large the practical cost is. The reports are not a prevalence study.

## Public pain reports

| # | Source | Reported pain | Fit and limit |
|---:|---|---|---|
| 1 | [Practical limit to the number of skills](https://www.reddit.com/r/claudeskills/comments/1yi9dxk/whats_the_practical_limit_to_the_number_of_skills/) | A user asks when a growing skill catalog starts to cost context; a commenter says descriptions consume context while the model may rarely invoke the skills. | Direct concern about catalog overhead; discussion is anecdotal. |
| 2 | [Can Claude Code have too many skills?](https://www.reddit.com/r/ClaudeAI/comments/1uhzgtm/noob_question_can_claude_code_have_too_many_skills/) | The discussion describes skill descriptions as session-start overhead and recommends pruning unneeded skills to keep context available. | Direct concern, with advice rather than measured results. |
| 3 | [Power users discussing custom skills](https://www.reddit.com/r/claudeskills/comments/1we3ktn/claude_code_power_users_what_custom_skills_are/) | A user asks how others manage context bloat from multiple skills and tools. Replies describe metadata remaining in context and using context inspection or workflow files. | Direct question about multi-skill overhead; replies also discuss MCPs. |
| 4 | [Skill listings repeating and triggering compaction](https://www.reddit.com/r/ClaudeAI/comments/1x7bmbb/skills_list_constantly_repeating_throughout/) | A user reports the skills list repeating in a conversation and consuming context, with a related support report. | Adjacent loader/repetition issue rather than ordinary catalog size. |
| 5 | [Saving context with on-demand skill and MCP loading](https://www.reddit.com/r/ClaudeCode/comments/1qbdcab/saving_on_context_load_as_many_skills_and_mcps_as/) | A user describes building a coordinator because a large MCP/tool setup seemed to consume too much context. | Adjacent evidence for selective loading; the post combines skills and MCP tools. |
| 6 | [Discussion of popular coding-agent skill packs](https://www.reddit.com/r/ClaudeAI/comments/1ynarf6/we_tested_6_of_the_most_popular_codingagent/) | The thread includes users describing accumulated generic skills as context bloat and reporting that removing them improved their workflow. | Mixed discussion about usefulness and context; it does not isolate listing-token effects. |
| 7 | [Session-start skill descriptions silently truncated, issue 81081](https://github.com/anthropics/claude-code/issues/81081) | A user reports that a large project and personal skill catalog caused many descriptions to arrive name-only; maintainers reproduced budget-driven truncation. | Direct evidence that a large catalog can affect skill discovery. |
| 8 | [Skill listing truncated by context budget, issue 68135](https://github.com/anthropics/claude-code/issues/68135) | A user reports many skill descriptions dropped from the listing; later comments describe silent truncation in another setup. | Direct report of missing skill descriptions; behavior depends on client version and settings. |
| 9 | [Skills context overflow, issue 11045](https://github.com/anthropics/claude-code/issues/11045) | A report describes a large scientific plugin where many installed skills became undiscoverable after the listing budget was reached. | Direct large-catalog discovery failure; it is a product issue report, not a tool evaluation. |
| 10 | [Commands loaded as skills and consuming context, issue 14851](https://github.com/anthropics/claude-code/issues/14851) | A user reports context growth after commands were represented as skills, and difficulty determining what was loaded. | Related catalog and observability pain; commands are part of the reported setup. |

## Three nearest alternatives

| Alternative | What it provides | Boundary relative to this tool |
|---|---|---|
| [Claude Code skill listing controls](https://code.claude.com/docs/en/skills) | Built-in `/skill-doctor` shows skill context cost and usage; `skillOverrides` can leave a skill name-only or hide it. | It is the native control this tool helps operate. It does not provide this tool's broken-description repair, local router hint, or apply/undo record. |
| [hussi9/skill-router](https://github.com/hussi9/skill-router) | A hook-driven, usage-aware skill router with ranking, optional model tie-breaks, route cards, and a local dashboard. | It emphasizes task routing and process sequencing. Too Many Skills focuses on scanning and changing the skill listing, with a simpler advisory hint. |
| [luxurylifestyleco/skill-router](https://github.com/luxurylifestyleco/skill-router) | A deterministic, cross-platform routing layer that keeps the full catalog off the request and selects primary and supporting skills. | It routes requests before the main model. Too Many Skills uses Claude Code's own name-only setting and also checks and repairs local skill metadata. |

## Truthful differentiation

The tool's distinct job is to inspect local skill metadata, surface broken or oversized descriptions, apply selected
name-only settings with backups, and suggest a trimmed skill when a prompt appears to match. The official client
already supplies listing controls, and other routers address request-time selection. This tool does not force skill
use, and its current public benchmark does not establish a token-saving or accuracy improvement.

## Demand conclusion and open gap

The sources establish a real, recurring concern around large skill catalogs, omitted descriptions, and context
management. They do not establish how common the problem is, willingness to adopt a separate tool, or whether this
implementation improves outcomes. The public benchmark remains blocked pending a permitted run with its required
inputs and model access.
