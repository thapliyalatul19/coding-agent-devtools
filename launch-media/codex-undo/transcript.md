[0:00] $ node dist/cli.js status --cwd project --store store --no-color
[0:02] codex-undo 0.1.0
[0:02]   project    C:\demo\codex-undo\project
[0:02]   store      C:\demo\codex-undo\store\1327db88f6f5540d  (1 KB, 0 stored copies)
[0:02]   snapshots  0, 0 turn starts
[0:02]   capture    not observed here yet; take a snapshot or install capture hooks
[0:02]   rollback   unavailable: no saved snapshot yet
[0:02]   codex      hooks not installed (C:\demo\codex-home\hooks.json)
[0:02]   claude     install the plugin: /plugin install codex-undo@coding-agent-devtools
[0:04] $ node dist/cli.js snapshot --cwd project --store store --label invented-baseline --no-color
[0:07] Saved snapshot #1: 1 file, 1 changed since the previous one.
[0:08] $ node hand-edit.mjs
[0:09] hand edit: changed example.txt, created new.txt
[0:10] $ node dist/cli.js status --cwd project --store store --no-color
[0:12] codex-undo 0.1.0
[0:12]   project    C:\demo\codex-undo\project
[0:12]   store      C:\demo\codex-undo\store\1327db88f6f5540d  (1 KB, 1 stored copy)
[0:12]   snapshots  1, 0 turn starts
[0:12]   latest     #1 at 2026-12-20 06:21:30 +00:00 (manual, invented-baseline)
[0:12]   capture    not observed here yet; take a snapshot or install capture hooks
[0:12]   since then +1 ~1 -0
[0:12]   codex      hooks not installed (C:\demo\codex-home\hooks.json)
[0:12]   claude     install the plugin: /plugin install codex-undo@coding-agent-devtools
[0:13] $ node dist/cli.js undo --dry-run --cwd project --store store --no-color
[0:16] Gitignored files (including ignored .env files) are outside snapshots and remain unchanged.
[0:16] codex-undo 0.1.0
[0:16]   project    C:\demo\codex-undo\project
[0:16]   store      C:\demo\codex-undo\store\1327db88f6f5540d  (1 KB, 1 stored copy)
[0:16]   snapshots  1, 0 turn starts
[0:16]   latest     #1 at 2026-12-20 06:21:30 +00:00 (manual, invented-baseline)
[0:16]   capture    not observed here yet; take a snapshot or install capture hooks
[0:16]   since then +1 ~1 -0
[0:16]   codex      hooks not installed (C:\demo\codex-home\hooks.json)
[0:16]   claude     install the plugin: /plugin install codex-undo@coding-agent-devtools
[0:16] Undo the last 1 snapshot: back to #1 (06:21:30, manual, invented-baseline)
[0:16]   remove    new.txt
[0:16]   restore   example.txt
[0:16] 1 file put back, 1 removed (created after the snapshot).
[0:16] This also rolls back your edits since the snapshot. Copy anything you want to keep first
[0:16] Dry run: nothing changed.
[0:17] $ node check.mjs hash
[0:18] example.txt sha256 9dbff025d26d8f79
[0:18] new.txt sha256 9d3d801a5f712131
[0:19] $ node dist/cli.js undo --cwd project --store store --no-color
[0:21] Gitignored files (including ignored .env files) are outside snapshots and remain unchanged.
[0:21] codex-undo 0.1.0
[0:21]   project    C:\demo\codex-undo\project
[0:21]   store      C:\demo\codex-undo\store\1327db88f6f5540d  (1 KB, 1 stored copy)
[0:21]   snapshots  1, 0 turn starts
[0:21]   latest     #1 at 2026-12-20 06:21:30 +00:00 (manual, invented-baseline)
[0:21]   capture    not observed here yet; take a snapshot or install capture hooks
[0:21]   since then +1 ~1 -0
[0:21]   codex      hooks not installed (C:\demo\codex-home\hooks.json)
[0:21]   claude     install the plugin: /plugin install codex-undo@coding-agent-devtools
[0:21] Undo the last 1 snapshot: back to #1 (06:21:30, manual, invented-baseline)
[0:21]   remove    new.txt
[0:21]   restore   example.txt
[0:21] 1 file put back, 1 removed (created after the snapshot).
[0:21] This also rolls back your edits since the snapshot. Copy anything you want to keep first
[0:21] Apply these changes? [y/N] n
[0:22] Cancelled; nothing changed.
[0:24] $ node check.mjs verify 9dbff025d26d8f79
[0:25] example.txt sha256 9dbff025d26d8f79, expected 9dbff025d26d8f79
[0:25] bytes unchanged: nothing was touched
[0:26] $ node dist/cli.js undo --yes --cwd project --store store --no-color
[0:29] Gitignored files (including ignored .env files) are outside snapshots and remain unchanged.
[0:29] codex-undo 0.1.0
[0:29]   project    C:\demo\codex-undo\project
[0:29]   store      C:\demo\codex-undo\store\1327db88f6f5540d  (1 KB, 1 stored copy)
[0:29]   snapshots  1, 0 turn starts
[0:29]   latest     #1 at 2026-12-20 06:21:30 +00:00 (manual, invented-baseline)
[0:29]   capture    not observed here yet; take a snapshot or install capture hooks
[0:29]   since then +1 ~1 -0
[0:29]   codex      hooks not installed (C:\demo\codex-home\hooks.json)
[0:29]   claude     install the plugin: /plugin install codex-undo@coding-agent-devtools
[0:29] Undo the last 1 snapshot: back to #1 (06:21:30, manual, invented-baseline)
[0:29]   remove    new.txt
[0:29]   restore   example.txt
[0:29] 1 file put back, 1 removed (created after the snapshot).
[0:29] This also rolls back your edits since the snapshot. Copy anything you want to keep first
[0:29] Done. 2 changes applied. The state before this was saved as #2: codex-undo redo puts it back.
[0:30] $ node dist/cli.js redo --dry-run --cwd project --store store --no-color
[0:32] Gitignored files (including ignored .env files) are outside snapshots and remain unchanged.
[0:32] Redo: back to #2 (06:21:33, before undo to #1)
[0:32]   restore   example.txt
[0:32]   recreate  new.txt
[0:32] 1 file put back, 1 recreated.
[0:32] This also rolls back your edits since the snapshot. Copy anything you want to keep first
[0:32] Dry run: nothing changed.
[0:33] $ node dist/cli.js redo --yes --cwd project --store store --no-color
[0:36] Gitignored files (including ignored .env files) are outside snapshots and remain unchanged.
[0:36] Redo: back to #2 (06:21:33, before undo to #1)
[0:36]   restore   example.txt
[0:36]   recreate  new.txt
[0:36] 1 file put back, 1 recreated.
[0:36] This also rolls back your edits since the snapshot. Copy anything you want to keep first
[0:36] Done. 2 changes applied. The state before this was saved as #3: codex-undo redo puts it back.
[0:37] $ node check.mjs final
[0:38] example.txt: later hand edit
[0:38] new.txt: second invented file
[0:38] both files match the hand-edited state
