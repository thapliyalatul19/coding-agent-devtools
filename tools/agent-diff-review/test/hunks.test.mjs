import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitKeep, diffLines, isBinary } from '../dist/diff.js';
import { computeHunks, keepHunk, undoHunkEdit, applyEdit, hunkLine, unifiedDiff, lineStat, findHunk } from '../dist/hunks.js';

const BASE = 'a\nb\nc\nd\ne\nf\ng\n';
const CUR = 'a\nB\nc\nd\ne\nf\ng\nh\n';

test('splitKeep keeps line endings and joins back exactly', () => {
  for (const t of ['', 'x', 'x\n', 'a\r\nb\nc', '\n\n', 'one\r\ntwo\r\n']) assert.equal(splitKeep(t).join(''), t);
  assert.deepEqual(splitKeep('a\r\nb'), ['a\r\n', 'b']);
});

test('isBinary spots NUL bytes', () => {
  assert.equal(isBinary(Buffer.from('plain text')), false);
  assert.equal(isBinary(Buffer.from([65, 0, 66])), true);
});

test('hunks give positions on both sides', () => {
  const h = computeHunks(BASE, CUR);
  assert.equal(h.length, 2);
  assert.deepEqual([h[0].aStart, h[0].aLen, h[0].bStart, h[0].bLen], [1, 1, 1, 1]);
  assert.deepEqual(h[0].removed, ['b\n']);
  assert.deepEqual(h[0].added, ['B\n']);
  assert.deepEqual([h[1].aStart, h[1].aLen, h[1].bStart, h[1].bLen], [7, 0, 7, 1]);
  assert.equal(findHunk(h, h[1].id), h[1]);
});

test('keep one hunk moves only it into the baseline', () => {
  const [h1] = computeHunks(BASE, CUR);
  const newBase = keepHunk(BASE, h1);
  assert.equal(newBase, 'a\nB\nc\nd\ne\nf\ng\n');
  const left = computeHunks(newBase, CUR);
  assert.equal(left.length, 1);
  assert.deepEqual(left[0].added, ['h\n']);
});

test('keep the second hunk without the first', () => {
  const h = computeHunks(BASE, CUR);
  const newBase = keepHunk(BASE, h[1]);
  assert.equal(newBase, BASE + 'h\n');
  assert.deepEqual(computeHunks(newBase, CUR).map(x => x.added), [['B\n']]);
});

test('undo one hunk restores only its lines in the working text', () => {
  const h = computeHunks(BASE, CUR);
  const e = undoHunkEdit(CUR, h[0]);
  const after = applyEdit(CUR, e);
  assert.equal(after, 'a\nb\nc\nd\ne\nf\ng\nh\n');
  assert.equal(computeHunks(BASE, after).length, 1);
  const e2 = undoHunkEdit(after, computeHunks(BASE, after)[0]);
  assert.equal(applyEdit(after, e2), BASE);
});

test('a missing final newline and CRLF lines are kept exactly', () => {
  const base = 'x\r\ny\r\nz';
  const cur = 'x\r\nY\r\nz\n';
  const h = computeHunks(base, cur);
  let b = base;
  for (const hh of [...h].reverse()) b = keepHunk(b, hh);
  assert.equal(b, cur);
  let c = cur;
  while (computeHunks(base, c).length) c = applyEdit(c, undoHunkEdit(c, computeHunks(base, c)[0]));
  assert.equal(c, base);
});

test('pure insertions and deletions at the start and end', () => {
  const base = 'm\nn\n';
  const cur = 'top\nm\n';
  const h = computeHunks(base, cur);
  assert.deepEqual(h.map(x => [x.aLen, x.bLen]), [[0, 1], [1, 0]]);
  assert.equal(applyEdit(cur, undoHunkEdit(cur, h[1])), 'top\nm\nn\n');
  assert.equal(keepHunk(base, h[0]), 'top\nm\nn\n');
  assert.equal(hunkLine(h[1], 1), 0);
});

test('identical hunk content gets distinct ids', () => {
  const h = computeHunks('a\nx\nb\nx\nc\n', 'a\ny\nb\ny\nc\n');
  assert.equal(h.length, 2);
  assert.notEqual(h[0].id, h[1].id);
  assert.equal(h[0].id.split('-')[0], h[1].id.split('-')[0]);
});

test('new and emptied files are one hunk each', () => {
  assert.deepEqual(computeHunks('', 'a\nb\n').map(h => [h.aLen, h.bLen]), [[0, 2]]);
  const h = computeHunks('a\nb\n', '');
  assert.deepEqual(h.map(x => [x.aLen, x.bLen]), [[2, 0]]);
  assert.equal(applyEdit('', undoHunkEdit('', h[0])), 'a\nb\n');
});

test('random edits: keeping every hunk gives the current text, undoing every hunk gives the baseline', () => {
  let seed = 7;
  const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  for (let round = 0; round < 150; round++) {
    const base = Array.from({ length: rnd(15) }, () => `l${rnd(6)}${rnd(3) ? '\n' : '\r\n'}`).join('') + (rnd(2) ? 'tail' : '');
    const lines = splitKeep(base);
    const cur = lines.flatMap(l => { const r = rnd(5); return r === 0 ? [] : r === 1 ? [l, `new${rnd(9)}\n`] : r === 2 ? [`chg${rnd(9)}\n`] : [l]; }).join('') + (rnd(3) ? '' : 'end\n');
    const hunks = computeHunks(base, cur);
    let b = base;
    for (const h of [...hunks].reverse()) b = keepHunk(b, h);
    assert.equal(b, cur, `keep all, round ${round}`);
    // Undo in a random order, recomputing hunks each time (as the extension does).
    let c = cur, guard = 0;
    for (let hs = computeHunks(base, c); hs.length; hs = computeHunks(base, c)) {
      c = applyEdit(c, undoHunkEdit(c, hs[rnd(hs.length)]));
      assert.ok(++guard < 100);
    }
    assert.equal(c, base, `undo all, round ${round}`);
  }
});

test('diff gives up (null) past its cost limit', () => {
  const a = Array.from({ length: 400 }, (_, i) => `a${i}\n`).join('');
  const b = Array.from({ length: 400 }, (_, i) => `b${i}\n`).join('');
  assert.equal(computeHunks(a, b, 1000), null);
  assert.ok(diffLines(splitKeep(a), splitKeep(b)));
});

test('unified diff marks a missing newline; lineStat counts lines', () => {
  const d = unifiedDiff('a\nb', 'a\nc\n', 'a/f', 'b/f');
  assert.deepEqual(d, ['--- a/f', '+++ b/f', '@@ -1,2 +1,2 @@', ' a', '-b', '\\ No newline at end of file', '+c']);
  assert.deepEqual(lineStat(BASE, CUR), { added: 2, removed: 1 });
});
