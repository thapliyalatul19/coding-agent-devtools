# Diff Review as a Claude Code plugin: transcript of the cut take (plugin only, no editor)

Cut from the original take (`original.mp4`, unchanged): 0:41.5-0:47, 0:58.5-1:12.5, 1:24.5-1:31.5, 1:42-1:58.5 (video times); waits sped up 3x or 4x where marked.

Times are seconds from the start of this cut (within about half a second of the video frame); the original take's own transcript and driver log keep the full-length times.
Everything on screen is a real Claude Code 2.1.295 session (model Haiku 5.5) with the agent-diff-review 0.1.0 plugin installed from a local copy of the release. The project `notes-a-take30/notes.txt` is invented. The window is cropped to the terminal text; the welcome banner is not shown.

[0:00] `/agent-diff-review:review-changes` is typed. No baseline exists yet.
[0:03] Enter is pressed. "Checking agent diff review baseline status" runs a shell command.
[0:06] A menu: "No review baseline exists for C:\demo\live\rc2\notes-a-take30 yet. Start one now? ... nothing in the project or its git repo is written." Options: Start baseline (Recommended), Cancel (waiting sped up 4x, 0:07-0:09).
[0:10] Start baseline is chosen (about 0:10.4). "Saving a review baseline snapshot now" runs.
[0:13] "The project had no review baseline, so I started one, as you chose. It is saved as baseline #1 (2 files) ... Nothing in the project or its git repo was written." The prompt "In notes.txt change the rate from 10 percent to 12 percent." is typed.
[0:16] The prompt is sent.
[0:19] Claude edits the file (Rate: 10 percent -> Rate: 12 percent).
[0:20] `/agent-diff-review:review-changes` is typed again, with the baseline in place. The run is sped up 3x (0:23-0:25).
[0:25] "The existing baseline is #1 ... I reused it. Nothing was written. One file has changed since that baseline: notes.txt, modified, with 1 line added and 1 removed." The unified diff shows -Rate: 10 percent / +Rate: 12 percent. "The diff shows what changed, not who changed it."
[0:33] End of the cut.
