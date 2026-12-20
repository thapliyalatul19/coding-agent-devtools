# Context Loss Check as a Claude Code plugin: transcript of the cut take (manual check only)

Cut from the original take (`original.mp4`, unchanged): 0:41-0:47.5, 0:50.8-1:07.4, 1:09.6-1:24.8, 1:26.2-1:48 (video times); waits sped up 4x or 6x where marked.

Times are seconds from the start of this cut (within about half a second of the video frame); the original take's own transcript and driver log keep the full-length times.
Everything on screen is a real Claude Code 2.1.295 session (model Haiku 5.5) with the context-loss-check 0.1.0 plugin installed from a local copy of the release. The chats are synthetic fixtures; no automatic save or restore is shown. The window is cropped to the terminal text; the welcome banner is not shown.

[0:00] `/context-loss-check:what-did-compact-drop` is typed.
[0:04] Enter is pressed. "Listing chats available for context-loss check" runs a shell command.
[0:06] "Privacy: this report can contain conversation text and local paths. Review it before sharing." The current chat has no compactions recorded. A menu asks "Which chat should I check for context loss?": Check this chat (Recommended), Switch chat, Cancel ("Stop without writing anything"). Waiting is sped up 4x (0:10-0:13).
[0:13] Switch chat is selected.
[0:14] "Which other chat should I check?" lists two synthetic chats with their compaction counts; the first shows the first prompt "We're migrating the payments module to the new Stripe client" (waiting sped up 4x, 0:16.5-0:19).
[0:21] That chat is chosen. The plugin runs the report and a preview of the handoff (`restore <id> --preview`); the wait is sped up 6x (0:22-0:24).
[0:26] "Restore draft. The preview returned two active user facts. I have not written anything to disk." Two facts are listed with their source messages. Claude notes the statuses come from heuristic text matching, that quoted text is not executed automatically, and that it will not overwrite a file or inject the handoff into any session without approval.
[0:34] End of the cut.
