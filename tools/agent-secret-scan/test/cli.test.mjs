import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixture, gitIndex, fakeSecrets } from '../scripts/fixture.mjs';
import { parseIndex, findRepo } from '../dist/gitindex.js';
import { parseGitLog } from '../dist/githistory.js';
import { Scanner, scanJsonValue } from '../dist/scan.js';
import { discover, projectFolderName } from '../dist/sources.js';
import { runHook } from '../dist/hook.js';
import { parseArgs } from '../dist/main.js';
import { redactFile } from '../dist/redact.js';
import { renderHuman, paint } from '../dist/report.js';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const S = fakeSecrets();
const cleanEnv = { ...process.env, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', NO_COLOR: '1' };
const tmps = [];
process.on('exit', () => tmps.forEach(t => rmSync(t, { recursive: true, force: true })));
const fixture = () => { const fx = buildFixture(); tmps.push(fx.root); return fx; };

function run(fx, ...args) {
  const r = spawnSync(process.execPath, [cli, ...args, '--home', fx.home, '--cwd', fx.cwd], { encoding: 'utf8', env: cleanEnv, input: '' });
  return r;
}
const json = (fx, ...a) => JSON.parse(run(fx, '--json', ...a).stdout);
const allSecretValues = Object.values(S);
const noSecretIn = (text) => { for (const v of allSecretValues) assert.ok(!text.includes(v), `output leaked ${v.slice(0, 3)}…`); };

test('default scan: summary line, groups, exit code 1, and no secret printed', () => {
  const fx = fixture();
  const r = run(fx);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^Found 12 secrets in 10 places \(1 file is tracked by git\)/);
  assert.match(r.stdout, /\.claude\/settings\.local\.json .*tracked by git/);
  assert.match(r.stdout, /allow rule #2/);
  assert.match(r.stdout, /What to do/);
  noSecretIn(r.stdout + r.stderr);
});

test('default human output orders confidence and reports the held-back low count', () => {
  const finding = (confidence, file) => ({
    kind: 'secret-assignment', confidence, agent: 'claude', source: 'Claude config',
    file: `/scratch/${file}.json`, scope: 'project', location: 'line 1', masked: 'fake…',
    length: 24, snippet: 'KEY=«fake…»', occurrences: 1, value: 'made-up-value-1234567890',
  });
  const input = {
    findings: [finding('medium', 'medium'), finding('low', 'low'), finding('high', 'high')],
    stats: { files: 3, lines: 0, bytes: 0, skipped: [] }, cwd: '/scratch', home: '/scratch/home',
    includeLow: false, perFile: 3, maxFiles: 15, notes: [], agentsSeen: [],
  };
  const output = renderHuman(input, paint(false));
  assert.ok(output.indexOf('HIGH') < output.indexOf('MED '));
  assert.match(output, /1 low-confidence match held back/);
  assert.ok(!output.includes('LOW '));
  const all = renderHuman({ ...input, includeLow: true }, paint(false));
  assert.ok(all.includes('LOW '));
  assert.ok(!all.includes('held back'));
  const noneHeld = renderHuman({ ...input, findings: [finding('high', 'high')] }, paint(false));
  assert.match(noneHeld, /0 low-confidence matches held back/);
});

test('finds every planted secret in every kind of file', () => {
  const fx = fixture();
  const out = json(fx, '--all');
  const files = new Set(out.findings.map(f => f.file));
  for (const f of ['.claude/settings.local.json', '.mcp.json', '~/.claude.json', '~/.claude/history.jsonl', '~/.codex/config.toml', '~/.codex/rules/default.rules', '~/.cursor/mcp.json']) assert.ok(files.has(f), f);
  assert.ok([...files].some(f => f.includes('rollout-2026-12-17')));
  assert.ok([...files].some(f => f.endsWith('7f3c9a2e-1b4d-4c8e-9a51-2d0f6e8b4c11.jsonl')));
  const kinds = new Set(out.findings.map(f => f.kind));
  for (const k of ['password-in-command', 'curl-credentials', 'github-token', 'anthropic-key', 'password-env', 'aws-access-key', 'slack-token', 'connection-string', 'bearer-token', 'secret-assignment']) assert.ok(kinds.has(k), k);
  noSecretIn(JSON.stringify(out));
});

test('findings carry location, rule index, session id, mask and git status', () => {
  const fx = fixture();
  const out = json(fx);
  const rule = out.findings.find(f => f.file === '.claude/settings.local.json' && f.kind === 'password-in-command');
  assert.equal(rule.location, 'allow rule #2');
  assert.equal(rule.field, 'permissions.allow[1]');
  assert.equal(rule.gitTracked, true);
  assert.equal(rule.line, 5);
  assert.equal(rule.masked, 'Tr9…(14 chars)');
  assert.equal(rule.length, 14);
  const t = out.findings.find(f => f.kind === 'password-env');
  assert.equal(t.sessionId, fx.session);
  assert.equal(t.occurrences, 2);
  const c = out.findings.find(f => f.file.includes('rollout') && f.kind === 'password-in-command');
  assert.equal(c.sessionId, fx.codexSession);
  assert.equal(out.summary.line, 'Found 12 secrets in 10 places (1 file is tracked by git)');
});

test('low-confidence matches are hidden unless --all', () => {
  const fx = fixture();
  const out = json(fx);
  assert.equal(out.summary.hiddenLowConfidence, 1);
  assert.ok(!out.findings.some(f => f.confidence === 'low'));
  assert.ok(json(fx, '--all').findings.some(f => f.confidence === 'low' && f.kind === 'connection-string'));
});

test('--project-only and --days limit transcripts', () => {
  const fx = fixture();
  const all = json(fx).findings.filter(f => f.file.includes('old-blog'));
  assert.equal(all.length, 1);
  assert.equal(json(fx, '--project-only').findings.filter(f => f.file.includes('old-blog')).length, 0);
  assert.equal(json(fx, '--days', '30').findings.filter(f => f.file.includes('old-blog')).length, 0);
  assert.ok(json(fx, '--days', '30').findings.some(f => f.file.includes('shop-api')));
});

test('--no-home scans project files only (CI mode)', () => {
  const fx = fixture();
  const out = json(fx, '--no-home');
  assert.deepEqual([...new Set(out.findings.map(f => f.file))].sort(), ['.claude/settings.local.json', '.mcp.json']);
});

test('--fail-on sets the exit code', () => {
  const fx = fixture();
  assert.equal(run(fx, '--fail-on', 'none').status, 0);
  assert.equal(run(fx, '--fail-on', 'high').status, 1);
  const clean = mkdtempSync(join(tmpdir(), 'ass-clean-')); tmps.push(clean);
  const r = spawnSync(process.execPath, [cli, '--home', clean, '--cwd', clean], { encoding: 'utf8', env: cleanEnv });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^No secrets found/);
});

