import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, appendFileSync, mkdirSync, copyFileSync, rmSync, existsSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cli, fixtureHome, mainSession, weird, none } from './helpers.mjs';
import { encodeProjectDir, locations } from '../dist/sessions.js';
import { hookTarget, parseArgs } from '../dist/main.js';
import { renderRestore } from '../dist/report.js';

const run = (args, opts = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, ...opts });
const home = ['--home', fixtureHome, '--cwd', '/home/dev/shop-api'];

test('RC2 chat selection and editable handoff stay bounded and carry a privacy reminder', () => {
  const listing = run(['list', ...home, '--json']);
  const sessions = JSON.parse(listing.stdout).sessions;
  assert.ok(sessions.length);
  assert.match(listing.stderr, /Privacy:.*conversation text and local paths/);
  const selected = sessions.find(s => s.sessionId === '7c1e4b52-9a0d-4f3e-8b21-5d6a0c9e1f42');
  assert.ok(selected);
  const report = run([selected.sessionId, ...home, '--json', '--last']);
  const facts = JSON.parse(report.stdout).compactions[0].facts;
  const fact = facts.find(f => f.kind === 'instruction' && f.status === 'not mentioned');
  assert.ok(fact);
  const preview = run(['restore', selected.sessionId, ...home, '--source', fact.sourceMessageId, '--preview']);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stderr, /Privacy:/);
  assert.match(preview.stderr, /Selected chat:/);
  assert.ok(Buffer.byteLength(preview.stdout) <= 1000);
  assert.match(preview.stdout, /Context restore preview/);
  const other = run([none, '--json']);
  assert.equal(JSON.parse(other.stdout).compactionsInSession, 0);
  console.log('RC2 Context selection PASS: listed chats, selected by ID without locating a path, switched to a second fixture, generated bounded editable source-filtered handoff; privacy before raw output.');
});

test('--help and --version', () => {
  const h = run(['--help']);
  assert.equal(h.status, 0);
  assert.match(h.stdout, /Usage:/);
  assert.match(h.stdout, /restore/);
  assert.match(run(['--version']).stdout, /^\d+\.\d+\.\d+/);
});

test('default run picks the most recent session of the project folder', () => {
  const r = run(home);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /Compaction 1 of 2 · manual · 48,210 tokens before/);
  assert.match(r.stdout, /Compaction 2 of 2 · auto · 167,400 tokens before/);
  assert.match(r.stdout, /Not mentioned/);
  assert.ok(!/\u001b\[/.test(r.stdout), 'no color when NO_COLOR is set / not a TTY');
});

test('session id lookup, --last and --index', () => {
  const r = run(['7c1e4b52-9a0d-4f3e-8b21-5d6a0c9e1f42', ...home, '--last']);
  assert.equal(r.status, 0);
  assert.ok(!/Compaction 1 of 2/.test(r.stdout));
  assert.match(r.stdout, /Compaction 2 of 2/);
  const i = run([mainSession, '--index', '1']);
  assert.match(i.stdout, /Compaction 1 of 2/);
  assert.ok(!/Compaction 2 of 2/.test(i.stdout));
});

test('--json is machine readable with counts', () => {
  const r = run([mainSession, '--json']);
  const j = JSON.parse(r.stdout);
  assert.equal(j.tool, 'context-loss-check');
  assert.equal(j.badLines, 1);
  assert.equal(j.compactions.length, 2);
  assert.ok(j.compactions[1].counts['not mentioned'] > 0);
  assert.ok(j.compactions[0].facts.every((f) => ['kept', 'partly kept', 'not mentioned', 'possible contradiction', 'resolved/superseded', 'uncertain'].includes(f.status)));
});

