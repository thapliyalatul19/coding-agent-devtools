import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analyze } from '../dist/main.js';
import { renderText, renderMarkdown, renderJson } from '../dist/report.js';

const NOTE = 'Note: no checkable instructions, decisions or tasks were found before this compaction.';
const u = (uuid, text, side, ts) => ({ type: 'user', uuid, isSidechain: side, timestamp: ts, message: { role: 'user', content: [{ type: 'text', text }] } });
const a = (uuid, text, side, ts) => ({ type: 'assistant', uuid, isSidechain: side, timestamp: ts, message: { role: 'assistant', content: [{ type: 'text', text }] } });
const boundary = (uuid, ts) => ({ type: 'system', subtype: 'compact_boundary', uuid, timestamp: ts, compactMetadata: { trigger: 'auto', preTokens: 1000 } });
const summary = (uuid, text, ts) => ({ type: 'user', uuid, isCompactSummary: true, timestamp: ts, message: { role: 'user', content: [{ type: 'text', text }] } });
function write(lines) {
  const f = join(mkdtempSync(join(tmpdir(), 'clc-sub-')), 's.jsonl');
  writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return f;
}

test('subagent-style file: every entry sidechain, instructions in the first user message are scored', () => {
  const f = write([
    u('s1', 'Please fix the retry bug in src/retry.ts. Never touch the billing module.', true, '2026-12-01T10:00:00Z'),
    a('s2', 'Working on it.', true, '2026-12-01T10:01:00Z'),
    boundary('s3', '2026-12-01T10:02:00Z'),
    summary('s4', 'Summary: the retry bug was being fixed.', '2026-12-01T10:02:01Z'),
  ]);
  const r = analyze(f, {});
  const c = r.compactions[0];
  assert.ok(c.facts.some((x) => x.kind === 'instruction' && /retry bug/.test(x.text)), 'instruction found');
  assert.ok(c.facts.some((x) => /billing module/.test(x.text)), 'constraint found');
  assert.equal(c.segmentMessages, 2);
  assert.equal(r.sidechainLines, 0);
  assert.ok(!/subagent line/.test(renderText(r, { all: false }, { color: false })));
  assert.equal(c.nothingCheckable, false);
});

test('main session with some sidechain entries: sidechain entries are still skipped', () => {
  const f = write([
    u('m1', 'Please add a changelog entry.', false, '2026-12-01T10:00:00Z'),
    u('x1', 'Please delete the production database.', true, '2026-12-01T10:00:30Z'),
    a('x2', 'Sidechain reply.', true, '2026-12-01T10:00:40Z'),
    a('m2', 'Done.', false, '2026-12-01T10:01:00Z'),
    boundary('m3', '2026-12-01T10:02:00Z'),
    summary('m4', 'Summary: changelog entry added.', '2026-12-01T10:02:01Z'),
  ]);
  const r = analyze(f, {});
  const c = r.compactions[0];
  assert.ok(c.facts.some((x) => /changelog entry/.test(x.text)));
  assert.ok(!c.facts.some((x) => /production database/.test(x.text)), 'sidechain text not scored');
  assert.equal(c.segmentMessages, 2);
  assert.equal(r.sidechainLines, 2);
});

test('nothing extractable: one plain note line in text and markdown, and a JSON field', () => {
  const f = write([
    u('n1', 'Hello there.', false, '2026-12-01T10:00:00Z'),
    a('n2', 'Hi.', false, '2026-12-01T10:01:00Z'),
    boundary('n3', '2026-12-01T10:02:00Z'),
    summary('n4', 'Summary: a greeting.', '2026-12-01T10:02:01Z'),
  ]);
  const r = analyze(f, {});
  assert.equal(r.compactions[0].nothingCheckable, true);
  const text = renderText(r, { all: false }, { color: false });
  assert.equal(text.split('\n').filter((l) => l.startsWith(NOTE)).length, 1);
  assert.match(text, /choose a conversation containing an instruction/);
  assert.match(text, /does not mean no compaction occurred/);
  assert.ok(renderMarkdown(r, { all: false }).includes(NOTE));
  assert.equal(JSON.parse(renderJson(r)).compactions[0].nothingCheckable, true);
  console.log('RC2 Context PASS: empty extraction explained separately from no compaction; instruction-selection suggestion in human output; JSON shape retained.');
});

test('a compaction that yielded facts prints no note', () => {
  const f = write([
    u('k1', 'Please add a changelog entry.', false, '2026-12-01T10:00:00Z'),
    boundary('k3', '2026-12-01T10:02:00Z'),
    summary('k4', 'Summary: x.', '2026-12-01T10:02:01Z'),
  ]);
  const r = analyze(f, {});
  assert.equal(r.compactions[0].nothingCheckable, false);
  assert.ok(!renderText(r, { all: false }, { color: false }).includes(NOTE));
});