test('--sarif prints valid SARIF 2.1.0 with masked messages only', () => {
  const fx = fixture();
  const r = run(fx, '--sarif', '--no-home');
  const sarif = JSON.parse(r.stdout);
  assert.equal(sarif.version, '2.1.0');
  const res = sarif.runs[0].results;
  assert.ok(res.length >= 4);
  const loc = res[0].locations[0].physicalLocation;
  assert.equal(loc.artifactLocation.uri, '.claude/settings.local.json');
  assert.ok(loc.region.startLine > 0);
  assert.ok(sarif.runs[0].tool.driver.rules.every(rule => rule.properties['security-severity']));
  assert.ok(res.every(x => x.partialFingerprints['agentSecretScan/v1'].length === 32));
  noSecretIn(r.stdout);
});

test('--sarif-file writes the file and keeps the human report', () => {
  const fx = fixture();
  const out = join(fx.root, 'out.sarif');
  const r = run(fx, '--no-home', '--sarif-file', out);
  assert.match(r.stdout, /^Found/);
  assert.equal(JSON.parse(readFileSync(out, 'utf8')).version, '2.1.0');
});

test('usage errors exit 2; --help and --version exit 0', () => {
  const fx = fixture();
  assert.equal(run(fx, '--fail-on', 'bad').status, 2);
  assert.equal(run(fx, '--nope').status, 2);
  assert.equal(run(fx, 'unknown-cmd').status, 2);
  const h = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  assert.equal(h.status, 0);
  assert.match(h.stdout, /redact/);
  assert.match(spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' }).stdout, /^\d+\.\d+\.\d+\n$/);
});

test('NO_COLOR and --no-color give plain text; --color gives ANSI', () => {
  const fx = fixture();
  assert.ok(!run(fx).stdout.includes('\x1b['));
  assert.ok(run(fx, '--color').stdout.includes('\x1b['));
  assert.equal(parseArgs([], { NO_COLOR: '1' }, true).color, false);
  assert.equal(parseArgs([], {}, true).color, true);
});

test('redact --dry-run writes nothing', () => {
  const fx = fixture();
  const before = readFileSync(join(fx.cwd, '.claude', 'settings.local.json'), 'utf8');
  const r = run(fx, 'redact', '--dry-run');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Would make \d+ replacements/);
  assert.equal(readFileSync(join(fx.cwd, '.claude', 'settings.local.json'), 'utf8'), before);
  assert.ok(!existsSync(join(fx.cwd, '.claude', 'settings.local.json.bak')));
  noSecretIn(r.stdout);
});

