// Synthetic development corpus only. Labels were prepared independently of this implementation.
import { readFileSync } from 'node:fs';
import { parseTranscript } from '../dist/transcript.js';
import { extractFacts } from '../dist/extract.js';
const corpus = JSON.parse(readFileSync(new URL('../fixtures/handoff-corpus.json', import.meta.url), 'utf8'));
const cases = corpus.cases.map(c => {
  const parsed = parseTranscript(c.transcript.map(JSON.stringify).join('\n'));
  const actual = extractFacts({ segment: parsed.entries, summaryText: c.handoff }).facts;
  const rows = c.expected.map(e => {
    const f = actual.find(f => f.sourceMessageId === e.source_message_id && f.text === e.fact_text) ?? actual.find(f => f.sourceMessageId === e.source_message_id);
    return { message: e.source_message_id, expected: e.expected_verdict, expectedLifecycle: e.lifecycle,
      actual: f?.status ?? 'not extracted', lifecycle: f?.lifecycle ?? null,
      pass: f?.status === e.expected_verdict && f?.lifecycle === e.lifecycle };
  });
  const unexpected = actual.filter(f => !c.expected.some(e => e.source_message_id === f.sourceMessageId));
  return { id: c.id, pass: rows.every(r => r.pass) && unexpected.length === 0, rows,
    unexpected: unexpected.map(f => ({ message: f.sourceMessageId, kind: f.kind, status: f.status })),
    missingActive: actual.filter(f => f.lifecycle === 'active' && f.status === 'not mentioned').map(f => f.sourceMessageId) };
});
console.log(JSON.stringify({ corpus: 'independent synthetic development cases; not live or held-out', cases }, null, 2));
process.exitCode = cases.every(c => c.pass) ? 0 : 1;
