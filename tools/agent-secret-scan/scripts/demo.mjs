// npm run demo: runs agent-secret-scan against a generated home folder and project with FAKE secrets.
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildFixture } from './fixture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', 'dist', 'cli.js');
const fx = buildFixture();
const color = process.argv.includes('--no-color') ? ['--no-color'] : ['--color'];
const short = process.argv.includes('--short');
const env = { ...process.env, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '' };
// transcript folder names contain the temp path; show them the way they look on a real machine
const tidy = s => s.split(fx.home).join('~').replace(/-tmp-agent-secret-scan-[A-Za-z0-9]+-home-/g, '-Users-me-');
const run = (args, input) => {
  process.stdout.write(`$ npx agent-secret-scan ${args.join(' ')}`.trimEnd() + '\n');
  const extra = args[0] === 'hook' ? [] : ['--home', fx.home, '--cwd', fx.cwd, ...color];
  const r = spawnSync(process.execPath, [cli, ...args, ...extra], { encoding: 'utf8', env, input });
  const text = args[0] === 'hook' && r.stdout ? JSON.stringify(JSON.parse(r.stdout), null, 2) + '\n' : r.stdout;
  process.stdout.write(tidy(text) + (r.stderr || '') + '\n');
};
try {
  if (short) run(['--limit', '4']);
  else {
    run([]);
    run(['redact', '--dry-run']);
    process.stdout.write('# The Claude Code plugin runs this before each Bash command (event JSON on stdin; output formatted here):\n');
    run(['hook'], JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: `mysql -u root -p${fx.secrets.mysqlPassword} shop` } }));
  }
} finally {
  rmSync(fx.root, { recursive: true, force: true });
}