test('redact replaces secrets, keeps JSON and JSONL valid, writes .bak, leaves MCP configs alone', () => {
  const fx = fixture();
  const mcpBefore = readFileSync(join(fx.cwd, '.mcp.json'), 'utf8');
  const r = run(fx, 'redact');
  assert.equal(r.status, 0, r.stderr);
  const settings = JSON.parse(readFileSync(join(fx.cwd, '.claude', 'settings.local.json'), 'utf8'));
  assert.equal(settings.permissions.allow[1], 'Bash(mysql -u root -p[REDACTED:password-in-command] shop -e "select count(*) from orders")');
  assert.equal(settings.permissions.allow.length, 7);
  assert.ok(existsSync(join(fx.cwd, '.claude', 'settings.local.json.bak')));
  const tlines = readFileSync(fx.transcript, 'utf8').split('\n');
  assert.ok(tlines.slice(0, 7).every(l => JSON.parse(l)));
  assert.equal(tlines[7], '{not json');
  const t = tlines.join('\n');
  noSecretIn(t);
  assert.match(t, /\[REDACTED:anthropic-key\]/);
  assert.equal(readFileSync(join(fx.cwd, '.mcp.json'), 'utf8'), mcpBefore);
  assert.match(readFileSync(join(fx.home, '.codex', 'rules', 'default.rules'), 'utf8'), /"\[REDACTED:password-in-command\]"/);
  // the next scan skips redact's own backups (it names them on stderr) and finds nothing in the redacted files
  const after = json(fx);
  assert.ok(!after.findings.some(f => /Backup left by redact/.test(f.source)));
  assert.ok(!after.findings.some(f => f.file === '.claude/settings.local.json'));
});

test('redact skips transcripts written in the last 2 minutes unless --force', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ass-red-')); tmps.push(dir);
  const f = join(dir, 's.jsonl');
  writeFileSync(f, JSON.stringify({ message: { content: `PGPASSWORD=${S.pgPassword} psql` } }) + '\n');
  const skipped = await redactFile(f, 'jsonl', [[S.pgPassword, 'password-env']], { dryRun: false, backup: false, force: false });
  assert.match(skipped.skipped, /last 2 minutes/);
  const done = await redactFile(f, 'jsonl', [[S.pgPassword, 'password-env']], { dryRun: false, backup: false, force: true });
  assert.equal(done.replacements, 1);
  assert.equal(JSON.parse(readFileSync(f, 'utf8')).message.content, 'PGPASSWORD=[REDACTED:password-env] psql');
  assert.ok(!existsSync(f + '.bak'));
});

