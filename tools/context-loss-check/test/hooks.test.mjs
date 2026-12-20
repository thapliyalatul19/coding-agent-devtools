import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, appendFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { captureHook, restoreHook } from '../dist/hooks.js';

const user = (text, uuid) => ({ type: 'user', uuid, sessionId: 'test-session', message: { role: 'user', content: text } });
const boundary = uuid => ({ type: 'system', subtype: 'compact_boundary', uuid, sessionId: 'test-session' });
const summary = text => ({ ...user(text, 'summary'), isCompactSummary: true });
function fixture(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'clc-hook space-'));
  const file = join(dir, 'session.jsonl'), state = join(dir, 'private state');
  const write = entries => writeFileSync(file, entries.map(JSON.stringify).join('\n') + '\n');
  const payload = (event, extra = {}) => JSON.stringify({ hook_event_name: event, session_id: 'test-session', transcript_path: file, source: 'compact', ...extra });
  try { fn({ dir, file, state, write, payload }); } finally { rmSync(dir, { recursive: true, force: true }); }
}
test('PostCompact capture enables one exact SessionStart cycle and consumes before repeating', () => fixture(({ state, write, payload }) => {
  write([user('Never publish the private journal.', 'u1'), boundary('b1'), summary('Unrelated retained text.')]);
  captureHook(payload('PostCompact', { compact_summary: '<analysis>Never publish the private journal.</analysis><summary>Unrelated retained text.</summary>' }), state);
  const text = restoreHook(payload('SessionStart'), state, false);
  assert.match(text, /Never publish the private journal/);
  assert.equal(restoreHook(payload('SessionStart'), state, false), '');
  captureHook(payload('PostCompact', { compact_summary: 'Unrelated retained text.' }), state);
  assert.equal(restoreHook(payload('SessionStart'), state, false), '', 'duplicate capture cannot reset consumed state');
}));
test('missing, malformed, stale and mismatched summaries emit no restore text', () => fixture(({ state, write, payload, file }) => {
  write([user('Never publish the private journal.', 'u1'), boundary('b1')]);
  captureHook(payload('PostCompact', { compact_summary: 'Captured summary.' }), state);
  assert.equal(restoreHook(payload('SessionStart'), state, false), '');
  appendFileSync(file, JSON.stringify(summary('Different summary.')) + '\n');
  assert.equal(restoreHook(payload('SessionStart'), state, false), '');
  write([user('Never publish the private journal.', 'u1'), boundary('b2'), summary('Captured summary.')]);
  assert.equal(restoreHook(payload('SessionStart'), state, false), '');
  assert.equal(restoreHook('not json', state, false), '');
}));
test('consecutive compactions do not restore a fact twice or resurrect a reversed decision', () => fixture(({ state, write, payload }) => {
  const rows = [user('Never publish the private journal.', 'u1'), user('Decision: use port 4173 for the preview.', 'd1'), boundary('b1'), summary('First summary.')];
  write(rows); captureHook(payload('PostCompact', { compact_summary: 'First summary.' }), state);
  const first = restoreHook(payload('SessionStart'), state, false);
  assert.match(first, /private journal/);
  rows.push(user('Decision: use port 3000 for the preview instead.', 'd2'), boundary('b2'), summary('Second summary.'));
  write(rows); captureHook(payload('PostCompact', { compact_summary: 'Second summary.' }), state);
  const second = restoreHook(payload('SessionStart'), state, false);
  assert.ok(!second.includes('private journal'));
  assert.ok(!second.includes('4173'));
  assert.match(second, /3000/);
  rows.push(boundary('b3'), summary('Third summary.'));
  write(rows); captureHook(payload('PostCompact', { compact_summary: 'Third summary.' }), state);
  assert.equal(restoreHook(payload('SessionStart'), state, false), '');
}));
test('own restore marker, wrong session and invalid session paths cannot cross the cycle boundary', () => fixture(({ state, write, payload, dir }) => {
  write([user('Never publish the private journal.', 'u1'), boundary('b1'), summary('Retained text.'), user('<context-loss-check-restore>Generated preview</context-loss-check-restore>', 'injected')]);
  captureHook(payload('PostCompact', { compact_summary: 'Retained text.' }), state);
  assert.equal(restoreHook(payload('SessionStart'), state, false), '');
  const wrong = JSON.parse(payload('PostCompact', { compact_summary: 'Retained text.' })); wrong.session_id = '../outside';
  captureHook(JSON.stringify(wrong), state);
  assert.deepEqual(readdirSync(state), ['test-session.json']);
  assert.equal(readdirSync(dir).includes('outside.json'), false);
}));
test('CLI hook failures are nonblocking and state is explicitly opt in', () => fixture(({ dir, file, write, payload }) => {
  write([user('Keep the journal local.', 'u1'), boundary('b1'), summary('Text.')]);
  const blocked = join(dir, 'not-a-directory'); writeFileSync(blocked, 'sentinel');
  const r = spawnSync(process.execPath, ['dist/cli.js', 'capture', '--hook', '--state-dir', blocked], { input: payload('PostCompact', { compact_summary: 'Text.' }), encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.equal(readFileSync(blocked, 'utf8'), 'sentinel');
  const before = readFileSync(file, 'utf8');
  const noState = spawnSync(process.execPath, ['dist/cli.js', 'restore', '--hook'], { input: payload('SessionStart'), encoding: 'utf8' });
  assert.equal(noState.status, 0); assert.equal(noState.stdout, '');
  assert.equal(readFileSync(file, 'utf8'), before);
}));
