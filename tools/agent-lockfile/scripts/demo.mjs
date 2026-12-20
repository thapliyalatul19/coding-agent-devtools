// npm run demo: runs agent-lockfile against a generated fixture (fake home folder and project).
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildFixture, mutateFixture } from './fixture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', 'dist', 'cli.js');
const fx = buildFixture();
const color = process.argv.includes('--no-color') ? ['--no-color'] : ['--color'];
const short = process.argv.includes('--short');
const env = { ...process.env, HOME: fx.home, AGENT_LOCKFILE_NOW: '2026-12-18T12:00:00Z', CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', XDG_CONFIG_HOME: '', XDG_CACHE_HOME: '' };
const run = (...args) => {
  process.stdout.write(`$ npx agent-lockfile ${args.join(' ')}\n`);
  const r = spawnSync(process.execPath, [cli, ...args, '--home', fx.home, '--cwd', fx.proj, '--cache-dir', join(fx.root, 'cache'), ...color], { encoding: 'utf8', env });
  process.stdout.write((r.stdout + (r.stderr || '')).split(fx.home).join('~') + '\n');
};
const quiet = (...args) => spawnSync(process.execPath, [cli, ...args, '--home', fx.home, '--cwd', fx.proj, '--cache-dir', join(fx.root, 'cache')], { env });
try {
  if (short) {
    quiet('lock');
    mutateFixture(fx);
    run('check');
    run('diff', 'claude:skill:project:release-notes');
  } else {
    run();
    run('lock');
    run('lock', '--global');
    process.stdout.write('# ...a week later: a skill, a plugin and .mcp.json changed without anyone noticing\n\n');
    mutateFixture(fx);
    run('check');
    run('diff');
    run('check', '--global');
    run('diff', '--global');
  }
} finally {
  rmSync(fx.root, { recursive: true, force: true });
}