test('redact keeps a file without a trailing newline that way, and numbers backups', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ass-red-')); tmps.push(dir);
  const f = join(dir, 's.jsonl');
  writeFileSync(f, JSON.stringify({ a: `curl -u u:${S.curlPassword} https://x.dev` }));
  writeFileSync(f + '.bak', 'older');
  const old = (Date.now() - 600_000) / 1000; utimesSync(f, old, old);
  const c = await redactFile(f, 'jsonl', [[S.curlPassword, 'curl-credentials']], { dryRun: false, backup: true, force: false });
  assert.equal(c.backup, f + '.bak.1');
  assert.ok(!readFileSync(f, 'utf8').endsWith('\n'));
  assert.equal(readFileSync(f + '.bak', 'utf8'), 'older');
});

test('git index parser (v2) and repo discovery without running git', () => {
  const set = parseIndex(gitIndex(['a.txt', '.claude/settings.local.json', 'src/deep/name-that-is-quite-long.ts']));
  assert.deepEqual([...set].sort(), ['.claude/settings.local.json', 'a.txt', 'src/deep/name-that-is-quite-long.ts']);
  assert.throws(() => parseIndex(Buffer.from('nope')));
  const fx = fixture();
  assert.equal(findRepo(join(fx.cwd, '.claude')).root, fx.cwd);
});

test('git index parser reads real indexes written by git (v2 and v4)', { skip: spawnSync('git', ['--version']).status !== 0 }, () => {
  for (const version of ['2', '4']) {
    const dir = mkdtempSync(join(tmpdir(), 'ass-git-')); tmps.push(dir);
    const g = (...a) => {
      const result = spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
      assert.equal(result.status, 0, `git ${a.join(' ')} failed: ${result.stderr}`);
      return result;
    };
    g('init', '-q');
    g('config', '--local', 'core.excludesFile', '');
    g('config', '--local', 'core.ignorecase', 'false');
    g('config', '--local', 'core.filemode', 'false');
    g('config', '--local', 'index.version', version);
    mkdirSync(join(dir, '.claude'));
    for (const p of ['.claude/settings.local.json', '.claude/settings.json', 'README.md', 'src/a.ts', 'src/ab.ts']) { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), 'x'); }
    g('add', '.');
    const set = parseIndex(readFileSync(join(dir, '.git', 'index')));
    assert.deepEqual([...set].sort(), ['.claude/settings.json', '.claude/settings.local.json', 'README.md', 'src/a.ts', 'src/ab.ts'], `index v${version}`);
  }
});

