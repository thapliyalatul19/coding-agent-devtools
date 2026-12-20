// PreToolUse (Bash): asks before git push.
let raw = '';
process.stdin.on('data', d => (raw += d));
process.stdin.on('end', () => {
  const ev = JSON.parse(raw);
  if (/\bgit\s+push\b/.test(String(ev.tool_input?.command ?? ''))) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: 'Pushing changes the shared repository' } }));
  }
});
