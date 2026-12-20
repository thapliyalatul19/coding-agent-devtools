// Prints what it received, for tests: env vars and the event.
let raw = '';
process.stdin.on('data', d => (raw += d));
process.stdin.on('end', () => {
  const ev = JSON.parse(raw);
  process.stderr.write(JSON.stringify({ project: process.env.CLAUDE_PROJECT_DIR ?? null, plugin: process.env.CLAUDE_PLUGIN_ROOT ?? null, cwd: process.cwd(), event: ev.hook_event_name, tool: ev.tool_name ?? null, file: ev.tool_input?.file_path ?? null }));
  process.exit(2);
});