test('--git-history finds a secret that was committed and later removed', { skip: spawnSync('git', ['--version']).status !== 0 }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ass-hist-')); tmps.push(dir);
  const home = mkdtempSync(join(tmpdir(), 'ass-home-')); tmps.push(home);
  const g = (...a) => {
    const result = spawnSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
    assert.equal(result.status, 0, `git ${a.join(' ')} failed: ${result.stderr}`);
    return result;
  };
  g('init', '-q');
  g('config', '--local', 'core.excludesFile', '');
  g('config', '--local', 'core.ignorecase', 'false');
  g('config', '--local', 'core.filemode', 'false');
  g('config', '--local', 'user.name', 'test');
  g('config', '--local', 'user.email', 'test@example.invalid');
  g('config', '--local', 'commit.gpgsign', 'false');
  mkdirSync(join(dir, '.claude'));
  const file = join(dir, '.claude', 'settings.local.json');
  writeFileSync(file, JSON.stringify({ permissions: { allow: [`Bash(mysql -u root -p${S.mysqlPassword} shop)`] } }, null, 2));
  g('add', '.'); g('commit', '-qm', 'add settings');
  writeFileSync(file, JSON.stringify({ permissions: { allow: [] } }, null, 2));
  g('commit', '-qam', 'remove');
  const plain = spawnSync(process.execPath, [cli, '--json', '--home', home, '--cwd', dir], { encoding: 'utf8', env: cleanEnv });
  assert.equal(JSON.parse(plain.stdout).findings.length, 0);
  const r = spawnSync(process.execPath, [cli, '--json', '--git-history', '--home', home, '--cwd', dir], { encoding: 'utf8', env: cleanEnv });
  const out = JSON.parse(r.stdout);
  assert.equal(out.findings.length, 1);
  assert.equal(out.findings[0].scope, 'git-history');
  assert.match(out.findings[0].location, /^commit [0-9a-f]{7}, line 4$/);
  assert.equal(out.summary.inGitHistory, 1);
  noSecretIn(r.stdout);
});

test('parseGitLog tracks files and line numbers', () => {
  const sc = new Scanner();
  const log = ['commit abcdef1234567', 'diff --git a/.mcp.json b/.mcp.json', '+++ b/.mcp.json', '@@ -0,0 +10,2 @@', '+{', `+ "env": {"GITHUB_TOKEN": "${S.githubToken}"}`].join('\n');
  const res = parseGitLog(sc, '/repo', log);
  assert.equal(res.commits, 1);
  assert.equal(sc.findings[0].line, 11);
  assert.equal(sc.findings[0].commit, 'abcdef1234567');
});

test('JSON walker: argv arrays, JSON inside strings, key-aware env and headers', () => {
  const seen = [];
  scanJsonValue({
    a: { command: ['sshpass', '-p', S.sshPassword, 'ssh', 'host'] },
    b: JSON.stringify({ command: ['bash', '-lc', `PGPASSWORD=${S.pgPassword} psql`] }),
    env: { LINEAR_API_KEY: S.linearKey, NODE_ENV: 'production' },
    headers: { Authorization: `Token ${S.bearer}` },
  }, (text, path, hits) => seen.push(...hits.map(h => `${path.join('.')}:${h.kind}`)));
  assert.deepEqual(seen.sort(), ['a.command:password-in-command', 'b.command.2:password-env', 'env.LINEAR_API_KEY:secret-assignment', 'headers.Authorization:bearer-token']);
});

test('discovery honours CLAUDE_CONFIG_DIR and CODEX_HOME', () => {
  const fx = fixture();
  const d = discover({ cwd: fx.cwd, home: '/nonexistent-home', noHome: false, projectOnly: false, days: 0, include: [], env: { CLAUDE_CONFIG_DIR: join(fx.home, '.claude'), CODEX_HOME: join(fx.home, '.codex') } });
  assert.ok(d.sources.some(s => s.path.endsWith('history.jsonl') && s.agent === 'claude'));
  assert.ok(d.sources.some(s => s.path.endsWith('default.rules')));
  assert.equal(projectFolderName('/Users/a.b/my_app'), '-Users-a-b-my-app');
  assert.equal(projectFolderName('C:\\Users\\a\\b\\my-app'), 'C--Users-a-b-my-app');
  assert.equal(projectFolderName('C:/Users/a/b/my-app'), 'C--Users-a-b-my-app');
});

