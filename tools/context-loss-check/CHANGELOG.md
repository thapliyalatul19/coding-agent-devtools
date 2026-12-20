# Changelog

## RC2 final engineering

Command and file observations are now checkable without user instructions. The invented fixture corpus improves from 3/5 to 4/5 usable compactions; the new observation-only fixture scores two items. All 20 pre-existing facts retained every old field value. Existing command execution lifecycle/status fields remain unchanged; additive retentionStatus and retentionMatchingExcerpt fields describe summary retention independently. Truly empty input still gets the existing note. Manual live hooks were attempted on Claude Code 2.1.295: SessionStart(compact) precedes PostCompact, and both see zero persisted boundaries. Capture refuses the missing boundary identity and writes no state. This lifecycle is blocked on that installed client; automatic registration remains off.

Runtime versions are unchanged; no publication is implied.

## 0.1.0

- Compare a compaction summary or handoff with source messages and show matched excerpts.
- Report possible missing facts and contradictions with source-message provenance.
- Create redacted restore previews only when requested; transcript commands are never executed.
- Automatic hook registration is off by default, and matching remains an English lexical heuristic.
