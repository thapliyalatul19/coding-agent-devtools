// npm run demo: runs permission-rules-debugger against a generated fixture project.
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
const run = (...args) => {
  process.stdout.write(`$ npx permission-rules-debugger@0.1.0 ${args.map(a => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' ')}\n`);
  const r = spawnSync(process.execPath, [cli, ...args, '--home', fx.home, '--cwd', fx.cwd, ...color], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Demo command failed with exit ${r.status}: ${r.stderr}`);
  process.stdout.write(r.stdout.split(fx.home).join('~') + (r.stderr || '') + '\n');
};
try {
  if (short) run('--limit', '6');
  else {
    run();
    run('check', 'npm run build && npm test');
    run('test-rule', 'Bash(npm test *)');
  }
} finally {
  rmSync(fx.root, { recursive: true, force: true });
}
