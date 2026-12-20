import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReviewPrompt, newComment, sanitize, terminalText, bracketedPaste, rankTerminals, PROMPT_HEADER } from '../dist/review.js';
import {
  encodeBaselineQuery, decodeBaselineQuery, relPath, decodeText, encodeText, planFileUndo, statusBarText, changeDescription, baselinePickLabel,
} from '../dist/model.js';
import { join, resolve } from 'node:path';

const comments = [
  newComment('src/cart.js', 4, 'Use a named constant for the discount rate.', '  return sum * 0.9;'),
  newComment('README.md', 1, 'Mention the discount\nin the changelog too.'),
  newComment('src/cart.js', 2, 'Keep sum as an integer number of cents.', undefined, 3),
];

test('review prompt lists comments sorted by file and line, with code', () => {
  const p = buildReviewPrompt(comments);
  assert.equal(p.split('\n')[0], PROMPT_HEADER);
  assert.match(p, /1\. README\.md:1 — Mention the discount\n   in the changelog too\./);
  assert.match(p, /2\. src\/cart\.js:2-3 — Keep sum/);
  assert.match(p, /3\. src\/cart\.js:4 — Use a named constant[^\n]*\n   > {3}return sum \* 0\.9;/);
});

test('single-line prompt has no newline at all', () => {
  const p = buildReviewPrompt(comments, 'singleLine');
  assert.ok(!p.includes('\n'));
  assert.match(p, /^Please address these review comments: \(1\) README\.md:1 — Mention the discount in the changelog too\. \(2\)/);
});

test('no comments, no prompt', () => {
  assert.equal(buildReviewPrompt([]), '');
  assert.equal(terminalText([], 'singleLine'), '');
  assert.equal(buildReviewPrompt([{ ...comments[0], text: '   ' }]), '');
});

test('control characters cannot reach the terminal', () => {
  const evil = newComment('a.js', 1, 'ok\u001b[201~\u001b]0;x\u0007 then\r\nmore');
  assert.equal(evil.text, 'ok[201~]0;x then\nmore');
  assert.equal(sanitize('a\tb\u0000'), 'a  b');
  const t = terminalText([evil], 'bracketedPaste');
  assert.ok(t.startsWith('\u001b[200~') && t.endsWith('\u001b[201~'));
  assert.equal(t.split('\u001b').length - 1, 2, 'only our two paste markers contain ESC');
  assert.ok(!terminalText([evil], 'singleLine').includes('\n'));
  assert.equal(bracketedPaste('x'), '\u001b[200~x\u001b[201~');
});

test('newComment clamps lines and keeps at most 3 lines of code', () => {
  const c = newComment('x.ts', 0, ' fix ', 'a\nb\nc\nd', 0);
  assert.equal(c.line, 1);
  assert.equal(c.endLine, undefined);
  assert.equal(c.code, 'a\nb\nc');
  assert.equal(c.text, 'fix');
  assert.match(c.id, /^[0-9a-f]{12}$/);
});

test('terminals named like an agent come first, then the active one', () => {
  assert.deepEqual(rankTerminals(['zsh', 'node', 'claude', 'Codex run'], 1), [2, 3, 1, 0]);
  assert.deepEqual(rankTerminals(['bash', 'zsh'], 1), [1, 0]);
  assert.deepEqual(rankTerminals([]), []);
});

test('baseline document URIs carry project and baseline', () => {
  const q = encodeBaselineQuery('/home/u/my app', 12);
  assert.deepEqual(decodeBaselineQuery(q), { root: '/home/u/my app', id: 12 });
  assert.deepEqual(decodeBaselineQuery(encodeBaselineQuery('C:\\x', 'empty')), { root: 'C:\\x', id: 'empty' });
  assert.equal(decodeBaselineQuery('root=/x&b=abc'), undefined);
  assert.equal(decodeBaselineQuery(''), undefined);
});

test('relPath is posix and refuses paths outside the project', () => {
  const root = resolve('/tmp/proj');
  assert.equal(relPath(root, join(root, 'src', 'a.ts')), 'src/a.ts');
  assert.equal(relPath(root, resolve('/tmp/other/a.ts')), undefined);
  assert.equal(relPath(root, root), undefined);
});

test('decodeText handles BOM and spots non-UTF-8 bytes', () => {
  const bom = decodeText(Buffer.from([0xef, 0xbb, 0xbf, 0x68, 0x69]));
  assert.deepEqual(bom, { text: 'hi', bom: true, utf8: true });
  assert.deepEqual(encodeText('hi', true), Buffer.from([0xef, 0xbb, 0xbf, 0x68, 0x69]));
  assert.equal(decodeText(Buffer.from([0x63, 0x61, 0x66, 0xe9])).utf8, false);
  assert.equal(decodeText(new Uint8Array(0)).text, '');
});

test('planFileUndo covers created, deleted, modified and unavailable files', () => {
  assert.deepEqual(planFileUndo('added', undefined), { action: 'delete' });
  assert.equal(planFileUndo('deleted', Buffer.from('x')).action, 'create');
  assert.equal(planFileUndo('modified', Buffer.from('x')).action, 'replace');
  assert.equal(planFileUndo('modified', undefined).action, 'unavailable');
  assert.equal(planFileUndo('modified', Buffer.from('x'), true).action, 'unavailable');
});

test('labels for the status bar, tree and picker', () => {
  assert.equal(statusBarText(1, true), '$(diff) 1 agent change');
  assert.equal(statusBarText(3, true), '$(diff) 3 agent changes');
  assert.equal(statusBarText(0, false), '$(diff) no agent baseline');
  assert.equal(changeDescription('src/a/b.ts', 'modified', { added: 3, removed: 1 }), 'M  src/a  +3 -1');
  assert.equal(changeDescription('x.png', 'added', null, 'binary'), 'A  binary');
  const now = Date.parse('2026-12-18T12:00:00Z');
  assert.equal(baselinePickLabel({ id: 4, time: '2026-12-18T11:55:00Z', label: 'prompt: fix', source: 'codex', kind: 'prompt' }, now), '#4 5 min ago · codex · prompt: fix');
});
