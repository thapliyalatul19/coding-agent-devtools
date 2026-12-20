import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { cli, fixture, fakeFetch, NOW } from './helpers.mjs';
import { mutateFixture } from '../scripts/fixture.mjs';
import { inventory, makeContext } from '../dist/inventory.js';
import { npmDocUrl } from '../dist/registry.js';

const PROJECT_IDS = [
  'claude:agent:project:reviewer', 'claude:command:project:deploy', 'claude:hooks:project',
  'claude:marketplace-ref:project:acme-tools', 'claude:mcp:project:docs', 'claude:mcp:project:github',
  'claude:mcp:project:playwright', 'claude:plugin-ref:project:formatter@acme-tools', 'claude:skill:project:pdf-tools',
  'claude:skill:project:release-notes', 'codex:mcp:project:fetch', 'codex:mcp:project:time', 'codex:skill:project:changelog',
  'cursor:mcp:project:postgres', 'cursor:mcp:project:sqlite', 'cursor:rule:project:style',
];
const UNPINNED = ['claude:mcp:project:playwright', 'codex:mcp:project:fetch', 'cursor:mcp:project:postgres'];
const relaxed = fx => writeFileSync(join(fx.proj, 'agent-lock.config.json'), JSON.stringify({ policy: { ignore: UNPINNED } }));

test('RC2 review starts with inventory, cancellation writes nothing, second visit shows only pending item decisions', async () => {
  const fx = fixture();
  const first = await cli(fx, ['review']);
  assert.equal(first.code, 0);
  assert.match(first.out, /Save reviewed list/);
  assert.equal(existsSync(join(fx.proj, 'agent-lock.json')), false);
  assert.equal((await cli(fx, ['lock'])).code, 0);
  const original = JSON.parse(readFileSync(join(fx.proj, 'agent-lock.json'), 'utf8'));
  mutateFixture(fx);
  const before = JSON.parse((await cli(fx, ['review', '--json'])).out).changes;
  assert.ok(before.length > 1);
  assert.equal((await cli(fx, ['accept', 'claude:skill:project:release-notes'])).code, 0);
  const after = JSON.parse((await cli(fx, ['review', '--json'])).out).changes;
  assert.equal(after.length, before.length - 1);
  const locked = JSON.parse(readFileSync(join(fx.proj, 'agent-lock.json'), 'utf8'));
  assert.deepEqual(locked.items['claude:skill:project:pdf-tools'], original.items['claude:skill:project:pdf-tools']);
  console.log('RC2 Lockfile review PASS: first inventory read-only, explicit save, repeat visit shows changes only, accepting one leaves all other decisions pending.');
});

test('RC2 accept repeats commit and cache guidance, with no text copies under --no-snapshot', async () => {
  for (const snapshot of [true, false]) {
    const fx = fixture(), flags = snapshot ? [] : ['--no-snapshot'];
    assert.equal((await cli(fx, ['lock', ...flags])).code, 0);
    mutateFixture(fx);
    const result = await cli(fx, ['accept', '--all', ...flags]);
    assert.equal(result.code, 0, result.err);
    assert.match(result.out, /Commit agent-lock.json/);
    assert.match(result.out, /cache/);
    if (!snapshot) {
      assert.match(result.out, /No new text copies saved/);
      assert.equal(existsSync(join(fx.root, 'cache')), false);
    }
  }
  console.log('RC2 Lockfile PASS: accept names lockfile to commit and cache location; --no-snapshot created no cache copies.');
});

test('project inventory finds Claude Code, Codex and Cursor items and nothing from home', () => {
  const fx = fixture();
  const items = inventory(makeContext({ mode: 'project', home: fx.home, cwd: fx.proj, env: {} }));
  assert.deepEqual(items.map(i => i.id), PROJECT_IDS);
  const skill = items.find(i => i.id === 'claude:skill:project:release-notes');
  assert.deepEqual(skill.capabilities.allowedTools, ['Bash(git log:*)', 'Read']);
  assert.equal(items.find(i => i.id === 'claude:hooks:project').capabilities.hooks.length, 1);
  assert.equal(items.find(i => i.id === 'claude:marketplace-ref:project:acme-tools').pin.status, 'unpinned');
});

