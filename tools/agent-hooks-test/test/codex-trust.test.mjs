import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadHooks } from '../dist/sources.js';
import { lint } from '../dist/lint.js';
import { codexHookHash } from '../dist/codextrust.js';
import { cmd, envFor, tempRoot, writeJson } from './helpers.mjs';

// All hashes here are made up or computed from made-up hooks; none comes from a real config.
const MADE_UP = 'sha256:' + '0123456789abcdef'.repeat(4);

function setup() {
  const home = tempRoot();
  const cwd = join(home, 'proj');
  mkdirSync(cwd, { recursive: true });
  const hooksFile = join(home, '.codex', 'hooks.json');
  const hooks = {
    Stop: [{ hooks: [cmd('python stop.py', { timeout: 5, statusMessage: 'checking' })] }],
    PreToolUse: [{ matcher: '^(Bash|apply_patch)$', hooks: [cmd('python guard.py', { timeout: 25 })] }],
    SessionStart: [{ hooks: [cmd('python start.py', { timeout: 5, additionalContextLimit: 1200 })] }, { hooks: [cmd('python other.py')] }],
    Interrupt: [{ hooks: [cmd('python int.py', { timeout: 3 })] }],
  };
  writeJson(hooksFile, { hooks });
  const h = (ev, gi) => codexHookHash(ev, hooks[ev][gi].matcher, hooks[ev][gi].hooks[0], process.platform);
  const key = (ev, gi) => `${hooksFile}:${ev}:${gi}:0`;
  const toml = [
    '[features]', 'hooks = true', '', '[hooks.state]', '',
    `[hooks.state.'${key('stop', 0)}']`, `trusted_hash = "${h('Stop', 0)}"`, '',
    `[hooks.state.'${key('pre_tool_use', 0)}']`, `trusted_hash = "${MADE_UP}"`, '',
    `[hooks.state.'${key('session_start', 0)}']`, `trusted_hash = "${h('SessionStart', 0)}"`, '',
    `[hooks.state.'${key('interrupt', 0)}']`, `trusted_hash = "${h('Interrupt', 0)}"`, 'enabled = false', '',
  ].join('\n');
  writeFileSync(join(home, '.codex', 'config.toml'), toml);
  return { home, cwd };
}

test('Codex [hooks.state] trust tables are not reported as a structure error', () => {
  const { home, cwd } = setup();
  const loaded = loadHooks(envFor(home, cwd, { agents: ['codex'] }));
  assert.equal(loaded.problems.length, 0, JSON.stringify(loaded.problems));
  const findings = lint(loaded, { home, platform: process.platform });
  assert.equal(findings.filter(f => f.rule === 'structure').length, 0, JSON.stringify(findings));
  assert.equal(loaded.hooks.filter(h => h.agent === 'codex').length, 5);
});

test('Codex trust: trusted, changed since trusted, never trusted, switched off', () => {
  const { home, cwd } = setup();
  const loaded = loadHooks(envFor(home, cwd, { agents: ['codex'] }));
  const by = ev => loaded.hooks.filter(h => h.event === ev).map(h => h.trust);
  assert.deepEqual(by('Stop'), ['trusted']);
  assert.deepEqual(by('PreToolUse'), ['modified']);
  assert.deepEqual(by('SessionStart'), ['trusted', 'untrusted']);
  assert.deepEqual(by('Interrupt'), ['disabled']);
  assert.ok(loaded.hooks.find(h => h.event === 'PreToolUse').inactive.includes('changed since you trusted it'));
  assert.ok(loaded.notices.some(n => /Codex trust: 2 trusted, 1 changed since trusted, 1 never trusted, 1 switched off/.test(n)), loaded.notices.join('\n'));
  const findings = lint(loaded, { home, platform: process.platform });
  assert.ok(findings.some(f => f.rule === 'codex-changed' && f.level === 'warn'));
  assert.ok(findings.some(f => f.rule === 'codex-untrusted' && f.level === 'warn'));
});

test('Codex trust hash: a timeout or limit change changes the hash; the 2500 default limit does not', () => {
  const base = { type: 'command', command: 'python x.py', timeout: 5 };
  const a = codexHookHash('SessionStart', undefined, base, 'linux');
  assert.match(a, /^sha256:[0-9a-f]{64}$/);
  assert.notEqual(a, codexHookHash('SessionStart', undefined, { ...base, timeout: 6 }, 'linux'));
  assert.equal(a, codexHookHash('SessionStart', undefined, { ...base, additionalContextLimit: 2500 }, 'linux'));
  assert.notEqual(a, codexHookHash('SessionStart', undefined, { ...base, additionalContextLimit: 1200 }, 'linux'));
  // Stop has no matcher support, so a matcher does not change the hash
  assert.equal(codexHookHash('Stop', 'x', base, 'linux'), codexHookHash('Stop', undefined, base, 'linux'));
  // Interrupt timeouts are clamped to 1..3
  assert.equal(codexHookHash('Interrupt', undefined, { ...base, timeout: 9 }, 'linux'), codexHookHash('Interrupt', undefined, { ...base, timeout: 3 }, 'linux'));
});

test('Codex trust: when no recorded hash can be reproduced, trust is reported as not checked', () => {
  const home = tempRoot();
  const cwd = join(home, 'p'); mkdirSync(cwd, { recursive: true });
  const f = join(home, '.codex', 'hooks.json');
  writeJson(f, { hooks: { Stop: [{ hooks: [cmd('a')] }, { hooks: [cmd('b')] }] } });
  writeFileSync(join(home, '.codex', 'config.toml'), `[hooks.state.'${f}:stop:0:0']\ntrusted_hash = "${MADE_UP}"\n[hooks.state.'${f}:stop:1:0']\ntrusted_hash = "${MADE_UP}"\n`);
  const loaded = loadHooks(envFor(home, cwd, { agents: ['codex'] }));
  assert.deepEqual(loaded.hooks.map(h => h.trust), ['unchecked', 'unchecked']);
  assert.ok(loaded.notices.some(n => n.includes('may hash hooks differently')));
});
