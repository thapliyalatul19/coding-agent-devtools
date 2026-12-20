import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { junit, normalizeExpect, validateSpec, check } from '../dist/spec.js';
import { redact } from '../dist/redact.js';
import { buildFixture, scriptProject } from '../scripts/fixture.mjs';
import { tempRoot, writeJson, cmd } from './helpers.mjs';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');

function cli(args, { home, cwd } = {}) {
  const extra = [];
  if (home) extra.push('--home', home);
  if (cwd) extra.push('--cwd', cwd);
  const r = spawnSync(process.execPath, [CLI, ...args, ...extra, '--managed-dir', 'none', '--codex-system-dir', 'none', '--no-color'], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

test('expectation shorthands', () => {
  assert.deepEqual(normalizeExpect('deny'), { decision: 'deny' });
  assert.deepEqual(normalizeExpect('blocked'), { blocked: true });
  assert.deepEqual(normalizeExpect('not-blocked'), { blocked: false });
  assert.deepEqual(normalizeExpect('fires'), { minHooks: 1 });
  assert.deepEqual(normalizeExpect('no-hooks'), { hooks: 0 });
  assert.throws(() => normalizeExpect('denied'), /unknown expectation/);
  assert.throws(() => validateSpec({ tests: [{ sample: 'nope' }] }), /no built-in sample/);
  assert.throws(() => validateSpec({}), /"tests" array/);
});

test('check() compares decisions, counts and errors', () => {
  const ex = { decision: 'none', blocked: false, results: [{ status: 'error', hookId: 3, reason: 'exited 1', decision: 'none' }], errors: [{ status: 'error', hookId: 3, reason: 'exited 1' }] };
  const f = check(ex, { blocked: true }, false);
  assert.equal(f.length, 2);
  assert.match(f[0], /expected it to be blocked/);
  assert.match(f[1], /hook #3 failed/);
  assert.equal(check(ex, { blocked: false, allowErrors: true }, false).length, 0);
  assert.match(check({ ...ex, results: [], errors: [] }, { minHooks: 1 }, false)[0], /at least 1/);
});

test('JUnit XML escapes names and lists failures', () => {
  const xml = junit([
    { name: 'a <b> & "c"', pass: true, failures: [], durationMs: 5 },
    { name: 'bad', pass: false, failures: ['expected deny, got none'], durationMs: 7 },
  ], 'hooks.test.json');
  assert.match(xml, /tests="2" failures="1"/);
  assert.match(xml, /a &lt;b&gt; &amp; &quot;c&quot;/);
  assert.match(xml, /<failure message="expected deny, got none">/);
});

test('CLI test: exit 1 on mismatch, --json and --junit file', () => {
  const fx = buildFixture(tempRoot());
  const r = cli(['test', '--json'], fx);
  assert.equal(r.code, 1);
  const j = JSON.parse(r.out);
  assert.equal(j.passed, 3);
  assert.equal(j.failed, 3);
  const names = j.tests.filter(t => !t.pass).map(t => t.name);
  assert.deepEqual(names, ['git push asks first', 'Writing .env through the shell is blocked', 'No hook fails when Claude stops']);
  const x = cli(['test', '--junit', 'report.xml'], fx);
  assert.equal(x.code, 1);
  assert.match(readFileSync(join(fx.cwd, 'report.xml'), 'utf8'), /<testsuites/);
});

test('CLI test: passes when every expectation holds', () => {
  const root = tempRoot();
  const cwd = scriptProject(root, { PreToolUse: [{ matcher: 'Bash', hooks: [cmd('node "$CLAUDE_PROJECT_DIR/.claude/hooks/block-rm.mjs"')] }] });
  writeJson(join(cwd, 'hooks.test.json'), { tests: [
    { sample: 'bash-rm-rf', expect: 'deny' },
    { event: 'PreToolUse', tool: 'Bash', input: { command: 'ls' }, expect: { blocked: false, hooks: 1 } },
    { sample: 'edit-src', expect: 'no-hooks' },
  ] });
  const r = cli(['test'], { home: join(root, 'home'), cwd });
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /3 passed, 0 failed/);
});

test('CLI init writes a starter spec and refuses to overwrite it', () => {
  const root = tempRoot();
  const r = cli(['init'], { home: join(root, 'h'), cwd: root });
  assert.equal(r.code, 0);
  assert.ok(existsSync(join(root, 'hooks.test.json')));
  validateSpec(JSON.parse(readFileSync(join(root, 'hooks.test.json'), 'utf8')));
  const again = cli(['init'], { home: join(root, 'h'), cwd: root });
  assert.equal(again.code, 2);
  assert.match(again.err, /--force/);
});

test('CLI list/match/lint --json, and lint exit codes', () => {
  const fx = buildFixture(tempRoot());
  const list = JSON.parse(cli(['list', '--json'], fx).out);
  assert.equal(list.hooks.length, 11);
  const m = JSON.parse(cli(['match', 'PreToolUse', 'Bash', '--json', '--agent', 'claude'], fx).out);
  const fired = m[0].hooks.filter(h => h.fires).map(h => h.matcher);
  assert.deepEqual(fired, ['Bash']);
  const lint = cli(['lint', '--json'], fx);
  assert.equal(lint.code, 1);
  assert.ok(JSON.parse(lint.out).findings.length > 5);
  const root = tempRoot();
  writeJson(join(root, '.claude', 'settings.json'), { hooks: { Stop: [{ hooks: [cmd('echo ok')] }] } });
  assert.equal(cli(['lint'], { home: join(root, 'h'), cwd: root }).code, 0);
});

test('CLI run executes only on request and reports failures', () => {
  const fx = buildFixture(tempRoot());
  const r = cli(['run', 'stop', '--agent', 'claude', '--json'], fx);
  assert.equal(r.code, 1);
  const j = JSON.parse(r.out);
  assert.equal(j.events[0].hooks[0].exitCode, 1);
  const ok = cli(['run', 'bash-rm-rf', '--agent', 'claude'], fx);
  assert.equal(ok.code, 0);
  assert.match(ok.out, /DENY/);
});

test('CLI help, version, unknown option', () => {
  const help = cli(['--help']).out;
  assert.match(help, /Usage: agent-hooks-test/);
  assert.match(help, /Extras \(opt-in\)/);
  assert.match(help, /--evidence/);
  assert.match(help, /--days N/);
  assert.match(help, /--all-projects/);
  assert.match(help, /--no-cache/);
  assert.match(help, /local evidence cache/);
  assert.match(help, /--junit FILE\|-/);
  assert.match(cli(['--version']).out, /^\d+\.\d+\.\d+/);
  const bad = cli(['--bogus']);
  assert.equal(bad.code, 2);
});

test('plugin command and skill use the bundled CLI', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const command = readFileSync(join(root, 'commands', 'test-hooks.md'), 'utf8');
  const skill = readFileSync(join(root, 'skills', 'agent-hooks-test', 'SKILL.md'), 'utf8');
  for (const text of [command, skill]) {
    assert.match(text, /node "\$\{CLAUDE_PLUGIN_ROOT\}\/dist\/cli\.js"/);
    assert.doesNotMatch(text, /\bnpx\b/);
  }
});

test('secrets are masked in printed commands and output', () => {
  const key = 'AKIA' + 'ABCDEFGHIJKLMNOP';
  const s = redact(`curl -H "Authorization: Bearer abcdefghijklmnop" -d token=supersecretvalue ${key}`);
  assert.ok(!s.includes('abcdefghijklmnop'));
  assert.ok(!s.includes('supersecretvalue'));
  assert.ok(!s.includes(key));
});
