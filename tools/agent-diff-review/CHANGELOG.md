# Changelog

## RC2 final engineering

Available comparisons auto-open once per window; explicit Open and Cancel-first deletion warnings remain. The final release artifact is agent-diff-review-0.1.0-rc2-final.vsix. Packaging and the clean-profile installed Keep/Undo walk run after this documentation commit, as required by the release order. The final engineering hand-back supplies the observed result, exact source/docs commit, artifact SHA256 and installed-byte comparison. This documentation snapshot does not fabricate that post-commit result.

Runtime versions are unchanged; no publication is implied.

## 0.1.0

- Open available comparisons on visiting Agent Changes; reuse existing snapshots.
- Offer a clickable first baseline and a shortcut to the hunk-action setting.
- Name new files before deletion, offer Cancel first and explain that deleted new files cannot be recovered by this tool.

- Review file and hunk changes in VS Code against saved baselines, with explicit Keep and Undo actions.
- Read shared Codex Undo snapshots and choose an older retained baseline.
- Use the bundled CLI to inspect status, diffs, baselines and the shared store.
- Capture depends on supported hook events; comments and terminal sending are outside this version.
