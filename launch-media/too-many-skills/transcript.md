[0:00] $ python too-many-skills/too-many-skills.py --config-dir config --project project tune --preview
[0:04] Skills found: 40
[0:04] Tokens your skills' list costs per request (estimate from text length): about 2942
[0:04] Broken skills (Claude Code cannot read their description): 2
[0:04] Never used in the last 30 days: unknown (no usage history found)
[0:04] Tokens a safe + medium apply would save per request (estimate): about 1528
[0:04] Report preview — nothing applied; no model calls:
[0:04]   [safe] beehive-inspection-log: quote the description — Claude Code cannot read this skill's description, so the model cannot see what it is for.
[0:04]   [safe] kiln-firing-scheduler: quote the description — Claude Code cannot read this skill's description, so the model cannot see what it is for.
[0:04]   [medium] canal-lock-scheduler: list by name only — 368 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:04]   [medium] glacier-photo-captioner: list by name only — 1751 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:04]   [medium] quilt-pattern-calculator: list by name only — 1725 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:04]   [medium] seed-catalog-indexer: list by name only — 1719 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:04]   [medium] sourdough-hydration-calc: list by name only — 353 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:04]   [medium] telescope-session-planner: list by name only — 380 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:04]   [medium] vineyard-frost-alert: list by name only — 351 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:05] $ python too-many-skills/too-many-skills.py --config-dir config --project project
[0:08] too-many-skills: reading your skills and session history...
[0:08] Skills found: 40
[0:08] Tokens your skills' list costs per request (estimate from text length): about 2942
[0:08] Broken skills (Claude Code cannot read their description): 2
[0:08] Never used in the last 30 days: unknown (no usage history found)
[0:08] Tokens a safe + medium apply would save per request (estimate): about 1528
[0:08] Report preview — nothing applied; no model calls:
[0:08]   [safe] beehive-inspection-log: quote the description — Claude Code cannot read this skill's description, so the model cannot see what it is for.
[0:08]   [safe] kiln-firing-scheduler: quote the description — Claude Code cannot read this skill's description, so the model cannot see what it is for.
[0:08]   [medium] canal-lock-scheduler: list by name only — 368 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:08]   [medium] glacier-photo-captioner: list by name only — 1751 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:08]   [medium] quilt-pattern-calculator: list by name only — 1725 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:08]   [medium] seed-catalog-indexer: list by name only — 1719 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:08]   [medium] sourdough-hydration-calc: list by name only — 353 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:08]   [medium] telescope-session-planner: list by name only — 380 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:08]   [medium] vineyard-frost-alert: list by name only — 351 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:08] 1  Repair unreadable skill descriptions — no model calls
[0:08] 2  Repair descriptions, shorten rarely used entries and install routing (about 4 Claude model calls on your login; 30 MB download)
[0:08] U  Undo the last repair
[0:08] D  Done — leave everything unchanged
[0:08] S  Save the report — no repairs or model calls
[0:08] Choose repair 1-2, Undo U, Done D or Save S: d
[0:10] $ python too-many-skills/too-many-skills.py --config-dir config --project project
[0:13] too-many-skills: reading your skills and session history...
[0:13] Skills found: 40
[0:13] Tokens your skills' list costs per request (estimate from text length): about 2942
[0:13] Broken skills (Claude Code cannot read their description): 2
[0:13] Never used in the last 30 days: unknown (no usage history found)
[0:13] Tokens a safe + medium apply would save per request (estimate): about 1528
[0:13] Report preview — nothing applied; no model calls:
[0:13]   [safe] beehive-inspection-log: quote the description — Claude Code cannot read this skill's description, so the model cannot see what it is for.
[0:13]   [safe] kiln-firing-scheduler: quote the description — Claude Code cannot read this skill's description, so the model cannot see what it is for.
[0:13]   [medium] canal-lock-scheduler: list by name only — 368 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:13]   [medium] glacier-photo-captioner: list by name only — 1751 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:13]   [medium] quilt-pattern-calculator: list by name only — 1725 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:13]   [medium] seed-catalog-indexer: list by name only — 1719 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:13]   [medium] sourdough-hydration-calc: list by name only — 353 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:13]   [medium] telescope-session-planner: list by name only — 380 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:13]   [medium] vineyard-frost-alert: list by name only — 351 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:13] 1  Repair unreadable skill descriptions — no model calls
[0:13] 2  Repair descriptions, shorten rarely used entries and install routing (about 4 Claude model calls on your login; 30 MB download)
[0:13] U  Undo the last repair
[0:13] D  Done — leave everything unchanged
[0:13] S  Save the report — no repairs or model calls
[0:13] Choose repair 1-2, Undo U, Done D or Save S: 1
[0:16] Broken skills fixed (description quoted, backed up): 2.
[0:17] Your skills' list tokens per request (measured by /context, built-in skills not counted): 320 -> 320
[0:17] Skills listed by name only: 0
[0:17] Broken skills fixed: 2
[0:17] Router: off
[0:17] Report: config\too-many-skills\reports\tune-20261220T062300Z\report.html
[0:17] U  Undo the repair
[0:17] D  Done — keep the result
[0:17] Undo U / Done D: u
[0:19] Undone: restored 2 file(s), removed 0 file(s) the tool created. Every restored file matches its saved hash.
[0:20] $ python too-many-skills/too-many-skills.py --config-dir config --project project
[0:23] too-many-skills: reading your skills and session history...
[0:23] Skills found: 40
[0:23] Tokens your skills' list costs per request (estimate from text length): about 2942
[0:23] Broken skills (Claude Code cannot read their description): 2
[0:23] Never used in the last 30 days: unknown (no usage history found)
[0:23] Tokens a safe + medium apply would save per request (estimate): about 1528
[0:23] Report preview — nothing applied; no model calls:
[0:23]   [safe] beehive-inspection-log: quote the description — Claude Code cannot read this skill's description, so the model cannot see what it is for.
[0:23]   [safe] kiln-firing-scheduler: quote the description — Claude Code cannot read this skill's description, so the model cannot see what it is for.
[0:23]   [medium] canal-lock-scheduler: list by name only — 368 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:23]   [medium] glacier-photo-captioner: list by name only — 1751 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:23]   [medium] quilt-pattern-calculator: list by name only — 1725 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:23]   [medium] seed-catalog-indexer: list by name only — 1719 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:23]   [medium] sourdough-hydration-calc: list by name only — 353 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:23]   [medium] telescope-session-planner: list by name only — 380 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:23]   [medium] vineyard-frost-alert: list by name only — 351 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:23] 1  Repair unreadable skill descriptions — no model calls
[0:23] 2  Repair descriptions, shorten rarely used entries and install routing (about 4 Claude model calls on your login; 30 MB download)
[0:23] U  Undo the last repair
[0:23] D  Done — leave everything unchanged
[0:23] S  Save the report — no repairs or model calls
[0:23] Choose repair 1-2, Undo U, Done D or Save S: 1
[0:25] Broken skills fixed (description quoted, backed up): 2.
[0:26] Your skills' list tokens per request (measured by /context, built-in skills not counted): 320 -> 320
[0:26] Skills listed by name only: 0
[0:26] Broken skills fixed: 2
[0:26] Router: off
[0:26] Report: config\too-many-skills\reports\tune-20261220T062307Z\report.html
[0:26] U  Undo the repair
[0:26] D  Done — keep the result
[0:26] Undo U / Done D: d
[0:27] Done. Start a new Claude Code session to use it.
[0:29] $ python too-many-skills/too-many-skills.py --config-dir config --project project
[0:31] too-many-skills: reading your skills and session history...
[0:31] Skills found: 40
[0:31] Tokens your skills' list costs per request (estimate from text length): about 2985
[0:31] Broken skills (Claude Code cannot read their description): 0
[0:31] Never used in the last 30 days: unknown (no usage history found)
[0:31] Tokens a safe + medium apply would save per request (estimate): about 1528
[0:31] Report preview — nothing applied; no model calls:
[0:31]   [medium] canal-lock-scheduler: list by name only — 368 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:31]   [medium] glacier-photo-captioner: list by name only — 1751 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:31]   [medium] quilt-pattern-calculator: list by name only — 1725 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:31]   [medium] seed-catalog-indexer: list by name only — 1719 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:31]   [medium] sourdough-hydration-calc: list by name only — 353 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:31]   [medium] telescope-session-planner: list by name only — 380 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:31]   [medium] vineyard-frost-alert: list by name only — 351 characters long; no usage history found; description of 200 characters or more. Claude can still use it, and the router points to it when a prompt fits.
[0:31] 1  Repair unreadable skill descriptions — no model calls
[0:31] 2  Repair descriptions, shorten rarely used entries and install routing (about 4 Claude model calls on your login; 30 MB download)
[0:31] U  Undo the last repair
[0:31] D  Done — leave everything unchanged
[0:31] S  Save the report — no repairs or model calls
[0:31] Choose repair 1-2, Undo U, Done D or Save S: s
[0:33] Nothing was changed. Report: config\too-many-skills\reports\tune-20261220T062312Z\report.html
[0:34] $ node later-edit.mjs
[0:35] edited config/skills/beehive-inspection-log/SKILL.md
[0:36] $ node check.mjs
[0:37] beehive-inspection-log  description: "Records hive inspections: queen sighted, brood
[0:37]   later hand edit present: yes
[0:37] kiln-firing-scheduler   description: "Builds kiln firing curves: bisque and glaze ra
[0:38] $ python too-many-skills/too-many-skills.py --config-dir config --project project undo --last
[0:41] Files edited since repair (or without a verified repair output):
[0:41]   C:\demo\too-many-skills\config\skills\beehive-inspection-log\SKILL.md
[0:41] Cancel keeps everything. Keep preserves these edits and undoes only untouched files.
[0:41] Cancel [default] / Keep:
[0:43] Cancelled; no files changed.
[0:44] $ node check.mjs
[0:45] beehive-inspection-log  description: "Records hive inspections: queen sighted, brood
[0:45]   later hand edit present: yes
[0:45] kiln-firing-scheduler   description: "Builds kiln firing curves: bisque and glaze ra
[0:46] $ python too-many-skills/too-many-skills.py --config-dir config --project project undo --last --keep-changed
[0:49] Keeping later edits; these paths will not be restored or deleted:
[0:49]   C:\demo\too-many-skills\config\skills\beehive-inspection-log\SKILL.md
[0:49] Restored 1 file(s) to their saved bytes and removed 0 file(s) the tool had created. Every restored file matches its saved hash.
[0:49] The tool's own folder stays until `uninstall`: config\too-many-skills
[0:51] $ node check.mjs
[0:51] beehive-inspection-log  description: "Records hive inspections: queen sighted, brood
[0:51]   later hand edit present: yes
[0:51] kiln-firing-scheduler   description: Builds kiln firing curves: bisque and glaze ram