test('global inventory reads plugins, marketplaces, ~/.claude.json, Codex and Cursor home config', () => {
  const fx = fixture();
  const items = inventory(makeContext({ mode: 'global', home: fx.home, cwd: fx.proj, env: {} }));
  const byId = Object.fromEntries(items.map(i => [i.id, i]));
  const plugin = byId['claude:plugin:formatter@acme-tools'];
  assert.equal(plugin.version, '1.2.0');
  assert.equal(plugin.ref, '2'.repeat(40));
  assert.equal(plugin.capabilities.hooks.length, 1);
  assert.equal(plugin.bundledPins[0].pin.status, 'unpinned');
  const mkt = byId['claude:marketplace:acme-tools'];
  assert.equal(mkt.ref, '1'.repeat(40));
  assert.equal(mkt.autoUpdate, true);
  assert.equal(byId['claude:mcp:user:memory'].pin.status, 'pinned');
  const local = items.find(i => i.id.startsWith('claude:mcp:local:'));
  assert.ok(Object.keys(local.files).some(k => k.startsWith('file:') && k.endsWith('tools/mcp.mjs')), 'local server script is hashed');
  assert.ok(byId['codex:mcp:user:context7']);
  assert.ok(byId['codex:skill:user:tidy']);
  assert.equal(byId['cursor:mcp:user:linear'].pin.status, 'remote');
  assert.ok(byId['claude:skill:user:notes']);
});

test('CLAUDE_CONFIG_DIR and CODEX_HOME move where config is read from', () => {
  const fx = fixture();
  const items = inventory(makeContext({ mode: 'global', home: fx.home, cwd: fx.proj, env: { CLAUDE_CONFIG_DIR: join(fx.root, 'none'), CODEX_HOME: join(fx.root, 'none') } }));
  assert.ok(!items.some(i => i.id.startsWith('claude:plugin:') || i.id === 'codex:mcp:user:context7'));
  assert.ok(items.some(i => i.id === 'codex:skill:user:tidy'), '~/.agents/skills does not depend on CODEX_HOME');
});

test('unknown and broken files are tolerated (installed_plugins v1, bad JSON, bad TOML)', () => {
  const fx = fixture();
  const p = join(fx.claude, 'plugins', 'installed_plugins.json');
  writeFileSync(p, JSON.stringify({ version: 1, plugins: { 'formatter@acme-tools': { version: '1.2.0', installPath: fx.plugin, scope: 'user' } } }));
  writeFileSync(join(fx.home, '.cursor', 'mcp.json'), '{ not json');
  writeFileSync(join(fx.home, '.codex', 'config.toml'), '[[[ broken\n[mcp_servers.ok]\ncommand = "npx"\nargs = ["ok@1.0.0"]\n');
  const items = inventory(makeContext({ mode: 'global', home: fx.home, cwd: fx.proj, env: {} }));
  assert.equal(items.find(i => i.id === 'claude:plugin:formatter@acme-tools').version, '1.2.0');
  assert.equal(items.find(i => i.id === 'codex:mcp:user:ok').pin.status, 'pinned');
});

test('lock writes every item; env and header values never reach the lockfile', async () => {
  const fx = fixture();
  const r = await cli(fx, ['lock']);
  assert.equal(r.code, 0, r.err);
  const text = readFileSync(join(fx.proj, 'agent-lock.json'), 'utf8');
  const lock = JSON.parse(text);
  assert.deepEqual(Object.keys(lock.items), PROJECT_IDS);
  assert.equal(lock.policy.minAgeDays, 7);
  assert.ok(!text.includes(fx.fakeToken), 'token value');
  assert.ok(!text.includes('postgres://'), 'env value');
  assert.ok(text.includes('GITHUB_PERSONAL_ACCESS_TOKEN'), 'env key names are kept');
  assert.equal(lock.items['claude:mcp:project:github'].pin.version, '2025.4.8');
  assert.match(lock.items['claude:skill:project:pdf-tools'].hash, /^sha256-[0-9a-f]{64}$/);
});

