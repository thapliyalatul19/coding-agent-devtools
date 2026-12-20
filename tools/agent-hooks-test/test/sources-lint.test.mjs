import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadHooks, sourceLabel } from '../dist/sources.js';
import { lint } from '../dist/lint.js';
import { buildFixture } from '../scripts/fixture.mjs';
import { cmd, envFor, tempRoot, writeJson } from './helpers.mjs';

const rules = findings => findings.map(f => f.rule);

test('home settings reached through user and project paths produce one set of rows and warnings', () => {
  const home = tempRoot();
  const hooks = { Stop: [{ matcher: 'Bash', hooks: [cmd('echo home')] }] };
  writeJson(join(home, '.claude', 'settings.json'), { hooks });
  writeJson(join(home, '.codex', 'hooks.json'), { hooks });
  const loaded = loadHooks(envFor(home, home));
  assert.equal(loaded.hooks.length, 2);
  assert.deepEqual(loaded.hooks.map(sourceLabel), ['user (also loaded as project)', 'codex-user (also loaded as codex-project)']);
  assert.equal(loaded.files.filter(f => f.exists).length, 2);
  const filtered = loadHooks(envFor(home, home, { sources: ['project', 'codex-project'] }));
  assert.deepEqual(filtered.hooks.map(h => h.source), ['project', 'codex-project']);
  assert.deepEqual(rules(lint(loaded, { home })), rules(lint(filtered, { home })));
});

test('distinct settings with identical contents remain separate', () => {
  const root = tempRoot();
  const home = join(root, 'home');
  const cwd = join(root, 'project');
  const settings = { hooks: { Stop: [{ hooks: [cmd('echo same')] }] } };
  writeJson(join(home, '.claude', 'settings.json'), settings);
  writeJson(join(cwd, '.claude', 'settings.json'), settings);
  assert.deepEqual(loadHooks(envFor(home, cwd)).hooks.map(sourceLabel), ['user', 'project']);
});

