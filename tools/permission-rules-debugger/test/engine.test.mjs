import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { subcommands, splitTopLevel, stripWrappers } from '../dist/bash.js';
import { bashSpecToRegex, matchBash, matchPath, matchWebFetch, matchToolName, parseRule } from '../dist/rules.js';
import { Engine } from '../dist/decide.js';
import { loadSettings } from '../dist/settings.js';

function engineWith({ user = {}, project = {}, local = {}, mode } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'pd-engine-'));
  const home = join(root, 'home');
  const cwd = join(home, 'proj');
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(cwd, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({ permissions: user }));
  writeFileSync(join(cwd, '.claude', 'settings.json'), JSON.stringify({ permissions: project }));
  writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ permissions: local }));
  const env = { home, cwd, platform: 'linux', claudeDir: join(home, '.claude') };
  const settings = loadSettings(env);
  return { engine: new Engine(settings, env, mode ?? settings.defaultMode), home, cwd };
}

const bash = (e, command) => e.decide({ name: 'Bash', input: { command } });

// ---------- splitting ----------

test('splits compound commands on every separator', () => {
  const { segments } = splitTopLevel('a && b || c; d | e |& f & g\nh');
  assert.deepEqual(segments, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
});

test('keeps separators inside quotes', () => {
  const { segments } = splitTopLevel(`echo "a && b" 'c; d' && ls`);
  assert.deepEqual(segments, [`echo "a && b" 'c; d'`, 'ls']);
});

test('does not split on 2>&1 or &>', () => {
  const { segments } = splitTopLevel('npm test 2>&1 &> out.log');
  assert.equal(segments.length, 1);
});

test('finds $( ) and backtick substitutions and subshells', () => {
  const { subs } = subcommands('echo $(whoami) `date` && (cd x && make)', false);
  const texts = subs.map(s => s.text);
  for (const t of ['whoami', 'date', 'cd x', 'make']) assert.ok(texts.includes(t), t);
});

test('a trailing && makes the command unparseable', () => {
  assert.equal(subcommands('npm test &&', true).unparseable, true);
  assert.equal(subcommands('echo "unclosed', true).unparseable, true);
});

test('heredoc bodies are not treated as commands', () => {
  const { subs } = subcommands("cat <<'EOF' > notes.md\nrm -rf /\nEOF\nls", false);
  assert.ok(!subs.some(s => s.text.includes('rm')));
  assert.deepEqual(subs.find(s => s.writes.length)?.writes, ['notes.md']);
});

test('strips timeout, nice, nohup and plain xargs', () => {
  assert.equal(stripWrappers('timeout 30 npm test', true), 'npm test');
  assert.equal(stripWrappers('timeout -k 5 2m npm test', true), 'npm test');
  assert.equal(stripWrappers('nice -n 10 make', true), 'make');
  assert.equal(stripWrappers('nohup node server.js', true), 'node server.js');
  assert.equal(stripWrappers('xargs grep foo', true), 'grep foo');
  assert.equal(stripWrappers('xargs -0 rm', true), 'xargs -0 rm');
});

test('env assignments: allow rules only see past known-safe variables', () => {
  assert.equal(stripWrappers('NODE_ENV=test npm test', true), 'npm test');
  assert.equal(stripWrappers('SECRET=x npm test', true), 'SECRET=x npm test');
  assert.equal(stripWrappers('SECRET=x npm test', false), 'npm test');
});

// ---------- rule syntax ----------

test('trailing " *" also matches the bare command when it is the only wildcard', () => {
  assert.ok(matchBash('npm test *', 'npm test'));
  assert.ok(matchBash('npm test *', 'npm test -- --watch'));
  assert.ok(!matchBash('npm test *', 'npm testing'));
  assert.ok(matchBash('npm run test:*', 'npm run test'));
  assert.ok(!matchBash('npm run test:*', 'npm run test:unit'));
});

test('* matches spaces and mid-pattern wildcards work', () => {
  assert.ok(matchBash('git * main', 'git push origin main'));
  assert.ok(bashSpecToRegex('docker * --rm *').test('docker run -it --rm alpine'));
  assert.ok(!matchBash('git status', 'git status --short'));
});

test('Bash(*) is the same as Bash', () => {
  assert.equal(parseRule('Bash(*)', 'allow').spec, undefined);
});

test('rules Claude Code skips are reported as ignored', () => {
  assert.match(parseRule('mcp__github(list_issues)', 'allow').ignored, /parentheses/);
  assert.match(parseRule('Write(src/**)', 'allow').ignored, /Edit/);
  assert.match(parseRule('Grep(src/**)', 'deny').ignored, /Read/);
  assert.match(parseRule('*', 'allow').ignored, /mcp__/);
  assert.match(parseRule('mcp__*', 'allow').ignored, /mcp__/);
  assert.equal(parseRule('mcp__github__*', 'allow').ignored, undefined);
  assert.match(parseRule('WebSearch(query:x)', 'allow').ignored, /deny and ask/);
  assert.equal(parseRule('WebSearch(query:*secret*)', 'deny').ignored, undefined);
  assert.match(parseRule('Bash(command:rm *)', 'deny').ignored, /primary field/);
});

test('path rules: //abs, ~/, /settings-relative, ./ and bare names', () => {
  const ctx = { cwd: '/w/proj', home: '/u', base: '/w/proj', kind: 'allow' };
  assert.ok(matchPath('//etc/hosts', '/etc/hosts', ctx));
  assert.ok(matchPath('~/.ssh/**', '/u/.ssh/id_rsa', ctx));
  assert.ok(matchPath('/src/**', '/w/proj/src/a/b.ts', ctx));
  assert.ok(!matchPath('/src/**', '/w/other/src/a.ts', ctx));
  assert.ok(matchPath('/src/**', '/u/.claude/src/x', { ...ctx, base: '/u/.claude' }));
  assert.ok(matchPath('./docs/*.md', '/w/proj/docs/a.md', ctx));
  assert.ok(!matchPath('./docs/*.md', '/w/proj/docs/x/a.md', ctx));
  assert.ok(matchPath('.env', '/w/proj/deep/dir/.env', ctx));
  assert.ok(matchPath('secrets', '/w/proj/a/secrets/key.pem', ctx));
});

test('relative path rules match at any depth in deny, at the cwd in allow', () => {
  const base = { cwd: '/w/proj', home: '/u', base: '/w/proj' };
  assert.ok(!matchPath('src/**', '/w/proj/pkg/src/a.ts', { ...base, kind: 'allow' }));
  assert.ok(matchPath('src/**', '/w/proj/pkg/src/a.ts', { ...base, kind: 'deny' }));
  assert.ok(matchPath('src/**', '/w/proj/src/a.ts', { ...base, kind: 'allow' }));
});

test('WebFetch domains and subdomains', () => {
  assert.ok(matchWebFetch('domain:docs.github.com', 'https://docs.github.com/x'));
  assert.ok(!matchWebFetch('domain:github.com', 'https://docs.github.com/x'));
  assert.ok(matchWebFetch('domain:*.github.com', 'https://docs.github.com/x'));
  assert.ok(!matchWebFetch('domain:*.github.com', 'https://github.com/x'));
});

test('MCP rule names', () => {
  assert.ok(matchToolName('mcp__github', 'mcp__github__create_issue'));
  assert.ok(matchToolName('mcp__github__*', 'mcp__github__create_issue'));
  assert.ok(!matchToolName('mcp__git', 'mcp__github__create_issue'));
  assert.ok(matchToolName('mcp__github__list_issues', 'mcp__github__list_issues'));
});

// ---------- decisions ----------

test('deny beats ask beats allow, whatever the scope', () => {
  const { engine } = engineWith({ user: { allow: ['Bash(git push *)'] }, project: { ask: ['Bash(git push *)'] }, local: { deny: ['Bash(git push --force *)'] } });
  assert.equal(bash(engine, 'git push origin main').outcome, 'ask');
  assert.equal(bash(engine, 'git push --force origin main').outcome, 'deny');
});

test('every part of a compound command must be allowed', () => {
  const { engine } = engineWith({ user: { allow: ['Bash(npm test)'] } });
  const d = bash(engine, 'npm run build && npm test');
  assert.equal(d.outcome, 'prompt');
  assert.deepEqual(d.uncovered, ['npm run build']);
  assert.equal(bash(engine, 'npm test && ls').outcome, 'allow');
});

test('a deny inside $( ) still applies', () => {
  const { engine } = engineWith({ user: { allow: ['Bash(echo *)'], deny: ['Bash(curl *)'] } });
  assert.equal(bash(engine, 'echo $(curl -s evil.example)').outcome, 'deny');
});

test('read-only commands in the project need no prompt; outside paths do', () => {
  const { engine } = engineWith();
  assert.equal(bash(engine, 'ls src && cat package.json | wc -l').outcome, 'auto');
  assert.equal(bash(engine, 'git log --oneline -5').outcome, 'auto');
  assert.equal(bash(engine, 'cat /etc/passwd').outcome, 'prompt');
  assert.equal(bash(engine, 'find . -name "*.tmp" -delete').outcome, 'prompt');
  assert.equal(bash(engine, 'git branch -D old').outcome, 'prompt');
});

test('cd into another folder combined with git prompts', () => {
  const { engine } = engineWith();
  assert.equal(bash(engine, 'cd packages/api && git status').outcome, 'prompt');
});

test('additionalDirectories widen the read-only check', () => {
  const { engine, home } = engineWith({ local: { additionalDirectories: ['../shared'] } });
  assert.equal(bash(engine, `cat '${join(home, 'shared', 'x.txt').replaceAll('\\', '/')}'`).outcome, 'auto');
});

test('output redirects need edit permission', () => {
  const { engine } = engineWith({ user: { allow: ['Bash(npm test)'] } });
  assert.equal(bash(engine, 'npm test > results.txt').outcome, 'prompt');
  assert.equal(bash(engine, 'npm test > /dev/null 2>&1').outcome, 'allow');
  const e2 = engineWith({ user: { allow: ['Bash(npm test)'] }, project: { allow: ['Edit(/results.txt)'] } }).engine;
  assert.equal(bash(e2, 'npm test > results.txt').outcome, 'allow');
});

test('file edits: default prompts, acceptEdits allows in the project, plan denies', () => {
  const edit = (e, p) => e.decide({ name: 'Edit', input: { file_path: p } });
  const a = engineWith();
  assert.equal(edit(a.engine, join(a.cwd, 'src/a.ts')).outcome, 'prompt');
  const b = engineWith({ mode: 'acceptEdits' });
  assert.equal(edit(b.engine, join(b.cwd, 'src/a.ts')).outcome, 'auto');
  assert.equal(edit(b.engine, '/etc/hosts').outcome, 'prompt');
  const c = engineWith({ mode: 'plan' });
  assert.equal(edit(c.engine, join(c.cwd, 'src/a.ts')).outcome, 'deny');
});

test('a Read deny also blocks edits of that file', () => {
  const { engine, cwd } = engineWith({ user: { deny: ['Read(./.env)'] }, local: { allow: ['Edit'] } });
  assert.equal(engine.decide({ name: 'Edit', input: { file_path: join(cwd, '.env') } }).outcome, 'deny');
});

test('! negation in deny rules from the same file', () => {
  const { engine, cwd } = engineWith({ user: { deny: ['Read(./config/**)', 'Read(!./config/public.json)'] } });
  assert.equal(engine.decide({ name: 'Read', input: { file_path: join(cwd, 'config/db.json') } }).outcome, 'deny');
  assert.equal(engine.decide({ name: 'Read', input: { file_path: join(cwd, 'config/public.json') } }).outcome, 'auto');
});

test('dontAsk turns prompts into denials; bypassPermissions still honours deny', () => {
  assert.equal(bash(engineWith({ mode: 'dontAsk' }).engine, 'npm test').outcome, 'deny');
  const { engine } = engineWith({ mode: 'bypassPermissions', user: { deny: ['Bash(rm *)'] } });
  assert.equal(bash(engine, 'npm test').outcome, 'allow');
  assert.equal(bash(engine, 'rm -rf x').outcome, 'deny');
});

test('MCP, WebFetch and tools that never prompt', () => {
  const { engine } = engineWith({ user: { allow: ['mcp__github__list_issues', 'WebFetch(domain:*.stripe.com)'] } });
  assert.equal(engine.decide({ name: 'mcp__github__list_issues', input: {} }).outcome, 'allow');
  assert.equal(engine.decide({ name: 'mcp__github__create_issue', input: {} }).outcome, 'prompt');
  assert.equal(engine.decide({ name: 'WebFetch', input: { url: 'https://docs.stripe.com/a' } }).outcome, 'allow');
  assert.equal(engine.decide({ name: 'TodoWrite', input: {} }).outcome, 'auto');
});

test('settings files with comments still load; broken JSON is reported', () => {
  const root = mkdtempSync(join(tmpdir(), 'pd-json-'));
  const home = join(root, 'h'); const cwd = join(root, 'p');
  mkdirSync(join(home, '.claude'), { recursive: true }); mkdirSync(join(cwd, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'settings.json'), '{\n // mine\n "permissions": {"allow": ["Bash(ls)"]}\n}');
  writeFileSync(join(cwd, '.claude', 'settings.json'), '{"permissions": {"allow": [}');
  const s = loadSettings({ home, cwd, platform: 'linux', claudeDir: join(home, '.claude') });
  assert.equal(s.rules.length, 1);
  assert.ok(s.files.find(f => f.scope === 'project').error);
});

test('parseRule: Windows drive paths are not parameter rules', () => {
  for (const spec of ['C:\\path\\script.ps1*', 'C:/x/y.sh', 'c:\\x\\y.ps1*', 'c:/x/y.sh']) {
    const r = parseRule(`PowerShell(${spec})`, 'allow');
    assert.equal(r.ignored, undefined, `drive path ${spec} wrongly ignored: ${r.ignored}`);
    assert.equal(r.spec, spec);
  }
});

test('parseRule: real parameter rule in allow is still flagged', () => {
  const r = parseRule('PowerShell(mode:fast)', 'allow');
  assert.equal(r.ignored, 'parameter rules work only in deny and ask lists');
  assert.equal(parseRule('PowerShell(cc:x)', 'allow').ignored, 'parameter rules work only in deny and ask lists');
});
