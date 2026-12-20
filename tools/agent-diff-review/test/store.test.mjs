import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, unlinkSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildFixture, write, CART } from '../scripts/fixture.mjs';
import {
  takeBaseline, changesSince, chooseBaseline, effectiveFiles, compareHashes, keepContent, resetKept, baselineContent, pruneBaselines, markReviewedIfClean,
} from '../dist/baseline.js';
import { computeHunks, keepHunk } from '../dist/hunks.js';
import { Store, projectKey, defaultStoreRoot } from '../dist/store.js';
import { DEFAULT_LIMITS } from '../dist/scan.js';

function setup() {
  const fx = buildFixture();
  const store = new Store(fx.project, fx.store);
  const b = store.withLock(() => takeBaseline(fx.project, store, { source: 'claude-code', kind: 'prompt', label: 'prompt: add discount', session: 's1', turn: 'p1' }));
  return { fx, store, b, done: () => rmSync(fx.base, { recursive: true, force: true }) };
}

test('baseline skips gitignored files, .git and node_modules, and lives outside the project', () => {
  const { fx, store, b, done } = setup();
  try {
    const m = store.readManifest(b.id);
    const paths = Object.keys(m.files).sort();
    assert.deepEqual(paths, ['.gitignore', 'README.md', 'assets/logo.png', 'scripts/old-deploy.sh', 'src/cart.js', 'src/checkout.js']);
    assert.ok(store.dir.startsWith(fx.store));
    assert.ok(!readdirSync(fx.project).includes('.agent-diff-review'));
  } finally { done(); }
});

test('changesSince finds added, modified and deleted files, and ignores ignored ones', () => {
  const { fx, store, b, done } = setup();
  try {
    write(fx.project, 'src/cart.js', CART.replace('return sum;', 'return sum * 0.9;'));
    write(fx.project, 'src/discount.js', 'export const RATE = 0.9;\n');
    unlinkSync(join(fx.project, 'scripts/old-deploy.sh'));
    write(fx.project, 'debug.log', 'more noise\n');
    write(fx.project, 'node_modules/x/index.js', 'x\n');
    const set = changesSince(fx.project, store, b.id);
    assert.deepEqual(set.changes, [
      { path: 'scripts/old-deploy.sh', status: 'deleted' },
      { path: 'src/cart.js', status: 'modified' },
      { path: 'src/discount.js', status: 'added' },
    ]);
    assert.equal(baselineContent(store, b.id, 'src/cart.js').toString(), CART);
    assert.equal(baselineContent(store, b.id, 'src/discount.js'), undefined);
  } finally { done(); }
});

test('a file that grows past the size limit shows as too large, not deleted', () => {
  const { fx, store, b, done } = setup();
  try {
    write(fx.project, 'README.md', 'x'.repeat(3000));
    write(fx.project, 'big.bin', Buffer.alloc(3000, 1));
    const set = changesSince(fx.project, store, b.id, { ...DEFAULT_LIMITS, maxFileBytes: 1000 });
    assert.deepEqual(set.changes, [
      { path: 'README.md', status: 'modified', tooLarge: true },
      { path: 'big.bin', status: 'added', tooLarge: true },
    ]);
  } finally { done(); }
});

test('Keep (whole file) removes a change from the list; reset brings it back', () => {
  const { fx, store, b, done } = setup();
  try {
    write(fx.project, 'src/discount.js', 'export const RATE = 0.9;\n');
    unlinkSync(join(fx.project, 'src/checkout.js'));
    assert.equal(changesSince(fx.project, store, b.id).changes.length, 2);
    keepContent(store, b.id, 'src/discount.js', Buffer.from('export const RATE = 0.9;\n'));
    keepContent(store, b.id, 'src/checkout.js', undefined);
    assert.deepEqual(changesSince(fx.project, store, b.id).changes, []);
    resetKept(store, b.id);
    assert.equal(changesSince(fx.project, store, b.id).changes.length, 2);
  } finally { done(); }
});