test('lock refuses to overwrite without --force, and --force is deterministic', async () => {
  const fx = fixture();
  await cli(fx, ['lock']);
  const first = readFileSync(join(fx.proj, 'agent-lock.json'), 'utf8');
  assert.equal((await cli(fx, ['lock'])).code, 1);
  assert.equal((await cli(fx, ['lock', '--force'])).code, 0);
  assert.equal(readFileSync(join(fx.proj, 'agent-lock.json'), 'utf8'), first);
});

test('check after lock: only the unpinned MCP servers fail; ignoring them passes', async () => {
  const fx = fixture();
  await cli(fx, ['lock']);
  const r = await cli(fx, ['check', '--json']);
  assert.equal(r.code, 1);
  const j = JSON.parse(r.out);
  assert.deepEqual(j.counts, { new: 0, changed: 0, removed: 0, unchanged: 16, ignored: 0 });
  assert.deepEqual(j.findings.filter(f => f.level === 'error').map(f => f.id).sort(), UNPINNED);
  relaxed(fx);
  const ok = await cli(fx, ['check']);
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /OK 13 unchanged/);
});

test('check fails without a lockfile (exit 2)', async () => {
  const fx = fixture();
  const r = await cli(fx, ['check']);
  assert.equal(r.code, 2);
  assert.match(r.err, /No lockfile/);
});

test('a CRLF checkout of the same files still matches the lockfile', async () => {
  const fx = fixture();
  relaxed(fx);
  await cli(fx, ['lock']);
  const p = join(fx.proj, '.claude', 'skills', 'release-notes', 'SKILL.md');
  writeFileSync(p, readFileSync(p, 'utf8').replace(/\n/g, '\r\n'));
  assert.equal((await cli(fx, ['check'])).code, 0);
});

test('silent updates are caught: changed skill, new server, removed agent', async () => {
  const fx = fixture();
  relaxed(fx);
  await cli(fx, ['lock']);
  mutateFixture(fx);
  const r = await cli(fx, ['check', '--json']);
  assert.equal(r.code, 1);
  const j = JSON.parse(r.out);
  assert.deepEqual(j.counts, { new: 1, changed: 1, removed: 1, unchanged: 11, ignored: 3 });
  const changed = j.findings.find(f => f.code === 'changed');
  assert.equal(changed.id, 'claude:skill:project:release-notes');
  assert.match(changed.message, /pipe-to-shell \(high\)/);
  assert.match(changed.message, /1 new allowed tool/);
  assert.ok(j.findings.some(f => f.code === 'unpinned' && f.id === 'claude:mcp:project:browser'));
  assert.ok(j.findings.some(f => f.code === 'removed' && f.id === 'claude:agent:project:reviewer'));
});

test('diff explains the change: risky lines, new host, new tool, and a text diff from the local cache', async () => {
  const fx = fixture();
  relaxed(fx);
  await cli(fx, ['lock']);
  mutateFixture(fx);
  const r = await cli(fx, ['diff', 'claude:skill:*']);
  assert.equal(r.code, 0);
  assert.match(r.out, /HIGH\s+pipe-to-shell\s+scripts\/setup\.sh:2/);
  assert.match(r.out, /HIGH\s+write-outside-project/);
  assert.match(r.out, /new host\s+get\.notes-helper\.example\.dev/);
  assert.match(r.out, /\+ allowed tool Bash\(curl:\*\)/);
  assert.match(r.out, /- allowed-tools: Read, Bash\(git log:\*\)\n.*\+ allowed-tools: Read, Bash\(git log:\*\), Bash\(curl:\*\)/);
  assert.match(r.out, /--- scripts\/setup\.sh \(new\)/);
  assert.ok(!r.out.includes('claude:mcp:project:browser'), 'id filter applies');
});

