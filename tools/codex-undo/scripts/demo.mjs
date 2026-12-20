// npm run demo: two agent turns on a generated sample project (one from Claude Code, one from Codex,
// fed to the real hook), then codex-undo list / diff / undo. Everything lives in a temp folder.
import { spawnSync } from 'node:child_process';
import { rmSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildFixture, write } from './fixture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', 'dist', 'cli.js');
const fx = buildFixture();
const color = process.argv.includes('--no-color') ? ['--no-color'] : ['--color'];
const short = process.argv.includes('--short');

const hook = (agent, input) => {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: agent === 'claude-code' ? fx.project : '' };
  spawnSync(process.execPath, [cli, 'hook', '--agent', agent, '--store', fx.store], { input: JSON.stringify({ cwd: fx.project, ...input }), env });
};
const run = (...args) => {
  const hidden = args[0] === 'status' ? ['--codex-home', join(fx.base, 'no-codex')] : [];
  process.stdout.write(`$ npx codex-undo ${args.join(' ')}\n`);
  const r = spawnSync(process.execPath, [cli, ...args, ...hidden, '--cwd', fx.project, '--store', fx.store, ...color], { encoding: 'utf8' });
  const text = (r.stdout + (r.stderr || '')).split(join(fx.base, 'no-codex')).join('~/.codex').split(fx.store).join('~/.codex-undo').split(fx.project).join('~/code/shop-app');
  process.stdout.write(text.replace(/\d\d:\d\d:\d\d/g, '14:02:11') + '\n');
};

try {
  // Turn 1, Claude Code: edit the cart.
  hook('claude-code', { hook_event_name: 'UserPromptSubmit', session_id: 'cc1', prompt_id: 'p1', prompt: 'add a 10% discount to the cart total' });
  hook('claude-code', { hook_event_name: 'PreToolUse', session_id: 'cc1', prompt_id: 'p1', tool_name: 'Edit', tool_input: { file_path: join(fx.project, 'src/cart.js') } });
  const cart = readFileSync(join(fx.project, 'src/cart.js'), 'utf8');
  write(fx.project, 'src/cart.js', cart.replace('  return sum;', '  return sum * 0.9;'));
  // Turn 2, Codex: a "cleanup" shell command that deletes too much.
  hook('codex', { hook_event_name: 'UserPromptSubmit', session_id: 'cx1', turn_id: 't1', prompt: 'clean up the old scripts' });
  hook('codex', { hook_event_name: 'PreToolUse', session_id: 'cx1', turn_id: 't1', tool_name: 'Bash', tool_input: { command: 'rm -rf scripts src/checkout.js && echo done' } });
  rmSync(join(fx.project, 'scripts'), { recursive: true, force: true });
  rmSync(join(fx.project, 'src/checkout.js'));
  hook('codex', { hook_event_name: 'PreToolUse', session_id: 'cx1', turn_id: 't1', tool_name: 'apply_patch', tool_input: { command: '*** Begin Patch\n*** Add File: src/checkout.ts\n+export {};\n*** End Patch\n' } });
  write(fx.project, 'src/checkout.ts', 'export {};\n');

  if (short) {
    run('list');
    run('undo', '--yes');
  } else {
    run('list');
    run('diff', '--stat');
    run('undo', '--yes');
    run('undo', '--dry-run');
    run('status');
  }
} finally {
  rmSync(fx.base, { recursive: true, force: true });
}
