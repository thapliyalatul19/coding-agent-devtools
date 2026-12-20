// npm run demo: one Claude Code prompt on a generated sample project (the real hook is fed the
// UserPromptSubmit and PreToolUse JSON), the agent's edits, then the CLI's view of the review.
// --scene prints JSON for scripts/svg.mjs (the mock-up of the VS Code view) instead.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildFixture, write, CART } from './fixture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', 'dist', 'cli.js');
import { Store } from '../dist/store.js';
import { newComment } from '../dist/review.js';
import { computeHunks } from '../dist/hunks.js';
import { baselineContent } from '../dist/baseline.js';

const fx = buildFixture();
const color = process.argv.includes('--no-color') ? ['--no-color'] : ['--color'];
const scene = process.argv.includes('--scene');

const hook = input => spawnSync(process.execPath, [cli, 'hook', '--agent', 'claude-code', '--store', fx.store], {
  input: JSON.stringify({ cwd: fx.project, session_id: 'demo-session', ...input }), env: { ...process.env, CLAUDE_PROJECT_DIR: fx.project },
});
const clean = s => s.split(fx.store).join('~/.codex-undo').split(fx.project).join('~/code/shop-app').replace(/\d\d:\d\d:\d\d/g, '14:02:11');
const run = (...args) => {
  process.stdout.write(`$ agent-diff-review ${args.join(' ')}\n`);
  const r = spawnSync(process.execPath, [cli, ...args, '--cwd', fx.project, '--store', fx.store, ...color], { encoding: 'utf8' });
  process.stdout.write(clean(r.stdout + (r.stderr || '')) + '\n');
  if(r.status!==0)throw new Error(`demo child exited ${r.status}`);
};

try {
  // The prompt starts: the hook saves the baseline.
  hook({ hook_event_name: 'UserPromptSubmit', prompt_id: 'p1', prompt: 'add a 10% discount to the cart total and drop the old deploy script' });
  // The agent edits through Edit/Write and through the shell (the PreToolUse hook sees a baseline already exists).
  hook({ hook_event_name: 'PreToolUse', prompt_id: 'p1', tool_name: 'Edit', tool_input: { file_path: join(fx.project, 'src/cart.js') } });
  const cart = CART
    .replace("export function total(items) {", "import { DISCOUNT } from './discount.js';\n\nexport function total(items) {")
    .replace('  return sum;', '  return sum * (1 - DISCOUNT);');
  write(fx.project, 'src/cart.js', cart);
  write(fx.project, 'src/discount.js', 'export const DISCOUNT = 0.1;\n');
  hook({ hook_event_name: 'PreToolUse', prompt_id: 'p1', tool_name: 'Bash', tool_input: { command: 'rm scripts/old-deploy.sh' } });
  rmSync(join(fx.project, 'scripts/old-deploy.sh'));

  const store = new Store(fx.project, fx.store);
  if (scene) {
    const status = JSON.parse(spawnSync(process.execPath, [cli, 'status', '--json', '--cwd', fx.project, '--store', fx.store], { encoding: 'utf8' }).stdout);
    const base = baselineContent(store, status.baseline.id, 'src/cart.js').toString();
    const cur = readFileSync(join(fx.project, 'src/cart.js'), 'utf8');
    process.stdout.write(JSON.stringify({ changes: status.changes, baseline: status.baseline, base, cur, hunks: computeHunks(base, cur) }) + '\n');
  } else {
    run('list');
    run('status');
    run('diff', 'src/cart.js');
    if (!process.argv.includes('--short')) {
      process.stdout.write('$ agent-diff-review install-hooks --agent claude-code\n');
      const r = spawnSync(process.execPath, [cli, 'install-hooks', '--agent', 'claude-code', '--cwd', fx.project, ...color], { encoding: 'utf8' });
      process.stdout.write(clean(r.stdout + r.stderr) + '\n');
    }
  }
} finally {
  rmSync(fx.base, { recursive: true, force: true });
}