test('a directory alias resolves to one physical settings file', t => {
  const root = tempRoot();
  const home = join(root, 'home');
  const cwd = join(root, 'project');
  writeJson(join(home, '.claude', 'settings.json'), { hooks: { Stop: [{ hooks: [cmd('echo alias')] }] } });
  mkdirSync(cwd);
  try { symlinkSync(join(home, '.claude'), join(cwd, '.claude'), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (e) { if (['EPERM', 'EACCES', 'ENOTSUP'].includes(e.code)) return t.skip(e.code); throw e; }
  const loaded = loadHooks(envFor(home, cwd));
  assert.equal(loaded.hooks.length, 1);
  assert.equal(sourceLabel(loaded.hooks[0]), 'user (also loaded as project)');
});

function projectWith(hooks, { local, user, managed } = {}) {
  const root = tempRoot();
  const home = join(root, 'home');
  const cwd = join(root, 'proj');
  writeJson(join(cwd, '.claude', 'settings.json'), { hooks });
  if (local) writeJson(join(cwd, '.claude', 'settings.local.json'), local);
  if (user) writeJson(join(home, '.claude', 'settings.json'), user);
  let managedDir = null;
  if (managed) { managedDir = join(root, 'managed'); writeJson(join(managedDir, 'managed-settings.json'), managed); }
  return { root, home, cwd, env: envFor(home, cwd, { managedDir }) };
}

test('loads every Claude Code and Codex source from the fixture', () => {
  const fx = buildFixture(tempRoot());
  const loaded = loadHooks(envFor(fx.home, fx.cwd));
  const by = s => loaded.hooks.filter(h => h.source === s).length;
  assert.equal(by('user'), 2);
  assert.equal(by('project'), 5);
  assert.equal(by('local'), 1);
  assert.equal(by('plugin'), 1);
  assert.equal(by('codex-user'), 2, 'hooks.json and config.toml');
  const plugin = loaded.hooks.find(h => h.source === 'plugin');
  assert.equal(plugin.plugin, 'format-on-save@demo-tools');
  assert.equal(plugin.pluginRoot, fx.pluginRoot);
  assert.deepEqual(loaded.notify[0].argv, ['notify-send', 'Codex']);
});

test('a disabled plugin is listed but marked as not running', () => {
  const fx = buildFixture(tempRoot());
  writeJson(join(fx.cwd, '.claude', 'settings.local.json'), { enabledPlugins: { 'format-on-save@demo-tools': false } });
  const h = loadHooks(envFor(fx.home, fx.cwd)).hooks.find(x => x.source === 'plugin');
  assert.match(h.inactive, /disabled/);
});

test('plugins are found in the cache when installed_plugins.json is missing', () => {
  const root = tempRoot();
  const home = join(root, 'home');
  const cwd = join(root, 'proj');
  mkdirSync(cwd, { recursive: true });
  const proot = join(home, '.claude', 'plugins', 'cache', 'mkt', 'p1', '0.1.0');
  writeJson(join(proot, 'hooks', 'hooks.json'), { hooks: { Stop: [{ hooks: [cmd('echo hi')] }] } });
  writeJson(join(proot, '.claude-plugin', 'plugin.json'), { name: 'p1', hooks: { SessionStart: [{ hooks: [cmd('echo s')] }] } });
  const loaded = loadHooks(envFor(home, cwd));
  assert.deepEqual(loaded.hooks.map(h => h.event).sort(), ['SessionStart', 'Stop']);
  assert.ok(loaded.hooks.every(h => h.plugin === 'p1@mkt'));
});

test('disableAllHooks and allowManagedHooksOnly mark hooks as not running', () => {
  const p = projectWith({ Stop: [{ hooks: [cmd('echo a')] }] }, { local: { disableAllHooks: true } });
  assert.match(loadHooks(p.env).hooks[0].inactive, /disableAllHooks/);
  const q = projectWith({ Stop: [{ hooks: [cmd('echo a')] }] }, { managed: { allowManagedHooksOnly: true, hooks: { Stop: [{ hooks: [cmd('echo m')] }] } } });
  const hooks = loadHooks(q.env).hooks;
  assert.equal(hooks.find(h => h.source === 'managed').inactive, undefined);
  assert.match(hooks.find(h => h.source === 'project').inactive, /allowManagedHooksOnly/);
});

test('managed-settings.d drop-ins are read in order', () => {
  const p = projectWith({});
  writeJson(join(p.root, 'managed', 'managed-settings.d', '20-b.json'), { hooks: { Stop: [{ hooks: [cmd('echo b')] }] } });
  writeJson(join(p.root, 'managed', 'managed-settings.d', '10-a.json'), { hooks: { Stop: [{ hooks: [cmd('echo a')] }] } });
  const loaded = loadHooks({ ...p.env, managedDir: join(p.root, 'managed') });
  assert.deepEqual(loaded.hooks.map(h => h.handler.command), ['echo a', 'echo b']);
});

test('Codex [features] hooks = false switches Codex hooks off; project .codex is read up to the git root', () => {
  const root = tempRoot();
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  const cwd = join(repo, 'pkg');
  mkdirSync(join(repo, '.git'), { recursive: true });
  writeJson(join(repo, '.codex', 'hooks.json'), { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [cmd('echo r')] }] } });
  writeJson(join(cwd, '.codex', 'hooks.json'), { hooks: { Stop: [{ hooks: [cmd('echo p')] }] } });
  mkdirSync(join(home, '.codex'), { recursive: true });
  writeFileSync(join(home, '.codex', 'config.toml'), '[features]\nhooks = false\n');
  const loaded = loadHooks(envFor(home, cwd, { agents: ['codex'] }));
  assert.equal(loaded.hooks.length, 2);
  assert.ok(loaded.hooks.every(h => /hooks = false/.test(h.inactive)));
});

test('--file reads one hooks.json and infers the plugin root', () => {
  const root = tempRoot();
  writeJson(join(root, 'hooks', 'hooks.json'), { hooks: { PostToolUse: [{ matcher: 'Write', hooks: [cmd('node "${CLAUDE_PLUGIN_ROOT}/x.js"')] }] } });
  const loaded = loadHooks(envFor(join(root, 'h'), root, { files: [join(root, 'hooks', 'hooks.json')] }));
  assert.equal(loaded.hooks.length, 1);
  assert.equal(loaded.hooks[0].pluginRoot, root);
});

