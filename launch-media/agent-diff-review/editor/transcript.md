# Diff Review as a VS Code extension: transcript of the cut take (editor, no Claude Code client)

Cut from the original take (`original.mp4`, unchanged): 0:02-0:12.75, 1:44-2:02, 2:09.5-2:19 (video times); waits sped up 2x or 3x where marked, and 0:12.1-0:12.75 of the original shown at half speed (marked) so the new list row can be read.

Times are seconds from the start of this cut (within about half a second of the video frame); the original take's own transcript and driver log keep the full-length times.
Everything on screen is the real extension (agent-diff-review 0.1.0 rc2 VSIX) in a real VS Code 1.149.1 window.
The project is invented: `notes-app/example.txt`. "The agent" edits the file on disk, outside the editor, as a terminal agent would.
The first part is zoomed on the Agent Changes list; the rest is zoomed on the side-by-side comparison.

[0:00] Source Control view is open. Agent Changes says "No baseline yet. Click to start one, or inst..." (waits sped up 2x until 0:01.5).
[0:02] The empty-view row is clicked (Start baseline). The list then reads "No changes since the baseline." (baseline #1 saved, 1 file).
[0:09] The agent edits example.txt on disk: "Rate: 10 percent" becomes "Rate: 12 percent" and a "Late fee: 2 percent" line is added. The file appears in Agent Changes as M +2 -1 (shown at half speed, 0:08.6-0:09.9). An info row above it reads "Hunk Keep/Undo needs diffEditor.codeLe...".
[0:10] Cut to a later point of the take. The comparison of example.txt (baseline #2 against now) shows two separated agent changes, "- widget, 4 units" to 6 units and "Page: 1 of 1" to "1 of 2", with the links "Keep | Undo | agent change +1 -1" above each.
[0:13] Waiting, sped up 3x (until 0:15).
[0:16] Keep is clicked on the first change.
[0:21] Undo is clicked on the remaining change. On disk the widget change is kept and the page change is back to "1 of 1" (checked by the driver in the original take).
[0:24] Cut to a new file, summary.txt, created by the agent. Undo File is clicked on it. At about 0:25 a warning opens: "Undo creating summary.txt? The file will be deleted. This tool cannot bring a deleted new file back." Buttons: Cancel (first), Delete File, Cancel (waiting sped up 3x, 0:26-0:28).
[0:28] Cancel is clicked. summary.txt is untouched (checked by the driver in the original take). Nothing was deleted.
[0:30] End of the cut.
