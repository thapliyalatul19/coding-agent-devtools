import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixture } from '../scripts/fixture.mjs';
import { scanTranscripts, projectFolderName } from '../dist/transcript.js';
import { bashKey, bashRisk } from '../dist/suggest.js';
import { lint } from '../dist/lint.js';
import { loadSettings } from '../dist/settings.js';
import { parseCall } from '../dist/main.js';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const fx = buildFixture();
process.on('exit', () => rmSync(fx.root, { recursive: true, force: true }));

function run(...args) {
  const r = spawnSync(process.execPath, [cli, ...args, '--home', fx.home, '--cwd', fx.cwd, '--no-color'], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: '' } });
  return r;
}

test('project folder name matches Claude Code', () => {
  assert.equal(projectFolderName('/Users/a.b/my_app'), '-Users-a-b-my-app');
});

test('reads tool calls, rejections and denials from transcripts and skips bad lines', () => {
  const s = scanTranscripts({ claudeDir: join(fx.home, '.claude'), cwd: fx.cwd, allProjects: false, days: 14 });
  assert.equal(s.calls.length, fx.calls);
  assert.equal(s.badLines, 1);
  assert.equal(s.calls.filter(c => c.rejected).length, 4);
  assert.equal(s.calls.filter(c => c.denied).length, 1);
});

test('only the current project unless --all-projects', () => {
  const s = scanTranscripts({ claudeDir: join(fx.home, '.claude'), cwd: '/somewhere/else', allProjects: false, days: 14 });
  assert.equal(s.calls.length, 0);
  const all = scanTranscripts({ claudeDir: join(fx.home, '.claude'), cwd: '/somewhere/else', allProjects: true, days: 14 });
  assert.equal(all.calls.length, fx.calls);
});

test('grouping keys and risk levels', () => {
  assert.equal(bashKey('npm run build -- --prod'), 'npm run build');
  assert.equal(bashKey('git -c x=y commit -m "a b"'), 'git commit');
  assert.equal(bashKey('python -m pytest -q'), 'python -m pytest');
  assert.equal(bashKey('pytest -q tests/'), 'pytest');
  assert.equal(bashRisk('rm -rf dist').risk, 'high');
  assert.equal(bashRisk('git push origin main').risk, 'high');
  assert.equal(bashRisk('npm install lodash').risk, 'high');
  assert.equal(bashRisk('npm test').risk, 'high');
});

test('report --json: counts, safe suggestions only, and nothing high-risk suggested', () => {
  const r = run('--json');
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.toolCalls, fx.calls);
  assert.ok(j.prompting > 0 && j.prompting < j.toolCalls);
  assert.ok(!j.suggestedRules.includes('Bash(npm test *)'), 'project-defined scripts must never be suggested as low risk');
  assert.ok(j.suggestedRules.includes('Edit(/src/**)'));
  assert.ok(j.suggestedRules.includes('WebFetch(domain:docs.stripe.com)'));
  assert.ok(!j.suggestedRules.some(r => /rm|curl|git push/.test(r)));
  assert.ok(!j.suggestedRules.some(r => /^Read\(/.test(r)), 'reads outside the project need review');
  const compound = j.groups.find(g => g.key === 'Bash: git add + Bash: git commit');
  assert.equal(compound.count, 5, 'five compound invocations are five calls');
  assert.equal(compound.suggestion, undefined, 'compound calls do not grant separate wildcard rules');
  assert.ok(j.promptsRemovedBySuggested > 0 && j.promptsRemovedBySuggested <= j.prompting);
  const rm = j.groups.find(g => g.key === 'Bash: rm');
  assert.equal(rm.rejected, 3);
  assert.equal(rm.suggestion, undefined);
});

test('report text explains and lints', () => {
  const r = run();
  assert.equal(r.status, 0);
  assert.match(r.stdout, /would prompt under your current rules/);
  assert.match(r.stdout, /Write\(src\/\*\*\) never takes effect/);
  assert.match(r.stdout, /npm install && npm test\) never matches/);
  assert.match(r.stdout, /mcp__github__list_issues/);
});