test('--recursive finds agent config files in sub-folders and skips node_modules', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ass-mono-')); tmps.push(dir);
  const put = (p, v) => { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), JSON.stringify(v)); };
  put('packages/api/.claude/settings.local.json', { permissions: { allow: [`Bash(PGPASSWORD=${S.pgPassword} psql)`] } });
  put('node_modules/x/.claude/settings.local.json', { permissions: { allow: [`Bash(PGPASSWORD=${S.pgPassword} psql)`] } });
  put('apps/web/.cursor/mcp.json', { mcpServers: { s: { env: { SLACK_BOT_TOKEN: S.slackToken } } } });
  const r = spawnSync(process.execPath, [cli, '--json', '--no-home', '--recursive', '--cwd', dir], { encoding: 'utf8', env: cleanEnv });
  const files = JSON.parse(r.stdout).findings.map(f => f.file).sort();
  assert.deepEqual(files, ['apps/web/.cursor/mcp.json', 'packages/api/.claude/settings.local.json']);
});

test('hook PreToolUse: asks, warns about "don\'t ask again", never echoes the secret', async () => {
  const out = JSON.parse(await runHook(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: `mysql -u root -p${S.mysqlPassword} shop` } }), { blockPrompts: false }));
  const h = out.hookSpecificOutput;
  assert.equal(h.hookEventName, 'PreToolUse');
  assert.equal(h.permissionDecision, 'ask');
  assert.match(h.permissionDecisionReason, /don't ask again/);
  assert.match(h.permissionDecisionReason, /MYSQL_PWD/);
  assert.ok(!JSON.stringify(out).includes(S.mysqlPassword));
  assert.equal(await runHook(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'npm test' } }), { blockPrompts: false }), '');
  assert.equal(await runHook(JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { new_string: S.githubToken } }), { blockPrompts: false }), '');
});

test('hook UserPromptSubmit: warns by default, blocks with --block-prompts', async () => {
  const ev = JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: `here is my key ${S.anthropicKey}` });
  const warn = JSON.parse(await runHook(ev, { blockPrompts: false }));
  assert.match(warn.systemMessage, /Anthropic API key/);
  assert.equal(warn.decision, undefined);
  assert.equal(warn.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
  const block = JSON.parse(await runHook(ev, { blockPrompts: true }));
  assert.equal(block.decision, 'block');
  assert.equal(block.hookSpecificOutput.suppressOriginalPrompt, true);
  assert.ok(!JSON.stringify(block).includes(S.anthropicKey) && !JSON.stringify(warn).includes(S.anthropicKey));
});

test('hook SessionStart: brief warning when settings.local.json holds secrets; silent otherwise', async () => {
  const fx = fixture();
  const out = JSON.parse(await runHook(JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', cwd: fx.cwd }), { blockPrompts: false }));
  assert.match(out.systemMessage, /settings\.local\.json has 3 secrets .*tracked by git/);
  assert.equal(out.hookSpecificOutput, undefined);
  const empty = mkdtempSync(join(tmpdir(), 'ass-empty-')); tmps.push(empty);
  assert.equal(await runHook(JSON.stringify({ hook_event_name: 'SessionStart', cwd: empty }), { blockPrompts: false }), '');
});

test('hook mode never fails: bad input gives no output and exit 0', () => {
  const r = spawnSync(process.execPath, [cli, 'hook'], { input: 'not json', encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  const r2 = spawnSync(process.execPath, [cli, 'hook'], { input: JSON.stringify({ hook_event_name: 'Stop' }), encoding: 'utf8' });
  assert.equal(r2.stdout, '');
});

test('unreadable or odd files are skipped, not fatal', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ass-odd-')); tmps.push(dir);
  writeFileSync(join(dir, 'bad.json'), `{ "permissions": { "allow": ["Bash(PGPASSWORD=${S.pgPassword} psql)" `);
  const sc = new Scanner();
  await sc.scanSource({ path: join(dir, 'bad.json'), agent: 'claude', label: 'x', format: 'json', scope: 'project' });
  await sc.scanSource({ path: join(dir, 'missing.json'), agent: 'claude', label: 'x', format: 'json', scope: 'project' });
  assert.equal(sc.findings.length, 1); // broken JSON falls back to a line scan
  assert.equal(sc.stats.skipped.length, 1);
});
