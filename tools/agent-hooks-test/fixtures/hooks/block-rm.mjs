// PreToolUse (Bash): blocks rm -rf with exit 2, the documented way.
let raw = '';
process.stdin.on('data', d => (raw += d));
process.stdin.on('end', () => {
  const ev = JSON.parse(raw);
  const cmd = String(ev.tool_input?.command ?? '');
  if (/\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)\b/.test(cmd)) {
    process.stderr.write(`Blocked: recursive delete is not allowed (${cmd})\n`);
    process.exit(2);
  }
  process.exit(0);
});