test('--markdown report', () => {
  const r = run([mainSession, '--markdown']);
  assert.match(r.stdout, /^# Context comparison: session/);
  assert.match(r.stdout, /### Not mentioned \(\d+\)/);
});

test('--fail-on-missing exits 1 only when an instruction was dropped', () => {
  assert.equal(run([mainSession, '--fail-on-missing']).status, 1);
  assert.equal(run([none, '--fail-on-missing']).status, 0);
});

test('list shows compaction counts and triggers', () => {
  const r = run(['list', ...home]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /7c1e4b52-9a0d-4f3e-8b21-5d6a0c9e1f42\s+2\s+manual,auto\s+167,400/);
  const j = JSON.parse(run(['list', ...home, '--json']).stdout);
  assert.equal(j.sessions[0].compactions, 2);
});

test('restore prints a paste-ready block and writes only with --out', () => {
  const r = run(['restore', ...home]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /## Context restore preview/);
  assert.ok(!r.stdout.includes('STRIPE_WEBHOOK_SECRET'), 'standalone identifiers are not automatically restored');
  assert.ok(Buffer.byteLength(r.stdout) <= 1000);
  const c = run(['restore', '--cumulative', mainSession]);
  assert.match(c.stdout, /Never commit directly to main/);
  const dir = mkdtempSync(join(tmpdir(), 'cdiff-'));
  try {
    const out = join(dir, 'dropped.md');
    const w = run(['restore', mainSession, '--out', out]);
    assert.equal(w.stdout, '');
    assert.match(readFileSync(out, 'utf8'), /Context restore preview/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('usage errors exit 2', () => {
  assert.equal(run(['--bogus']).status, 2);
  assert.equal(run(['--out', 'x.md']).status, 2);
  assert.equal(run(['missing-session', ...home]).status, 2);
});

test('edge fixtures: malformed lines and missing summary are reported, not fatal', () => {
  const r = run([weird]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /2 unreadable line\(s\) skipped/);
  assert.match(r.stdout, /summary NOT FOUND/);
  assert.match(run([none]).stdout, /No compactions in this session/);
});

test('restore block enforces active-user provenance and conservative output cap', () => {
  const facts = Array.from({ length: 400 }, (_, i) => ({ kind: 'instruction', priority: 10, status: 'not mentioned', text: `Always keep rule number ${i} in mind when editing the payment flow code`, sourceRole: 'user', lifecycle: 'active' }));
  const text = renderRestore({ index: 1, total: 1, trigger: 'auto', summaryFound: true, summaryWords: 10, segmentMessages: 1, facts }, { includePartial: false, hook: true, maxChars: 9000 });
  assert.ok(Buffer.byteLength(text) <= 1000);
  assert.match(text, /More items omitted/);
});

test('project folder encoding and locations', () => {
  assert.equal(encodeProjectDir('/home/dev/shop-api'), '-home-dev-shop-api');
  assert.equal(encodeProjectDir('/Users/a.b/my_app'), '-Users-a-b-my-app');
  assert.equal(encodeProjectDir('C:\\work\\app'), 'C--work-app');
  assert.match(locations('/h', {}).projectsDir.replace(/\\/g, '/'), /\/h\/\.claude\/projects$/);
  assert.match(locations(undefined, { CLAUDE_CONFIG_DIR: '/cfg' }).projectsDir.replace(/\\/g, '/'), /\/cfg\/projects$/);
});

test('parseArgs rejects --hook outside restore', () => {
  assert.throws(() => parseArgs(['--hook']), /only for `restore`/);
  assert.equal(parseArgs(['restore', '--hook']).hook, true);
});

test('default picks the newest session file by modification time', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cdiff-'));
  try {
    const proj = join(dir, '.claude', 'projects', encodeProjectDir('/w/p'));
    mkdirSync(proj, { recursive: true });
    copyFileSync(mainSession, join(proj, 'old.jsonl'));
    const old = new Date(Date.now() - 60_000);
    utimesSync(join(proj, 'old.jsonl'), old, old);
    copyFileSync(none, join(proj, 'new.jsonl'));
    const fresh = new Date();
    utimesSync(join(proj, 'new.jsonl'), fresh, fresh); // CopyFile can preserve the fixture's old mtime on Windows
    const r = run(['--home', dir, '--cwd', '/w/p']);
    assert.match(r.stdout, /session edge-none/);
    assert.ok(existsSync(join(proj, 'old.jsonl')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('D13 restore refuses existing output with exit 2 and unchanged hash; --force overwrites', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clc-force-')), file = join(dir, 'handoff.md');
  const hash = () => createHash('sha256').update(readFileSync(file)).digest('hex');
  try {
    writeFileSync(file, 'invented hand-edited handoff\r\n');
    const before = hash();
    const refused = run(['restore', mainSession, '--last', '--out', file]);
    assert.equal(refused.status, 2); assert.ok(refused.stderr.includes(file));
    assert.match(refused.stderr, /already exists.*--force/); assert.equal(hash(), before);
    const expected = run(['restore', mainSession, '--last', '--preview']);
    const forced = run(['restore', mainSession, '--last', '--out', file, '--force']);
    assert.equal(forced.status, 0, forced.stderr);
    assert.equal(readFileSync(file, 'utf8'), expected.stdout); assert.notEqual(hash(), before);
    console.log('D13 PASS: refusal exit 2 names target and preserves SHA256; --force exit 0 writes exact preview.');
  } finally { rmSync(dir, {recursive: true, force: true}); }
});
