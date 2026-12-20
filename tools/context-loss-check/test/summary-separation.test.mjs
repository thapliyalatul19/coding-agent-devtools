import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as tr from '../dist/transcript.js';
import { analyze } from '../dist/main.js';
import { renderJson, renderText, renderMarkdown } from '../dist/report.js';

const NOTE = 'Note: the summary could not be separated from the analysis; the whole compaction text was scored.';
const sep = (t) => tr.separateSummary(t);

test('S1 tag names in backticks inside the analysis are text, not wrappers', () => {
  const input = '<analysis>I will write an `<analysis>` block and a `<summary>` block.</analysis>\n<summary>Keep PAY-482 open.</summary>';
  assert.deepEqual(sep(input), { summary: 'Keep PAY-482 open.', separated: true });
  assert.equal(tr.summaryOnly(input), 'Keep PAY-482 open.');
});
test('S1b backticked wrapper names inside the summary or after the analysis are text', () => {
  const inSummary = '<analysis>Thinking.</analysis>\n<summary>The output has an `<analysis>` block and a `<summary>` block. Keep PAY-482.</summary>';
  const r = sep(inSummary);
  assert.equal(r.separated, true); assert.match(r.summary, /^The output has an `<analysis>` block/); assert.match(r.summary, /PAY-482\.$/);
  const closeMention = '<analysis>Use `</analysis>` to close.</analysis><summary>Real.</summary>';
  assert.deepEqual(sep(closeMention), { summary: 'Real.', separated: true });
});
test('S2 tag names inside a fenced code block are text, not wrappers', () => {
  const input = '<analysis>Example:\n```\n</analysis>\n```\nmore thinking</analysis><summary>Real summary.</summary>';
  assert.deepEqual(sep(input), { summary: 'Real summary.', separated: true });
  const tilde = '<analysis>Example:\n~~~xml\n</analysis>\n~~~\nmore</analysis><summary>Real summary.</summary>';
  assert.deepEqual(sep(tilde), { summary: 'Real summary.', separated: true });
});
test('S2b a fenced block inside the summary stays part of the summary', () => {
  const input = '<summary>Use this:\n```\n<summary>x\n```\nend</summary>';
  const r = sep(input);
  assert.equal(r.separated, true);
  assert.match(r.summary, /^Use this:/); assert.match(r.summary, /end$/);
});
test('S3 no wrapper at all returns the text, separated', () => {
  assert.deepEqual(sep('Plain text with no wrapper.'), { summary: 'Plain text with no wrapper.', separated: true });
});
test('S4 two summary blocks: the last one wins', () => {
  assert.deepEqual(sep('<summary>First.</summary> noise <summary>Last.</summary>'), { summary: 'Last.', separated: true });
});
test('S5 three opens and one close: the nearest open to the close is the block', () => {
  const r = sep('<summary>a <summary>b <summary>c</summary>');
  assert.equal(r.summary, 'c'); assert.equal(r.separated, true);
});
test('S5b unseparable input returns the whole raw text and says so', () => {
  assert.deepEqual(sep('<summary>broken'), { summary: '<summary>broken', separated: false });
  assert.deepEqual(sep('<analysis>private block only</analysis>'), { summary: '<analysis>private block only</analysis>', separated: false });
  assert.deepEqual(sep('<summary>  </summary> body text'), { summary: '<summary>  </summary> body text', separated: false });
});
test('S5c never empty for a non-empty input', () => {
  const inputs = ['<summary>broken', '<analysis>x', '</analysis>', '<analysis>a</analysis>', '`<summary>`', '```\n<summary>\n```', '<analysis>`<analysis>`</analysis>', 'x', '<summary></summary>', '<summary>a</summary><analysis>'];
  for (const i of inputs) assert.ok(sep(i).summary.length > 0, JSON.stringify(i));
  assert.equal(sep('   \n').summary, '');
});
test('S6 report text, markdown and JSON carry the note when not separated', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clc-sep-'));
  try {
    const mk = (summary) => join(dir, summary.length + '.jsonl');
    const write = (summary) => {
      const f = mk(summary);
      writeFileSync(f, [{ type: 'user', uuid: 'u1', message: { role: 'user', content: 'Always keep marker KX-7731 in notes.' } },
        { hook_event_name: 'PostCompact', compact_summary: summary }].map((x) => JSON.stringify(x)).join('\n') + '\n');
      return f;
    };
    const bad = analyze(write('<summary>broken KX-7731'), { last: true });
    assert.equal(bad.compactions[0].summaryFound, true);
    assert.match(renderText(bad, { all: true }, { color: false }), new RegExp(NOTE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.ok(renderMarkdown(bad, { all: true }).includes(NOTE));
    const j = JSON.parse(renderJson(bad));
    assert.equal(j.compactions[0].summarySeparated, false);
    assert.equal(j.compactions[0].summaryNote, NOTE);
    const good = analyze(write('<analysis>x</analysis><summary>Fine KX-7731.</summary>'), { last: true });
    assert.ok(!renderText(good, { all: true }, { color: false }).includes('could not be separated'));
    assert.ok(!renderMarkdown(good, { all: true }).includes('could not be separated'));
    assert.equal(JSON.parse(renderJson(good)).compactions[0].summarySeparated, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