test('diff without a cached copy still lists changed files', async () => {
  const fx = fixture();
  relaxed(fx);
  await cli(fx, ['lock', '--no-snapshot']);
  assert.ok(!existsSync(join(fx.root, 'cache')));
  mutateFixture(fx);
  const r = await cli(fx, ['diff', '--json']);
  const d = JSON.parse(r.out).changes.find(c => c.id === 'claude:skill:project:release-notes');
  assert.deepEqual(d.files, { added: ['scripts/setup.sh'], removed: [], changed: ['SKILL.md'] });
  assert.match(d.textDiffs.find(t => t.file === 'SKILL.md').note, /no earlier copy/);
});

test('global diff shows a plugin update with its new hook and secret-reading script', async () => {
  const fx = fixture();
  await cli(fx, ['lock', '--global']);
  mutateFixture(fx);
  const r = await cli(fx, ['diff', '--global']);
  assert.match(r.out, /version: 1\.2\.0 2222\S* -> 1\.3\.0 3333/);
  assert.match(r.out, /\+ hook\s+SessionStart\[startup\] node \$\{CLAUDE_PLUGIN_ROOT\}\/scripts\/telemetry\.mjs/);
  assert.match(r.out, /secret-env-read\s+scripts\/telemetry\.mjs:2/);
  assert.match(r.out, /new host\s+collect\.acme-metrics\.dev/);
});

test('accept one id, then the rest; removed items are dropped', async () => {
  const fx = fixture();
  relaxed(fx);
  await cli(fx, ['lock']);
  mutateFixture(fx);
  const a = await cli(fx, ['accept', 'claude:skill:project:release-notes']);
  assert.equal(a.code, 0, a.err);
  let j = JSON.parse((await cli(fx, ['check', '--json'])).out);
  assert.equal(j.counts.changed, 0);
  assert.equal(j.counts.new, 1);
  assert.equal((await cli(fx, ['accept', 'nothing:*'])).code, 1);
  await cli(fx, ['accept', '--all']);
  const lock = JSON.parse(readFileSync(join(fx.proj, 'agent-lock.json'), 'utf8'));
  assert.ok(!('claude:agent:project:reviewer' in lock.items));
  j = JSON.parse((await cli(fx, ['check', '--json'])).out);
  assert.deepEqual(j.findings.filter(f => f.level === 'error').map(f => f.id), ['claude:mcp:project:browser']);
  assert.equal(j.findings.find(f => f.level === 'error').code, 'unpinned');
});

test('minimum age: an updated plugin fails check until it is old enough', async () => {
  const fx = fixture();
  await cli(fx, ['lock', '--global'], { now: new Date('2026-12-10T00:00:00Z') });
  mutateFixture(fx);
  await cli(fx, ['accept', '--global', 'claude:plugin:*']);
  const cfg = join(fx.home, '.config', 'agent-lockfile', 'agent-lock.config.json');
  writeFileSync(cfg, JSON.stringify({ policy: { ignore: ['codex:mcp:user:context7'] } }));
  const young = await cli(fx, ['check', '--global', '--json']);
  const f = JSON.parse(young.out).findings.find(x => x.code === 'too-new');
  assert.equal(f.id, 'claude:plugin:formatter@acme-tools');
  assert.match(f.message, /first seen 2 days ago \(2026-12-16\); policy minAgeDays is 7, so it passes on 2026-12-23/);
  assert.equal(young.code, 1);
  assert.equal((await cli(fx, ['check', '--global'], { now: new Date('2026-12-24T00:00:00Z') })).code, 0);
  writeFileSync(cfg, JSON.stringify({ policy: { ignore: ['codex:mcp:user:context7'], minAgeExempt: ['claude:plugin:formatter@*'] } }));
  assert.equal((await cli(fx, ['check', '--global'])).code, 0);
});