test('structure problems: handler outside a matcher group, unwrapped plugin hooks file', () => {
  const p = projectWith({ PreToolUse: [{ type: 'command', command: 'echo x' }], Stop: { hooks: [] } });
  const msgs = loadHooks(p.env).problems.map(x => x.message).join('\n');
  assert.match(msgs, /wrap it as/);
  assert.match(msgs, /must be an array/);
  const root = tempRoot();
  writeJson(join(root, '.claude-plugin', 'plugin.json'), { name: 'x' });
  writeJson(join(root, 'hooks', 'hooks.json'), { PreToolUse: [] });
  const loaded = loadHooks(envFor(join(root, 'home'), root, { sources: ['plugin-dev'] }));
  assert.match(loaded.problems[0].message, /top-level "hooks" key/);
});

test('lint finds the mistakes in the fixture', () => {
  const fx = buildFixture(tempRoot());
  const loaded = loadHooks(envFor(fx.home, fx.cwd));
  const r = rules(lint(loaded, { home: fx.home }));
  for (const want of ['matcher-case', 'unknown-event', 'missing-script', 'matcher-mcp-prefix', 'matcher-unknown', 'relative-path', 'timeout-units']) {
    assert.ok(r.includes(want), `expected ${want} in ${r.join(', ')}`);
  }
});

test('lint: the Edit/Write guard without a Bash guard', () => {
  const p = projectWith({ PreToolUse: [{ matcher: 'Edit|Write', hooks: [cmd('echo x')] }] });
  const f = lint(loadHooks(p.env), { home: p.home });
  const gap = f.find(x => x.rule === 'bash-gap');
  assert.ok(gap);
  assert.match(gap.message, /87971/);
  const q = projectWith({ PreToolUse: [{ matcher: 'Edit|Write', hooks: [cmd('echo x')] }, { matcher: 'Bash', hooks: [cmd('echo y')] }] });
  assert.ok(!rules(lint(loadHooks(q.env), { home: q.home })).includes('bash-gap'));
  const r = projectWith({ PreToolUse: [{ matcher: '.*', hooks: [cmd('echo x')] }] });
  assert.ok(!rules(lint(loadHooks(r.env), { home: r.home })).includes('bash-gap'), 'a catch-all guard covers Bash');
});

test('lint: invalid regex, ignored matcher, unanchored regex, if on a non-tool event', () => {
  const p = projectWith({
    PreToolUse: [{ matcher: 'Bash(', hooks: [cmd('echo x')] }, { matcher: 'Edit.*', hooks: [cmd('echo y')] }],
    Stop: [{ matcher: 'Bash', hooks: [cmd('echo z', { if: 'Bash(git *)' })] }],
  });
  const r = rules(lint(loadHooks(p.env), { home: p.home }));
  for (const want of ['matcher-invalid', 'matcher-broad', 'matcher-ignored', 'if-never-runs']) assert.ok(r.includes(want), want);
});

test('lint: missing program, non-executable script, short timeout, CLAUDE_PLUGIN_ROOT outside a plugin', () => {
  const p = projectWith({
    PreToolUse: [
      { matcher: 'Bash', hooks: [cmd('definitely-not-a-real-program-xyz --check', { timeout: 0.2 })] },
      { matcher: 'Read', hooks: [cmd('"$CLAUDE_PROJECT_DIR/guard.sh"')] },
      { matcher: 'Write', hooks: [cmd('node "${CLAUDE_PLUGIN_ROOT}/x.js"')] },
    ],
  });
  writeFileSync(join(p.cwd, 'guard.sh'), '#!/bin/sh\nexit 0\n');
  chmodSync(join(p.cwd, 'guard.sh'), 0o644);
  const r = rules(lint(loadHooks(p.env), { home: p.home }));
  assert.ok(r.includes('missing-program'));
  assert.ok(r.includes('timeout-short'));
  assert.ok(r.includes('plugin-root-outside-plugin'));
  if (process.platform !== 'win32') assert.ok(r.includes('not-executable'));
});

test('lint --codex-compat flags Claude-only events and fields', () => {
  const p = projectWith({
    Notification: [{ hooks: [cmd('echo n')] }],
    PreToolUse: [{ matcher: 'Edit|Write|Bash', hooks: [cmd('node', { args: ['x.js'], if: 'Edit(*.ts)' })] }],
  });
  const r = rules(lint(loadHooks(p.env), { home: p.home, codexCompat: true }));
  assert.ok(r.includes('codex-event'));
  assert.ok(r.includes('codex-field'));
  assert.ok(r.includes('codex-apply-patch'));
});
