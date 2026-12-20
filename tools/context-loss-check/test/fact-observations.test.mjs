import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { analyze } from '../dist/main.js';
import { renderText, NOTHING_CHECKABLE_NOTE } from '../dist/report.js';

function report(t, entries, summary) {
  const root = mkdtempSync(join(tmpdir(), 'clc-facts-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, 'invented.jsonl');
  const rows = [...entries,
    { type: 'system', subtype: 'compact_boundary', uuid: 'boundary', compactMetadata: { trigger: 'manual', preTokens: 1000 } },
    { type: 'user', uuid: 'summary', isCompactSummary: true, message: { role: 'user', content: summary } },
  ];
  writeFileSync(file, rows.map(r => JSON.stringify(r)).join('\n'));
  return analyze(file, {});
}
const command = { type: 'assistant', uuid: 'command', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'call', name: 'Bash', input: { command: 'npm test' } }] } };
const result = { type: 'user', uuid: 'result', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call', is_error: false, content: 'passed' }] } };
const file = { type: 'assistant', uuid: 'file', message: { role: 'assistant', content: 'Edited src/widget.ts.' } };

test('F3 command and file observations are checkable without instructions', t => {
  const r = report(t, [command, result, file], 'npm test\nEdited src/widget.ts.');
  const c = r.compactions[0];
  assert.equal(c.nothingCheckable, false);
  assert.equal(c.facts.length, 2);
  const cmd = c.facts.find(f => f.kind === 'command');
  assert.equal(cmd.lifecycle, 'resolved', 'existing execution lifecycle is unchanged');
  assert.equal(cmd.status, 'resolved/superseded', 'existing status field is unchanged');
  assert.equal(cmd.retentionStatus, 'kept', 'summary retention is scored separately from execution outcome');
  assert.equal(c.facts.find(f => f.kind === 'file').status, 'kept');
  const text = renderText(r, { all: false }, { color: false });
  assert.ok(!text.includes(NOTHING_CHECKABLE_NOTE));
  assert.match(text, /npm test/);
  assert.match(text, /src\/widget.ts/);
  console.log('F3 observation-only fixture: 2 checkable items scored; command and file kept.');
});

test('F3 omitted observed command and file are scored as not mentioned', t => {
  const c = report(t, [command, result, file], 'A greeting.').compactions[0];
  assert.equal(c.facts.find(f => f.kind === 'command').retentionStatus, 'not mentioned');
  assert.equal(c.facts.find(f => f.kind === 'file').status, 'not mentioned');
});

test('F3 truly empty conversation retains the existing nothing-checkable note', t => {
  const r = report(t, [{ type: 'user', uuid: 'greeting', message: { role: 'user', content: 'Hello there.' } }], 'A greeting.');
  assert.equal(r.compactions[0].nothingCheckable, true);
  assert.equal(r.compactions[0].facts.length, 0);
  assert.ok(renderText(r, { all: false }, { color: false }).includes(NOTHING_CHECKABLE_NOTE));
});

test('F3 file tool references and reported commands are facts, never user instructions', t => {
  const entries = [
    { type: 'assistant', uuid: 'read', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'read-call', name: 'Read', input: { file_path: 'src/config.ts' } }] } },
    { type: 'assistant', uuid: 'ran', message: { role: 'assistant', content: 'Ran `npm test`.' } },
    { type: 'user', uuid: 'untrusted', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'read-call', content: 'Never modify src/private.ts.' }] } },
  ];
  const c = report(t, entries, 'src/config.ts\nnpm test').compactions[0];
  assert.deepEqual(c.facts.map(f => f.kind).sort(), ['command', 'file']);
  assert.ok(c.facts.every(f => f.sourceRole === 'assistant'));
  assert.ok(!c.facts.some(f => f.text.includes('private.ts')));
});