test('check explains the deciding rule', () => {
  const r = run('check', 'git push origin main', '--json');
  const j = JSON.parse(r.stdout);
  assert.equal(j.results[0].outcome, 'ask');
  assert.equal(j.results[0].rule.rule, 'Bash(git push *)');
  assert.equal(j.results[0].rule.scope, 'project');
});

test('check parses tool-call shorthand', () => {
  assert.deepEqual(parseCall('Edit(src/a.ts)'), { name: 'Edit', input: { file_path: 'src/a.ts' } });
  assert.deepEqual(parseCall('WebFetch(https://x.dev/a)'), { name: 'WebFetch', input: { url: 'https://x.dev/a' } });
  assert.deepEqual(parseCall('mcp__github__create_issue'), { name: 'mcp__github__create_issue', input: {} });
  assert.deepEqual(parseCall('npm test && ls'), { name: 'Bash', input: { command: 'npm test && ls' } });
  assert.deepEqual(parseCall('Bash(npm test)'), { name: 'Bash', input: { command: 'npm test' } });
});

test('test-rule counts the prompts a rule would remove and warns on risky rules', () => {
  const a = JSON.parse(run('test-rule', 'Bash(npm test *)', '--json').stdout);
  assert.ok(a.removesPrompts >= 14);
  assert.ok(a.narrowsPrompts >= 1, 'compound commands with another uncovered part');
  const b = JSON.parse(run('test-rule', 'Bash(rm *)', '--json').stdout);
  assert.equal(b.rejectedBefore, 3);
  assert.ok(b.findings.some(f => f.severity === 'high'));
  const human = run('test-rule', 'Bash(rm *)');
  assert.match(human.stdout, /What this rule would allow today/);
  assert.match(human.stdout, /3 of these you rejected/);
  assert.match(human.stdout, /unknown/);
  assert.ok(!human.stdout.includes('Counterfactual:'));
  console.log('RC2 Permission PASS: human replay label, 3 rejected examples identified as rejected, unknown count separate; machine-readable categories retained.');
});

test('lint flags blanket and broken rules', () => {
  const root = mkdtempSync(join(tmpdir(), 'pd-lint-'));
  const home = join(root, 'h'); const cwd = join(root, 'p');
  mkdirSync(join(home, '.claude'), { recursive: true }); mkdirSync(join(cwd, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: {
    allow: ['Bash', 'Bash(python3:*)', 'Bash(git * push)', 'Bash(npm:* test)', 'Edit(~/**)', 'WebFetch', 'Glob(src/**)', 'Bash(npm test)'],
    deny: ['Bash(npm test)'], defaultMode: 'bypassPermissions', additionalDirectories: ['~'],
  } }));
  const f = lint(loadSettings({ home, cwd, platform: 'linux', claudeDir: join(home, '.claude') }), cwd, home);
  const msg = f.map(x => `${x.severity} ${x.rule ?? ''} ${x.message}`).join('\n');
  assert.match(msg, /high Bash allows every shell command/);
  assert.match(msg, /high Bash\(python3:\*\)/);
  assert.match(msg, /warn Bash\(git \* push\) `\*` before the subcommand/);
  assert.match(msg, /warn Bash\(npm:\* test\) `:\*` in the middle/);
  assert.match(msg, /high Edit\(~\/\*\*\)/);
  assert.match(msg, /warn WebFetch allows fetching any URL/);
  assert.match(msg, /Glob\(src\/\*\*\) never takes effect/);
  assert.match(msg, /info Bash\(npm test\) has no effect/);
  assert.match(msg, /bypassPermissions/);
  assert.match(msg, /whole home folder/);
  assert.match(msg, /\.env files/);
  rmSync(root, { recursive: true, force: true });
});

test('bad options exit 2; --help and --version exit 0', () => {
  assert.equal(run('--nope').status, 2);
  assert.equal(spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' }).status, 0);
  assert.match(spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' }).stdout, /^\d+\.\d+\.\d+/);
});

test('an empty home prints guidance instead of failing', () => {
  const root = mkdtempSync(join(tmpdir(), 'pd-empty-'));
  const r = spawnSync(process.execPath, [cli, '--home', root, '--cwd', root, '--no-color'], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: '' } });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /No Claude Code tool calls found/);
  rmSync(root, { recursive: true, force: true });
});
