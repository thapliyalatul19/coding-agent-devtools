// Allows everything with JSON.
process.stdin.resume();
process.stdin.on('end', () => {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'ok' } }));
});
