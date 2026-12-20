import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unlinkSync } from 'node:fs';
import { buildFixture, write } from '../scripts/fixture.mjs';
import { parseHookInput, hookLabel, patchFiles, detectAgent, runHook } from '../dist/hook.js';
import { redact } from '../dist/redact.js';
import { Store } from '../dist/store.js';
import { DEFAULT_LIMITS } from '../dist/scan.js';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const opts = (store, env = {}) => ({ agent: 'auto', storeRoot: store, limits: DEFAULT_LIMITS, keep: 300, env });

test('hook input parsing tolerates empty, broken and non-object input', () => {
  assert.equal(parseHookInput(''), undefined);
  assert.equal(parseHookInput('{not json'), undefined);
  assert.equal(parseHookInput('[1,2]'), undefined);
  const v = parseHookInput('{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"ls"},"extra":{"x":1}}');
  assert.equal(v.tool_name, 'Bash');
});

test('labels name the tool and what it does, for Claude Code and Codex inputs', () => {
  assert.equal(hookLabel({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'npm   test' } }), 'Bash: npm test');
  assert.equal(hookLabel({ tool_name: 'Edit', tool_input: { file_path: '/p/src/a.ts', old_string: 'x' } }), 'Edit: /p/src/a.ts');
  assert.equal(hookLabel({ tool_name: 'NotebookEdit', tool_input: { notebook_path: 'n.ipynb' } }), 'NotebookEdit: n.ipynb');
  const patch = '*** Begin Patch\n*** Update File: src/a.ts\n@@\n-x\n+y\n*** Add File: src/b.ts\n+z\n*** End Patch\n';
  assert.equal(hookLabel({ tool_name: 'apply_patch', tool_input: { command: patch } }), 'apply_patch: src/a.ts, src/b.ts');
  assert.equal(hookLabel({ hook_event_name: 'UserPromptSubmit', prompt: 'fix the cart total' }), 'prompt: fix the cart total');
  assert.equal(hookLabel({ tool_name: 'Weird', tool_input: 42 }), 'Weird');
});

test('patch file names include moves', () => {
  assert.deepEqual(patchFiles('*** Update File: a.ts\n*** Move to: b.ts\n*** Delete File: c.ts\n'), ['a.ts', 'c.ts', 'b.ts']);
});

test('secret-looking values are redacted from labels', () => {
  const token = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const out = redact(`curl -H "Authorization: Bearer ${token}" https://user:hunter2@example.com && API_TOKEN=abc123 npm run x --password s3cret`);
  assert.ok(!out.includes(token));
  assert.ok(!out.includes('hunter2'));
  assert.ok(!out.includes('abc123'));
  assert.ok(!out.includes('s3cret'));
  assert.ok(out.includes('npm run x'));
  assert.equal(redact('src/components/checkout/CartSummary.tsx'), 'src/components/checkout/CartSummary.tsx');
});

test('agent detection: Claude Code by CLAUDE_PROJECT_DIR or prompt_id, else Codex', () => {
  assert.equal(detectAgent('auto', {}, { CLAUDE_PROJECT_DIR: '/x' }), 'claude-code');
  assert.equal(detectAgent('auto', { prompt_id: 'p1' }, {}), 'claude-code');
  assert.equal(detectAgent('auto', { turn_id: 't1', model: 'gpt' }, {}), 'codex');
  assert.equal(detectAgent('codex', { prompt_id: 'p1' }, {}), 'codex');
});

test('hook skips when disabled, for other events, without input, and for the home folder', () => {
  const fx = buildFixture();
  try {
    assert.equal(runHook({ hook_event_name: 'PreToolUse', cwd: fx.project }, opts(fx.store, { CODEX_UNDO_DISABLE: '1' })).action, 'skip');
    assert.equal(runHook({ hook_event_name: 'Stop', cwd: fx.project }, opts(fx.store)).action, 'skip');
    assert.equal(runHook(undefined, opts(fx.store)).action, 'skip');
    const r = runHook({ hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd: homedir() }, opts(fx.store));
    assert.equal(r.action, 'skip');
    assert.match(r.reason, /home/);
  } finally { fx.cleanup(); }
});

