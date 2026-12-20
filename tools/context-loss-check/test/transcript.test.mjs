import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTranscript, findCompactions, normalizeContent, resultText, messageCount, textOf } from '../dist/transcript.js';
import { mainSession, weird } from './helpers.mjs';

test('parses the main fixture: bad line counted, sidechain flagged, two compactions', () => {
  const t = parseTranscript(readFileSync(mainSession, 'utf8'));
  assert.equal(t.badLines, 1);
  assert.equal(t.sessionId, '7c1e4b52-9a0d-4f3e-8b21-5d6a0c9e1f42');
  assert.equal(t.cwd, '/home/dev/shop-api');
  assert.equal(t.entries.filter((e) => e.isSidechain).length, 2);
  const c = findCompactions(t);
  assert.equal(c.length, 2);
  assert.deepEqual(c.map((x) => [x.index, x.total, x.trigger, x.preTokens]), [[1, 2, 'manual', 48210], [2, 2, 'auto', 167400]]);
  assert.ok(c[0].summary && c[1].summary);
  assert.match(c[0].summaryText, /PAY-482/);
  assert.match(c[1].summaryText, /withRetry/); // block-array summary content
  // Prior generated summaries are excluded from the segment and never become source facts
  assert.ok(!c[1].segment.some((e) => e.isCompactSummary));
  assert.ok(!c[1].segment.some((e) => /Never commit/.test(textOf(e))));
});

test('cumulative segments start at the beginning of the session', () => {
  const t = parseTranscript(readFileSync(mainSession, 'utf8'));
  const c = findCompactions(t, { cumulative: true });
  assert.ok(c[1].segment.some((e) => /Never commit/.test(textOf(e))));
  assert.ok(messageCount(c[1].segment) > messageCount(findCompactions(t)[1].segment));
});

test('tolerates unknown and malformed shapes', () => {
  const t = parseTranscript(readFileSync(weird, 'utf8'));
  assert.equal(t.badLines, 2); // a JSON array and a bare number
  assert.ok(t.entries.some((e) => e.type === 'progress'));
  const c = findCompactions(t);
  assert.equal(c.length, 2);
  assert.equal(c[0].trigger, 'unknown');
  assert.equal(c[0].preTokens, undefined);
  assert.equal(c[1].preTokens, undefined); // non-numeric preTokens ignored
  assert.equal(c[1].summary, undefined);
});

test('normalizeContent and resultText handle strings, blocks and junk', () => {
  assert.deepEqual(normalizeContent('hi'), [{ type: 'text', text: 'hi' }]);
  assert.deepEqual(normalizeContent(null), []);
  assert.deepEqual(normalizeContent(42), []);
  const b = normalizeContent(['s', { type: 'x' }, { nope: 1 }, { type: 'tool_result', tool_use_id: 't', content: 'c', is_error: true }]);
  assert.equal(b.length, 3);
  assert.equal(b[2].is_error, true);
  assert.equal(resultText([{ type: 'text', text: 'a' }, { type: 'image' }, 'b']), 'a\nb');
  assert.equal(resultText(undefined), '');
});