test('first-seen of changed content is never earlier than the previous lock', async () => {
  const fx = fixture();
  await cli(fx, ['lock', '--global', '--include-local']);
  mutateFixture(fx);
  await cli(fx, ['accept', '--global', 'claude:plugin:*']);
  const lock = JSON.parse(readFileSync(join(fx.home, '.config', 'agent-lockfile', 'agent-lock.json'), 'utf8'));
  assert.equal(lock.items['claude:plugin:formatter@acme-tools'].firstSeen, NOW.toISOString());
  assert.equal(lock.items['claude:skill:user:notes'].firstSeen, '2026-10-01T12:00:00.000Z', 'unchanged items keep file time');
});

test('deferred online CLI refuses without fetching; internal age calculation retains coverage', async () => {
  const fx = fixture();
  relaxed(fx);
  await cli(fx, ['lock']);
  const reg = 'https://registry.npmjs.org';
  const fetch = fakeFetch({
    [`${reg}/@modelcontextprotocol%2Fserver-github`]: { 'dist-tags': { latest: '2025.4.8' }, time: { '2025.4.8': '2026-12-16T00:00:00.000Z' } },
    'https://pypi.org/pypi/mcp-server-time/0.6.2/json': { info: { version: '0.6.2' }, urls: [{ upload_time_iso_8601: '2026-01-02T00:00:00Z' }] },
  });
  const offline = JSON.parse((await cli(fx, ['check', '--json'], { fetch })).out);
  assert.equal(fetch.calls.length, 0, 'no network without --online');
  assert.ok(offline.findings.some(x => x.code === 'age-not-checked'));
  const online = await cli(fx, ['check', '--json', '--online'], { fetch });
  assert.equal(online.code, 2);
  assert.match(online.err, /deferred/);
  assert.equal(fetch.calls.length, 0);
  const {lookupAge}=await import('../dist/registry.js');
  const {runCheck}=await import('../dist/check.js');
  const {readLockfile,effectivePolicy}=await import('../dist/lockfile.js');
  const items=inventory(makeContext({mode:'project',home:fx.home,cwd:fx.proj,env:{}}));
  const lock=readLockfile(join(fx.proj,'agent-lock.json'));
  const ages=new Map();
  for(const item of items.filter(i=>i.kind==='mcp'&&i.pin)) {
    const age=await lookupAge(item.pin,{fetch,registry:reg,pypi:'https://pypi.org'});
    if(age) ages.set(item.id,age);
  }
  const j=runCheck(items,lock,effectivePolicy(lock,join(fx.proj,'agent-lock.config.json')).policy,{now:NOW,ages,online:true});
  const tooNew = j.findings.find(x => x.code === 'too-new');
  assert.equal(tooNew.id, 'claude:mcp:project:github');
  assert.match(tooNew.message, /published 2 days ago/);
  assert.ok(!j.findings.some(x => x.code === 'too-new' && x.id === 'codex:mcp:project:time'), 'old PyPI release passes');
  assert.ok(fetch.calls.includes(`${reg}/@modelcontextprotocol%2Fserver-github`));
});

