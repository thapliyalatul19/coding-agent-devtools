import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discover, projectFolderName } from '../dist/sources.js';
import { Progress } from '../dist/progress.js';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const tmps = [];
process.on('exit', () => tmps.forEach(t => rmSync(t, { recursive: true, force: true })));
const temp = () => { const d = mkdtempSync(join(tmpdir(), 'ass-sp-')); tmps.push(d); return d; };
const zst = typeof zlib.zstdCompressSync === 'function';

function twoProjects() {
  const root = temp(), home = join(root, 'home');
  const A = join(root, 'projA'), B = join(root, 'projB');
  mkdirSync(A, { recursive: true }); mkdirSync(B, { recursive: true });
  const claude = join(home, '.claude', 'projects');
  for (const [p, n] of [[A, 'a'], [B, 'b']]) {
    const d = join(claude, projectFolderName(p)); mkdirSync(d, { recursive: true });
    writeFileSync(join(d, `${n}-1.jsonl`), '{"x":1}\n'); writeFileSync(join(d, `${n}-2.jsonl`), '{"x":2}\n');
  }
  const sd = join(home, '.codex', 'sessions', '2026', '12', '19'); mkdirSync(sd, { recursive: true });
  const meta = (cwd, pad = '') => JSON.stringify({ type: 'session_meta', payload: { id: 'x', cwd, pad } }) + '\n{"x":1}\n';
  writeFileSync(join(sd, 'rollout-a-plain.jsonl'), meta(A));
  writeFileSync(join(sd, 'rollout-b-plain.jsonl'), meta(B));
  if (zst) {
    writeFileSync(join(sd, 'rollout-a-z.jsonl.zst'), zlib.zstdCompressSync(Buffer.from(meta(A))));
    writeFileSync(join(sd, 'rollout-b-z.jsonl.zst'), zlib.zstdCompressSync(Buffer.from(meta(B))));
    // a large first line (random pad, so the compressed prefix is also large) for the other project
    writeFileSync(join(sd, 'rollout-b-big.jsonl.zst'), zlib.zstdCompressSync(Buffer.from(meta(B, crypto.randomBytes(100000).toString('hex')))));
  }
  return { root, home, A, B };
}
const disc = (fx, cwd, extra = {}) => discover({ cwd, home: fx.home, homeExplicit: true, noHome: false, projectOnly: true, days: 0, include: [], env: {}, ...extra });
const names = d => d.sources.filter(s => s.transcript && !s.history).map(s => basename(s.path)).sort();

test('--project-only reads only the current project transcripts (Claude folders and Codex logs, plain and zstd)', () => {
  const fx = twoProjects();
  const want = ['a-1.jsonl', 'a-2.jsonl', 'rollout-a-plain.jsonl'].concat(zst ? ['rollout-a-z.jsonl.zst'] : []).sort();
  assert.deepEqual(names(disc(fx, fx.A)), want);
  const wantB = ['b-1.jsonl', 'b-2.jsonl', 'rollout-b-plain.jsonl'].concat(zst ? ['rollout-b-z.jsonl.zst', 'rollout-b-big.jsonl.zst'] : []).sort();
  assert.deepEqual(names(disc(fx, fx.B)), wantB);
  // without the flag everything is in scope
  assert.equal(names(disc(fx, fx.A, { projectOnly: false })).length, 4 + (zst ? 3 : 0) + 2);
});

test('--project-only: a zstd log whose session header cannot be read is excluded from project scope', { skip: !zst }, () => {
  const fx = twoProjects();
  const sd = join(fx.home, '.codex', 'sessions', '2026', '12', '19');
  writeFileSync(join(sd, 'rollout-c-bad.jsonl.zst'), Buffer.from('not zstd at all'));
  const d = disc(fx, fx.A);
  assert.ok(!names(d).includes('rollout-c-bad.jsonl.zst'));
  assert.equal(d.notes.some(n => /scanned anyway/.test(n)), false);
});

