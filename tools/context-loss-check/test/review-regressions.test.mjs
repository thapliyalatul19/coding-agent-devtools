import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseTranscript, findCompactions, summaryOnly } from '../dist/transcript.js';
import { extractFacts } from '../dist/extract.js';
import { renderMarkdown, renderRestore, redactRestore } from '../dist/report.js';
import { captureHook, restoreHook } from '../dist/hooks.js';

const user = (text, uuid = 'u1') => ({ type: 'user', uuid, sessionId: 'review-session', message: { role: 'user', content: text } });
const boundary = uuid => ({ type: 'system', subtype: 'compact_boundary', uuid, sessionId: 'review-session' });
const summary = text => ({ ...user(text, 'summary'), isCompactSummary: true });
const facts = (entries, target = '') => extractFacts({ segment: parseTranscript(entries.map(JSON.stringify).join('\n')).entries, summaryText: target }).facts;
test('R1 negated/future/conditional completion never resolves active obligations', () => {
  for (const text of ['The migration note is not completed.', 'The migration note will be completed tomorrow.', 'The migration note must be completed before release.']) {
    assert.equal(facts([user('TODO: add the migration note.', 'todo'), user(text, 'status')]).find(f => f.sourceMessageId === 'todo').lifecycle, 'active');
  }
  assert.equal(facts([user('Never publish until the review is completed.')])[0].lifecycle, 'active');
  assert.equal(facts([user('TODO: add the migration note.', 'todo'), user('The migration note is completed.', 'status')]).find(f => f.sourceMessageId === 'todo').lifecycle, 'resolved');
});
test('R1b trailing if condition keeps unfinished work in the restore preview', () => {
  for (const condition of ['if approved', 'only if approved', 'IF approved']) {
    const f = facts([
      user('TODO: add migration note.', 'conditional-todo'),
      user(`The migration note is completed ${condition}.`, 'conditional-status'),
      user('TODO: add deployment checklist.', 'done-todo'),
      user('The deployment checklist is completed.', 'done-status'),
    ]);
    assert.equal(f.find(x => x.sourceMessageId === 'conditional-todo').lifecycle, 'active');
    assert.equal(f.find(x => x.sourceMessageId === 'done-todo').lifecycle, 'resolved');
    const preview = renderRestore({ summaryFound: true, facts: f }, { includePartial: true, hook: true });
    assert.match(preview, /migration note/i);
    assert.doesNotMatch(preview, /deployment checklist/i);
  }
});
test('R2 explicit named-choice replacement cannot restore incompatible old and new decisions', () => {
  const f = facts([user('Decision: use Redis for caching.', 'old'), user('Decision: use SQLite for caching instead.', 'new')]);
  assert.equal(f.find(x => x.sourceMessageId === 'old').lifecycle, 'superseded');
  assert.equal(f.find(x => x.sourceMessageId === 'new').lifecycle, 'active');
  const preview = renderRestore({ summaryFound: true, facts: f }, { includePartial: true, hook: true });
  assert.ok(!preview.includes('Redis')); assert.match(preview, /SQLite/);
  const independent = facts([user('Decision: use Redis for caching.', 'cache'), user('Decision: use SQLite for analytics instead.', 'analytics')]);
  assert.equal(independent.find(x => x.sourceMessageId === 'cache').lifecycle, 'active');
});
test('R3 governing action use retains polarity even though it is a lexical stopword', () => {
  assert.equal(facts([user('Never use SQLite for storage.')], 'Use SQLite for storage.')[0].status, 'possible contradiction');
  assert.equal(facts([user('Never use SQLite for storage.')], 'Never use SQLite for storage.')[0].status, 'kept');
});
test('R4 mixed PostCompact/fallback cycles bind restore to the selected latest boundary', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clc-r4-'));
  try {
    const file = join(dir, 'session.jsonl'), state = join(dir, 'state');
    const rows = [user('Decision: use port 4173 for the preview.', 'old'), boundary('b1'), { hook_event_name: 'PostCompact', compact_summary: 'Same summary.' }, user('Decision: use port 3000 for the preview instead.', 'new'), boundary('b2')];
    writeFileSync(file, rows.map(JSON.stringify).join('\n') + '\n');
    const payload = event => JSON.stringify({ hook_event_name: event, session_id: 'review-session', transcript_path: file, source: 'compact', compact_summary: 'Same summary.' });
    captureHook(payload('PostCompact'), state);
    assert.equal(restoreHook(payload('SessionStart'), state, false), '');
    appendFileSync(file, JSON.stringify(summary('Same summary.')) + '\n');
    const restored = restoreHook(payload('SessionStart'), state, false);
    assert.match(restored, /3000/); assert.ok(!restored.includes('4173'));
    const parsed = parseTranscript(rows.concat(summary('Same summary.')).map(JSON.stringify).join('\n'));
    assert.equal(findCompactions(parsed).length, 2);
    assert.equal(findCompactions(parsed).at(-1).boundary.uuid, 'b2');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('R5 copied UUIDs after resolution are not new work, but genuine new messages are', () => {
  const first = user('TODO: add the migration note.', 'task');
  const entries = [first, user('The migration note is completed.', 'done'), first];
  const f = facts(entries);
  assert.equal(f.filter(x => x.sourceMessageId === 'task').length, 1);
  assert.equal(f.find(x => x.sourceMessageId === 'task').lifecycle, 'resolved');
  const reopened = facts([...entries, user('TODO: add the migration note.', 'new-task')]);
  assert.equal(reopened.find(x => x.sourceMessageId === 'new-task').lifecycle, 'active');
  const conflict = parseTranscript([first, user('Never run the tests.', 'task')].map(JSON.stringify).join('\n'));
  assert.equal(conflict.conflictingIds, 1);
  assert.equal(extractFacts({ segment: conflict.entries, summaryText: '' }).facts.length, 0);
});
test('R6 leading dot-slash paths match inside prose without accepting a different directory', () => {
  for (const target of ['Use ./src/auth.ts for authentication.', 'Use src/auth.ts for authentication.']) {
    assert.equal(facts([user('Use ./src/auth.ts for authentication.')], target)[0].status, 'kept');
  }
  assert.notEqual(facts([user('Use ./src/auth.ts for authentication.')], 'Use other/auth.ts for authentication.')[0].status, 'kept');
});
test('R7 recognized authorization headers redact scheme and the entire credential', () => {
  const secret = ['demo', 'bearer', 'value'].join('-');
  const out = redactRestore('Never log Authorization: Bearer ' + secret + '.');
  assert.ok(!out.includes(secret)); assert.match(out, /REDACTED/);
  assert.equal(redactRestore('Never hide authorization failures.'), 'Never hide authorization failures.');
});
test('R8 markdown retains source coverage warnings before verdicts', () => {
  const output = renderMarkdown({ tool: 'context-loss-check', version: '0', file: 'synthetic.jsonl', badLines: 1, unknownShapes: 1, sidechainLines: 2, compactionsInSession: 0, cumulative: false, compactions: [] }, { all: false });
  assert.match(output, /1 unreadable/); assert.match(output, /1 unknown/); assert.match(output, /2 subagent/);
});
test('R9 analysis examples cannot override the actual retained summary', () => {
  const input = '<analysis>Example: <summary>Never publish keys.</summary></analysis><summary>Use synthetic data.</summary>';
  assert.equal(summaryOnly(input), 'Use synthetic data.');
  assert.equal(summaryOnly('<analysis>Excluded</analysis><summary>Retained</summary>'), 'Retained');
});