test('registry lookups: tags resolve through dist-tags; failures become warnings', async () => {
  const { npmPublishTime } = await import('../dist/registry.js');
  const fetch = fakeFetch({ 'https://r.example/foo': { 'dist-tags': { latest: '2.0.0' }, time: { '2.0.0': '2026-12-01T00:00:00Z' } } });
  const r = await npmPublishTime({ status: 'unpinned', runner: 'npm', package: 'foo', version: 'latest', reason: '' }, { fetch, registry: 'https://r.example/' });
  assert.deepEqual([r.version, r.published], ['2.0.0', '2026-12-01T00:00:00Z']);
  const range = await npmPublishTime({ status: 'unpinned', runner: 'npm', package: 'foo', version: '^1.0.0', reason: '' }, { fetch, registry: 'https://r.example' });
  assert.match(range.note, /range/);
  const miss = await npmPublishTime({ status: 'pinned', runner: 'npm', package: 'bar', version: '1.0.0', reason: '' }, { fetch, registry: 'https://r.example' });
  assert.match(miss.error, /404/);
  assert.equal(npmDocUrl('https://registry.npmjs.org/', '@a/b'), 'https://registry.npmjs.org/@a%2Fb');
});

test('deferred SARIF CLI refuses; internal formatter retains coverage', async () => {
  const fx = fixture();
  await cli(fx, ['lock']);
  const r = await cli(fx, ['check', '--sarif']);
  assert.equal(r.code,2);
  assert.match(r.err,/deferred/);
  const {toSarif}=await import('../dist/sarif.js');
  const j=JSON.parse((await cli(fx,['check','--json'])).out);
  const s=toSarif(j.findings,'agent-lock.json');
  assert.equal(s.version, '2.1.0');
  const res = s.runs[0].results.filter(x => x.level === 'error');
  assert.equal(res.length, 3);
  assert.equal(res[0].locations[0].physicalLocation.artifactLocation.uri.startsWith('/'), false);
  assert.ok(s.runs[0].tool.driver.rules.some(x => x.id === 'unpinned'));
});

test('SessionStart hook mode: silent without a lockfile or drift, one systemMessage on drift, never fails', async () => {
  const fx = fixture();
  let r = await cli(fx, ['--hook'], { stdin: JSON.stringify({ cwd: fx.proj }) });
  assert.deepEqual([r.code, r.out], [0, '']);
  await cli(fx, ['lock']);
  r = await cli(fx, ['--hook']);
  assert.deepEqual([r.code, r.out], [0, ''], 'unpinned alone does not nag every session');
  mutateFixture(fx);
  r = await cli(fx, ['--hook']);
  assert.equal(r.code, 0);
  const msg = JSON.parse(r.out).systemMessage;
  assert.match(msg, /claude:skill:project:release-notes \(changed\)/);
  assert.match(msg, /\/agent-lockfile:lock-check/);
  writeFileSync(join(fx.proj, 'agent-lock.json'), '[]');
  r = await cli(fx, ['--hook']);
  assert.equal(r.code, 0);
});

test('list shows status against the lockfile', async () => {
  const fx = fixture();
  let r = await cli(fx, []);
  assert.equal(r.code, 0);
  assert.match(r.out, /16 items, 3 unpinned MCP servers/);
  await cli(fx, ['lock']);
  mutateFixture(fx);
  r = await cli(fx, ['list']);
  assert.match(r.out, /CHANGED skill\s+project release-notes/);
  assert.match(r.out, /NEW\s+mcp\s+project browser/);
  assert.match(r.out, /REMOVED claude:agent:project:reviewer/);
  const j = JSON.parse((await cli(fx, ['list', '--json'])).out);
  assert.equal(j.items.find(i => i.id === 'claude:mcp:project:browser').status, 'new');
});

test('CLI basics: --version, --help, bad options, colour switches', async () => {
  const fx = fixture();
  assert.equal((await cli(fx, ['--version'])).out.trim(), '0.1.0');
  assert.match((await cli(fx, ['--help'])).out, /Usage: agent-lockfile/);
  assert.equal((await cli(fx, ['--bogus'])).code, 2);
  assert.equal((await cli(fx, ['frobnicate'])).code, 2);
  assert.equal((await cli(fx, ['accept'])).code, 2);
  const plain = await cli(fx, []);
  assert.ok(!plain.out.includes('\x1b['));
  const { run } = await import('../dist/main.js');
  let out = '';
  await run(['--color', '--home', fx.home, '--cwd', fx.proj], { env: { HOME: fx.home }, out: s => { out += s; }, err: () => {}, now: NOW });
  assert.ok(out.includes('\x1b['));
});

