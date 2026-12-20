// PreToolUse (Edit|Write): denies writes to .env files with JSON output.
let raw = '';
process.stdin.on('data', d => (raw += d));
process.stdin.on('end', () => {
  const ev = JSON.parse(raw);
  const file = String(ev.tool_input?.file_path ?? '').replace(/\\/g, '/');
  if (/(^|\/)\.env(\.|$)/.test(file)) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: '.env files hold secrets; edit .env.example instead' },
    }));
  }
  process.exit(0);
});