test('hook snapshots, dedupes when nothing changed, and marks turns by turn_id / prompt_id', () => {
  const fx = buildFixture();
  try {
    const o = opts(fx.store);
    const a = runHook({ hook_event_name: 'UserPromptSubmit', session_id: 's', turn_id: 't1', cwd: fx.project, prompt: 'go' }, o);
    assert.equal(a.action, 'snapshot');
    assert.equal(a.turnMarked, true);
    const b = runHook({ hook_event_name: 'PreToolUse', session_id: 's', turn_id: 't1', cwd: fx.project, tool_name: 'Bash', tool_input: { command: 'ls' } }, o);
    assert.equal(b.action, 'unchanged');
    assert.equal(b.turnMarked, false);
    write(fx.project, 'src/new.js', 'x\n');
    // No UserPromptSubmit for t2 (hook not trusted, say): the first PreToolUse of the turn marks it.
    const c = runHook({ hook_event_name: 'PreToolUse', session_id: 's', turn_id: 't2', cwd: fx.project, tool_name: 'Bash', tool_input: { command: 'rm x' } }, o);
    assert.equal(c.action, 'snapshot');
    assert.equal(c.turnMarked, true);
    const store = new Store(fx.project, fx.store);
    assert.equal(store.readIndex().length, 2);
    assert.deepEqual(store.readTurns().map(t => t.turn), ['t1', 't2']);
  } finally { fx.cleanup(); }
});

test('Claude Code hook uses CLAUDE_PROJECT_DIR even after cd into a subfolder', () => {
  const fx = buildFixture();
  try {
    const r = runHook({ hook_event_name: 'PreToolUse', prompt_id: 'p', cwd: join(fx.project, 'src'), tool_name: 'Write', tool_input: { file_path: 'x' } },
      opts(fx.store, { CLAUDE_PROJECT_DIR: fx.project }));
    assert.equal(r.project, fx.project);
  } finally { fx.cleanup(); }
});

test('the hook command prints nothing on stdout and exits 0, even on bad input', () => {
  const fx = buildFixture();
  try {
    for (const input of ['garbage', '', JSON.stringify({ hook_event_name: 'UserPromptSubmit', cwd: fx.project, prompt: 'hi', session_id: 's' })]) {
      const r = spawnSync(process.execPath, [cli, 'hook', '--agent', 'claude-code', '--store', fx.store], { input, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: '' } });
      assert.equal(r.status, 0);
      assert.equal(r.stdout, '');
    }
    const bad = spawnSync(process.execPath, [cli, 'hook', '--bogus-flag'], { input: '{}', encoding: 'utf8' });
    assert.equal(bad.status, 0);
    assert.equal(new Store(fx.project, fx.store).readIndex().length, 1);
  } finally { fx.cleanup(); }
});

test('hook auto-prunes old snapshots past the keep limit', () => {
  const fx = buildFixture();
  try {
    const o = { ...opts(fx.store), keep: 2 };
    for (let i = 0; i < 25; i++) {
      write(fx.project, 'src/counter.txt', String(i));
      runHook({ hook_event_name: 'PreToolUse', cwd: fx.project, tool_name: 'Bash', tool_input: { command: 'x' } }, o);
    }
    const n = new Store(fx.project, fx.store).readIndex().length;
    assert.ok(n <= 22, `expected pruning, got ${n}`);
    unlinkSync(join(fx.project, 'src/counter.txt'));
  } finally { fx.cleanup(); }
});


test('D15 unchanged hooks are observed without changing snapshot identity or status JSON keys', () => {
  const fx = buildFixture();
  const command = args => spawnSync(process.execPath, [cli, ...args, '--cwd', fx.project, '--store', fx.store, '--no-color'], {encoding: 'utf8', env: {...process.env, TZ: 'Europe/Berlin'}});
  try {
    assert.equal(command(['snapshot']).status, 0);
    const before = JSON.parse(command(['status', '--json']).stdout);
    const store = new Store(fx.project, fx.store);
    for (const hook_event_name of ['UserPromptSubmit', 'PreToolUse']) {
      const result = runHook({hook_event_name, cwd: fx.project, prompt: 'invented', tool_name: 'Bash'}, {...opts(fx.store), agent: 'claude-code'});
      assert.equal(result.action, 'unchanged');
      const status = command(['status']); assert.equal(status.status, 0);
      assert.match(status.stdout, /capture\s+observed from claude-code at/);
      const times = status.stdout.split('\n').filter(line => /^  (latest|capture)\s/.test(line));
      assert.equal(times.length, 2);
      const offsets = times.map(line => line.match(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} ([+-]\d{2}:\d{2})/)[1]);
      assert.equal(offsets[0], offsets[1]);
      assert.match(offsets[0], /^\+0[12]:00$/);
      assert.equal(store.readIndex().length, 1);
      assert.equal(store.readIndex()[0].source, 'manual');
      const after = JSON.parse(command(['status', '--json']).stdout);
      assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort());
      assert.deepEqual(after.latest, before.latest);
    }
    console.log('D15 PASS: unchanged prompt/tool hooks observed; one manual snapshot retained; both times local with matching offset; JSON keys unchanged.');
  } finally { fx.cleanup(); }
});