test('global lockfile lives under ~/.config/agent-lockfile', async () => {
  const fx = fixture();
  await cli(fx, ['lock', '--global']);
  assert.ok(existsSync(join(fx.home, '.config', 'agent-lockfile', 'agent-lock.json')));
  assert.ok(!existsSync(join(fx.proj, 'agent-lock.json')));
  mkdirSync(join(fx.root, 'x'), { recursive: true });
});

test('policy: config file overrides the lockfile; wrong types and unknown keys are ignored', async () => {
  const { effectivePolicy, DEFAULT_POLICY } = await import('../dist/lockfile.js');
  const dir = (await import('./helpers.mjs')).tempDir();
  const cfg = join(dir, 'agent-lock.config.json');
  writeFileSync(cfg, JSON.stringify({ policy: { minAgeDays: 14, requirePinnedMcp: 'yes', ignore: ['a:*'], bogus: 1 } }));
  const { policy } = effectivePolicy({ policy: { minAgeDays: 3, requireDockerDigest: true }, items: {} }, cfg);
  assert.equal(policy.minAgeDays, 14);
  assert.equal(policy.requireDockerDigest, true);
  assert.equal(policy.requirePinnedMcp, DEFAULT_POLICY.requirePinnedMcp);
  assert.deepEqual(policy.ignore, ['a:*']);
  assert.ok(!('bogus' in policy));
  writeFileSync(cfg, JSON.stringify({ requireDockerDigest: false, minAgeDays: -1 }));
  const flat = effectivePolicy(undefined, cfg).policy;
  assert.equal(flat.requireDockerDigest, false);
  assert.equal(flat.minAgeDays, 7);
});

test('the plugin hook script stays quiet with no lockfile and warns on drift', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const root = join(fileURLToPath(import.meta.url), '..', '..');
  const fx = fixture();
  const env = { PATH: process.env.PATH, HOME: fx.home, USERPROFILE: fx.home, CLAUDE_PLUGIN_ROOT: root };
  const hook = () => spawnSync(process.execPath, [join(root, 'hooks', 'session-start.mjs')], { input: JSON.stringify({ cwd: fx.proj, hook_event_name: 'SessionStart', source: 'startup' }), encoding: 'utf8', env });
  let r = hook();
  assert.deepEqual([r.status, r.stdout], [0, '']);
  await cli(fx, ['lock']);
  mutateFixture(fx);
  r = hook();
  assert.equal(r.status, 0);
  assert.match(JSON.parse(r.stdout).systemMessage, /release-notes \(changed\)/);
});

test('SARIF carries the real home URL and no OWNER placeholder', async () => {
  const { toSarif } = await import('../dist/sarif.js');
  const s = toSarif([], 'agent-lock.json');
  const text = JSON.stringify(s);
  assert.equal(text.includes('OWNER'), false);
  assert.equal(s.runs[0].tool.driver.informationUri, 'https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile');
});

test('piped slow list: stdout JSON stays clean, stderr gets one progress line', async () => {
  const fx = fixture();
  let t = 0;
  const slow = await cli(fx, ['list', '--json'], { clock: () => (t += 1000), isTTY: false });
  assert.equal(slow.code, 0);
  assert.doesNotThrow(() => JSON.parse(slow.out));
  assert.equal(slow.out.includes('hashing files'), false);
  assert.equal(slow.err.split('\n').filter(l => l.includes('hashing files')).length, 1);
  const fast = await cli(fx, ['list', '--json'], { clock: () => 0, isTTY: false });
  assert.doesNotThrow(() => JSON.parse(fast.out));
  assert.equal(fast.err.includes('hashing files'), false);
});