test('Keep one hunk: the file stays changed with only the other hunk left', () => {
  const { fx, store, b, done } = setup();
  try {
    const cur = CART.replace('let sum = 0;', 'let sum = 0; // cents').replace('return items.length;', 'return items.reduce((n, i) => n + i.qty, 0);');
    write(fx.project, 'src/cart.js', cur);
    const base = baselineContent(store, b.id, 'src/cart.js').toString();
    const hunks = computeHunks(base, cur);
    assert.equal(hunks.length, 2);
    keepContent(store, b.id, 'src/cart.js', Buffer.from(keepHunk(base, hunks[0])));
    assert.deepEqual(changesSince(fx.project, store, b.id).changes, [{ path: 'src/cart.js', status: 'modified' }]);
    const left = computeHunks(baselineContent(store, b.id, 'src/cart.js').toString(), cur);
    assert.equal(left.length, 1);
    assert.match(left[0].added[0], /reduce/);
    keepContent(store, b.id, 'src/cart.js', Buffer.from(keepHunk(baselineContent(store, b.id, 'src/cart.js').toString(), left[0])));
    assert.deepEqual(changesSince(fx.project, store, b.id).changes, []);
  } finally { done(); }
});

test('chooseBaseline: latest prompt, session start, manual, oldest and a pinned id', () => {
  const list = [
    { id: 1, kind: 'prompt', session: 'a' }, { id: 2, kind: 'manual' }, { id: 3, kind: 'prompt', session: 'b' },
    { id: 4, kind: 'prompt', session: 'b' }, { id: 5, kind: 'prompt', session: 'b' },
  ];
  assert.equal(chooseBaseline(list, 'latestPrompt').id, 5);
  assert.equal(chooseBaseline(list).id, 3, 'unreviewed with no review yet: start of the newest session');
  assert.equal(chooseBaseline(list, 'unreviewed', undefined, 4).id, 4, 'unreviewed: the reviewed baseline');
  assert.equal(chooseBaseline(list.filter(b => b.id !== 2), 'unreviewed', undefined, 2).id, 3, 'reviewed one pruned: the next one');
  assert.equal(chooseBaseline(list, 'sessionStart').id, 3);
  assert.equal(chooseBaseline(list, 'latestManual').id, 2);
  assert.equal(chooseBaseline(list, 'oldest').id, 1);
  assert.equal(chooseBaseline(list, 'latestPrompt', 4).id, 4);
  assert.equal(chooseBaseline(list, 'latestPrompt', 99).id, 5);
  assert.equal(chooseBaseline([]), undefined);
  assert.equal(chooseBaseline([{ id: 1, kind: 'prompt' }], 'latestManual').id, 1);
});

test('latest non-restored marker does not inherit an older session identity', () => {
  const { fx, store, b, done } = setup();
  try {
    store.core.addTurn({ time: new Date().toISOString(), source: 'codex', label: 'anonymous marker', snap: b.id });
    const latest = store.readIndex().find(x => x.id === b.id);
    assert.equal(latest.label, 'anonymous marker');
    assert.equal(latest.source, 'codex');
    assert.equal(latest.session, undefined);
    assert.equal(latest.turn, undefined);
  } finally { done(); }
});

test('effectiveFiles and compareHashes', () => {
  const m = { files: { a: { h: '1' }, b: { h: '2' }, c: { h: '3' } } };
  assert.deepEqual(effectiveFiles(m, { a: { h: '9' }, b: { deleted: true }, d: { h: '4' } }), { a: '9', c: '3', d: '4' });
  assert.deepEqual(compareHashes({ a: '1', b: '2' }, { a: '1', b: '3', c: '4' }), [
    { path: 'b', status: 'modified' }, { path: 'c', status: 'added' },
  ]);
  assert.deepEqual(compareHashes({ a: '1' }, {}, new Set(['a'])), [{ path: 'a', status: 'modified', tooLarge: true }]);
  assert.deepEqual(compareHashes({}, { a: '1' }, new Set(), new Set(['a'])), [{ path: 'a', status: 'modified', tooLarge: true }]);
});