function run(fx, args, env = {}) {
  return spawnSync(process.execPath, [cli, ...args, '--home', fx.home, '--cwd', fx.A], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', NO_COLOR: '1', ...env }, input: '' });
}

test('a scan prints "Scanning N transcript files (X MB)..." on stderr before scanning, stdout JSON stays clean', () => {
  const fx = twoProjects();
  const r = run(fx, ['--json', '--project-only']);
  assert.match(r.stderr, /^Scanning \d+ transcript files \(\d+(\.\d+)? MB\)\.\.\.\n/);
  const out = JSON.parse(r.stdout);
  assert.equal(out.scanned.files, Number(/^Scanning (\d+)/.exec(r.stderr)[1]));
  assert.ok(!/Scanning|scanned \d|\r/.test(r.stdout));
});

test('SARIF on stdout stays clean while progress goes to stderr', () => {
  const fx = twoProjects();
  const r = run(fx, ['--sarif', '--project-only']);
  assert.equal(JSON.parse(r.stdout).version, '2.1.0');
  assert.match(r.stderr, /^Scanning /);
});

test('non-TTY stderr: plain progress lines at most every 5 s (fake clock)', () => {
  let t = 1000; const out = [];
  const p = new Progress(s => out.push(s), 'plain', () => t);
  p.start(1830, 5 * 1024 * 1024);
  out.length = 0;
  for (let i = 1; i <= 1830; i++) { t += 100; p.tick(i, 1830); }   // 183 s total, one tick per 100 ms
  p.finish();
  const lines = out.join('').split('\n').filter(Boolean);
  assert.ok(lines.length <= 183 / 5 + 2, `too many lines: ${lines.length}`);
  assert.ok(lines.length >= 30, `too few lines: ${lines.length}`);
  for (const l of lines) assert.match(l, /^scanned \d+\/1830 files \(\d+%\)$/);
  assert.ok(!out.join('').includes('\r'));
});

test('TTY stderr: single-line bar redrawn at most ~5 times a second, newline at the end (fake clock)', () => {
  let t = 5000; const out = [];
  const p = new Progress(s => out.push(s), 'bar', () => t);
  p.start(1830, 1);
  out.length = 0;
  for (let i = 1; i <= 1000; i++) { t += 10; p.tick(i, 1830); }   // 10 s, 100 ticks per second
  const draws = out.length;
  assert.ok(draws <= 10 * 5 + 2, `too many redraws: ${draws}`);
  assert.ok(draws >= 10, `too few redraws: ${draws}`);
  p.tick(1830, 1830); p.finish();
  const all = out.join('');
  assert.match(all, /\[#+\.*\] \d+\/1830 files {2}\d+ s/);
  assert.ok(all.endsWith('\n'));
  assert.equal(all.split('\n').length, 2);        // exactly one newline: it is one line, redrawn with \r
});

test('--progress bar forces the bar on a pipe and keeps stdout clean', () => {
  const fx = twoProjects();
  const r = run(fx, ['--json', '--project-only', '--progress', 'bar']);
  assert.match(r.stderr, /\[#+\.*\] \d+\/\d+ files {2}\d+ s/);
  assert.ok(r.stderr.endsWith('\n'));
  JSON.parse(r.stdout);
  assert.ok(!/\[#|\r/.test(r.stdout));
});

test('--progress off prints nothing on stderr', () => {
  const fx = twoProjects();
  assert.equal(run(fx, ['--json', '--project-only', '--progress', 'off']).stderr, '');
});

test('SARIF output carries no OWNER placeholder and the real repository link', () => {
  const fx = twoProjects();
  const r = run(fx, ['--sarif']);
  assert.ok(!/OWNER/.test(r.stdout));
  assert.equal(JSON.parse(r.stdout).runs[0].tool.driver.informationUri, 'https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-secret-scan');
});

test('redact backups (.bak, .bak.N) are skipped, counted on stderr with their folder; other .bak names are still scanned', () => {
  const fx = twoProjects();
  const secret = 'ghp_' + 'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bD1fH3jK5';
  const dir = join(fx.A, '.claude'); mkdirSync(dir, { recursive: true });
  const body = JSON.stringify({ permissions: { allow: ['Bash(curl -H "Authorization: Bearer ' + secret + '" x)'] } });
  writeFileSync(join(dir, 'settings.local.json.bak'), body);
  writeFileSync(join(dir, 'settings.local.json.bak.1'), body);
  const r = run(fx, ['--json', '--project-only']);
  const out = JSON.parse(r.stdout);
  assert.equal(out.findings.filter(f => /\.bak/.test(f.file)).length, 0);
  assert.match(r.stderr, /Skipped 2 backup files/);
  assert.ok(r.stderr.includes(join(dir, 'settings.local.json.bak')));
  assert.ok(r.stderr.includes(join(dir, 'settings.local.json.bak.1')));
  // an explicit --include of a backup is the user's own request and is still scanned
  const own = join(fx.A, 'mine.bak');
  writeFileSync(own, JSON.stringify({ env: { GITHUB_TOKEN: secret } }));
  const inc = run(fx, ['--json', '--project-only', '--include', own]);
  assert.ok(JSON.parse(inc.stdout).findings.some(f => /mine\.bak/.test(f.file)), inc.stdout.slice(0, 300));
});

test('--estimate prints per-scope file counts, MB and estimated seconds, scans nothing, and is fast', () => {
  const fx = twoProjects();
  const t0 = Date.now();
  const r = run(fx, ['--estimate']);
  assert.ok(Date.now() - t0 < 5000);
  assert.equal(r.stderr, '');
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.scopes.map(s => s.id), ['project', '7d', '30d', 'all']);
  for (const s of out.scopes) {
    assert.equal(typeof s.files, 'number'); assert.equal(typeof s.mb, 'number');
    assert.ok(Number.isInteger(s.estSeconds) && s.estSeconds >= 1);
    assert.ok(Array.isArray(s.args));
  }
  const byId = Object.fromEntries(out.scopes.map(s => [s.id, s]));
  assert.ok(byId.project.files < byId.all.files);
  assert.deepEqual(byId.project.args, ['--project-only']);
  assert.deepEqual(byId['7d'].args, ['--days', '7']);
  assert.ok(!r.stdout.includes('ghp_'));
});
