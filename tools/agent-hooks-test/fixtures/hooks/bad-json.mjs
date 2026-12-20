// Prints broken JSON, which Claude Code treats as a non-blocking error.
process.stdin.resume();
process.stdin.on('end', () => {
  process.stdout.write('{"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",}');
});
