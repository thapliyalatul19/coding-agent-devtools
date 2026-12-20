// npm run demo: runs agent-hooks-test against a generated fixture home and project.
// The fixture's hook scripts are small node files from fixtures/hooks; nothing of yours is read or run.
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
const scrub = s => s.split(fx.cwd).join('~/code/shop-api').split(fx.home).join('~').split(fx.root).join('<tmp>');
const run = (...args) => {
  process.stdout.write(`$ npx agent-hooks-test${args.length ? ' ' : ''}${args.map(a => (/[\s"{}]/.test(a) ? `'${a}'` : a)).join(' ')}\n`);
  const r = spawnSync(process.execPath, [cli, ...args, '--home', fx.home, '--cwd', fx.cwd, '--managed-dir', 'none', '--codex-system-dir', 'none', ...color], { encoding: 'utf8' });
  process.stdout.write(scrub(r.stdout) + scrub(r.stderr || '') + '\n');
};
try {
  if (short) {
    run('lint');
    run('test');
  } else {
    run();
    run('match', 'PreToolUse', 'Bash', '--input', '{"command":"git push --force"}');
    run('run', 'bash-rm-rf', 'write-env', 'bash-write-env', 'stop');
    run('test');
  }
} finally {
  rmSync(fx.root, { recursive: true, force: true });
}