test('prune keeps the newest baselines and the blobs that kept entries still use', () => {
  const { fx, store, b, done } = setup();
  try {
    keepContent(store, b.id, 'notes.txt', Buffer.from('kept only here\n'));
    for (let i = 0; i < 3; i++) {
      write(fx.project, 'README.md', `# Shop app v${i}\n`);
      store.withLock(() => takeBaseline(fx.project, store, { source: 'codex', kind: 'prompt' }));
    }
    assert.equal(store.readIndex().length, 4);
    const removed = pruneBaselines(store, 2);
    assert.deepEqual(removed, [1, 2]);
    assert.deepEqual(store.readIndex().map(x => x.id), [3, 4]);
    assert.equal(store.readKept()['1'], undefined);
    assert.equal(baselineContent(store, 4, 'README.md').toString(), '# Shop app v2\n');
    assert.equal(baselineContent(store, 4, 'src/cart.js').toString(), CART);
  } finally { done(); }
});

test('project key matches canonical Undo on the host; store defaults to the shared root', () => {
  const root='/Work/App';
  assert.equal(projectKey(root),new Store(root).core.dir.split(/[\\/]/).at(-1));
  assert.match(projectKey('/x'), /^[0-9a-f]{16}$/);
  assert.equal(defaultStoreRoot({CODEX_UNDO_HOME:'/tmp/shared',AGENT_DIFF_REVIEW_HOME:'/tmp/legacy'}),resolve('/tmp/shared'));
  assert.equal(defaultStoreRoot({AGENT_DIFF_REVIEW_HOME:'/tmp/legacy'}),resolve('/tmp/legacy'));
  assert.match(defaultStoreRoot({}),/\.codex-undo$/);
});

test('comments survive a broken file and are saved atomically', () => {
  const { store, done } = setup();
  try {
    writeFileSync(store.commentsFile, '{broken');
    assert.deepEqual(store.readComments(), []);
    store.writeComments([{ id: '1', path: 'a.js', line: 2, text: 'hi', time: 'x' }, { nope: true }]);
    assert.deepEqual(store.readComments().map(c => c.id), ['1']);
    assert.ok(existsSync(store.commentsFile));
  } finally { done(); }
});

test('finishing a review marks it; kept changes get a fresh baseline; later prompts add up', () => {
  const { fx, store, b, done } = setup();
  try {
    const o = (id, changes) => ({ mode: 'unreviewed', changes, id });
    assert.equal(markReviewedIfClean(fx.project, store, o(b.id, 2)), undefined, 'changes left: no mark');
    assert.equal(markReviewedIfClean(fx.project, store, { ...o(b.id, 0), mode: 'latestPrompt' }), undefined);
    assert.equal(markReviewedIfClean(fx.project, store, o(b.id, 0)), b.id);
    assert.equal(markReviewedIfClean(fx.project, store, o(b.id, 0)), undefined, 'already marked');
    // Prompt 2 changes a file; prompt 3 starts before review; the review still covers prompt 2.
    write(fx.project, 'src/rate.js', 'export const RATE = 0.9;\n');
    store.withLock(() => takeBaseline(fx.project, store, { source: 'codex', kind: 'prompt', session: 's2' }));
    assert.equal(chooseBaseline(store.readIndex(), 'unreviewed', undefined, store.readReviewed()).id, b.id);
    keepContent(store, b.id, 'src/rate.js', Buffer.from('export const RATE = 0.9;\n'));
    assert.deepEqual(changesSince(fx.project, store, b.id).changes, []);
    const marked = markReviewedIfClean(fx.project, store, o(b.id, 0));
    assert.equal(marked, 3);
    assert.equal(store.readIndex().at(-1).label, 'review finished');
    assert.deepEqual(changesSince(fx.project, store, marked).changes, []);
    assert.deepEqual(pruneBaselines(store, 1), [1, 2]);
    assert.ok(store.hasManifest(3));
  } finally { done(); }
});
