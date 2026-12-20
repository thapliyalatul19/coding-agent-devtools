import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, statSync, unlinkSync, renameSync, symlinkSync, writeFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixture, write } from '../scripts/fixture.mjs';
import { Store } from '../dist/store.js';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const isWin = process.platform === 'win32';

function runner(fx) {
  return (...args) => {
    const r = spawnSync(process.execPath, [cli, ...args, '--cwd', fx.project, '--store', fx.store, '--no-color'], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
    return r;
  };
}
const hook = (fx, input) => spawnSync(process.execPath, [cli, 'hook', '--agent', 'codex', '--store', fx.store], {
  input: JSON.stringify({ cwd: fx.project, session_id: 's1', ...input }), encoding: 'utf8',
});
const read = (fx, p) => readFileSync(join(fx.project, ...p.split('/')), 'utf8');
const has = (fx, p) => existsSync(join(fx.project, ...p.split('/')));
const blobCount = store => {
  const d = join(store.dir, 'blobs');
  return readdirSync(d).reduce((n, sub) => n + readdirSync(join(d, sub)).length, 0);
};

test('RC2 preview, cancel, apply and Redo preserve the expected manual-edit bytes', () => {
  const fx = buildFixture(), run = runner(fx);
  try {
    const before = read(fx, 'src/cart.js');
    agentTurn(fx, 'rc2', () => write(fx.project, 'src/cart.js', 'agent edit\n'));
    const capture = run('status');
    assert.match(capture.stdout, /capture\s+observed from codex at/);
    assert.match(capture.stdout, /latest\s+#\d+ at/);
    write(fx.project, 'src/cart.js', 'agent edit plus my later edit\n');
    const preview = run('undo', '--dry-run');
    assert.equal(preview.status, 0);
    assert.match(preview.stdout, /This also rolls back your edits since the snapshot\. Copy anything you want to keep first/);
    assert.match(preview.stdout, /src\/cart.js/);
    assert.equal(read(fx, 'src/cart.js'), 'agent edit plus my later edit\n');
    console.log('RC2 capture PASS: automatic capture observed with time, latest snapshot shown, rollback preview available by default.');
    const cancel = run('undo');
    assert.equal(cancel.status, 1);
    assert.equal(read(fx, 'src/cart.js'), 'agent edit plus my later edit\n');
    const apply = run('undo', '--yes');
    assert.equal(apply.status, 0);
    assert.equal(read(fx, 'src/cart.js'), before);
    assert.match(apply.stdout, /redo.*puts it back/);
    assert.equal(run('redo', '--yes').status, 0);
    assert.equal(read(fx, 'src/cart.js'), 'agent edit plus my later edit\n');
    console.log('RC2 Undo PASS: warning beside path, preview/cancel unchanged, apply restored baseline, Redo recovered later hand edits byte-for-byte.');
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

/** Simulates an agent turn: the turn hook, a tool hook, then the edits. */
function agentTurn(fx, turn, edits) {
  hook(fx, { hook_event_name: 'UserPromptSubmit', turn_id: turn, prompt: `turn ${turn}` });
  hook(fx, { hook_event_name: 'PreToolUse', turn_id: turn, tool_name: 'Bash', tool_input: { command: 'edit things' } });
  edits();
}

test('undo puts back modified, deleted and renamed files and removes created ones', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    const before = { cart: read(fx, 'src/cart.js'), readme: read(fx, 'README.md') };
    agentTurn(fx, 't1', () => {
      write(fx.project, 'src/cart.js', 'export const total = () => 0;\n');
      unlinkSync(join(fx.project, 'README.md'));
      renameSync(join(fx.project, 'src/checkout.js'), join(fx.project, 'src/pay.js'));
      write(fx.project, 'src/new/helper.js', 'export {};\n');
    });
    const r = run('undo', '--yes');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(read(fx, 'src/cart.js'), before.cart);
    assert.equal(read(fx, 'README.md'), before.readme);
    assert.ok(has(fx, 'src/checkout.js'));
    assert.ok(!has(fx, 'src/pay.js'));
    assert.ok(!has(fx, 'src/new/helper.js'));
    assert.ok(!has(fx, 'src/new'), 'empty folder left by the agent is removed');
  } finally { fx.cleanup(); }
});

test('binary files round-trip byte for byte', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    const orig = readFileSync(join(fx.project, 'assets/logo.png'));
    agentTurn(fx, 't1', () => write(fx.project, 'assets/logo.png', Buffer.from([0, 1, 2, 255, 254, 0])));
    const d = run('diff');
    assert.match(d.stdout, /Binary file assets\/logo\.png changed/);
    run('undo', '--yes');
    assert.deepEqual(readFileSync(join(fx.project, 'assets/logo.png')), orig);
  } finally { fx.cleanup(); }
});

test('the exec bit is restored', { skip: isWin }, () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'scripts/deploy.sh', '#!/bin/sh\necho "oops"\n', 0o644));
    run('undo', '--yes');
    assert.equal(statSync(join(fx.project, 'scripts/deploy.sh')).mode & 0o777, 0o755);
    assert.match(read(fx, 'scripts/deploy.sh'), /deploying/);
  } finally { fx.cleanup(); }
});

test('gitignored files, node_modules and dist are never snapshotted or touched', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => {
      write(fx.project, 'debug.log', 'changed by agent\n');
      write(fx.project, 'new.log', 'created by agent\n');
      write(fx.project, 'dist/bundle.js', 'rebuilt\n');
      write(fx.project, 'node_modules/left-pad/index.js', 'patched\n');
      write(fx.project, '.env', 'SHOP_DB_URL=changed\n');
      write(fx.project, 'keep.log', 'kept log changed\n');
    });
    const store = new Store(fx.project, fx.store);
    const m = store.readManifest(1);
    assert.ok(m.files['keep.log'], 'negated pattern is snapshotted');
    for (const p of ['debug.log', 'dist/bundle.js', 'node_modules/left-pad/index.js', '.env']) assert.ok(!m.files[p], `${p} must not be stored`);
    run('undo', '--yes');
    assert.equal(read(fx, 'debug.log'), 'changed by agent\n');
    assert.equal(read(fx, 'new.log'), 'created by agent\n');
    assert.equal(read(fx, 'dist/bundle.js'), 'rebuilt\n');
    assert.equal(read(fx, 'node_modules/left-pad/index.js'), 'patched\n');
    assert.equal(read(fx, '.env'), 'SHOP_DB_URL=changed\n');
    assert.equal(read(fx, 'keep.log'), 'kept log\n');
  } finally { fx.cleanup(); }
});

test('undo takes a safety snapshot first, so redo undoes the undo', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'src/cart.js', 'agent version\n'));
    const u = run('undo', '--yes');
    assert.match(u.stdout, /saved as #(\d+)/);
    assert.notEqual(read(fx, 'src/cart.js'), 'agent version\n');
    const store = new Store(fx.project, fx.store);
    assert.equal(store.readIndex().at(-1).kind, 'safety');
    const r = run('redo', '--yes');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(read(fx, 'src/cart.js'), 'agent version\n');
    // And the redo can be undone the same way.
    run('redo', '--yes');
    assert.notEqual(read(fx, 'src/cart.js'), 'agent version\n');
  } finally { fx.cleanup(); }
});

test('a hand edit made after the agent turn is also undone, and redo brings it back', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'src/cart.js', 'agent version\n'));
    write(fx.project, 'notes-by-hand.md', 'typed by a person after the turn\n');
    const u = run('undo', '--yes');
    assert.equal(u.status, 0, u.stderr);
    assert.notEqual(read(fx, 'src/cart.js'), 'agent version\n');
    assert.equal(existsSync(join(fx.project, 'notes-by-hand.md')), false);
    const r = run('redo', '--yes');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(read(fx, 'src/cart.js'), 'agent version\n');
    assert.equal(read(fx, 'notes-by-hand.md'), 'typed by a person after the turn\n');
  } finally { fx.cleanup(); }
});

test('undo N goes back N turns; a second undo goes further back', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'notes.txt', 'one\n'));
    agentTurn(fx, 't2', () => write(fx.project, 'notes.txt', 'two\n'));
    agentTurn(fx, 't3', () => write(fx.project, 'notes.txt', 'three\n'));
    run('undo', '2', '--yes');
    assert.equal(read(fx, 'notes.txt'), 'one\n');
    run('undo', '--yes');
    assert.ok(!has(fx, 'notes.txt'));
    const again = run('undo', '--yes');
    assert.match(again.stdout, /Nothing to undo/);
  } finally { fx.cleanup(); }
});

test('a turn that changed nothing is not counted', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'notes.txt', 'one\n'));
    agentTurn(fx, 't2', () => {});
    run('undo', '--yes');
    assert.ok(!has(fx, 'notes.txt'));
  } finally { fx.cleanup(); }
});

test('without --yes and no terminal, undo shows the plan and changes nothing; --dry-run too', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'src/cart.js', 'agent version\n'));
    const r = run('undo');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /restore\s+src\/cart\.js/);
    assert.match(r.stdout, /--yes/);
    assert.equal(read(fx, 'src/cart.js'), 'agent version\n');
    const d = run('undo', '--dry-run');
    assert.equal(d.status, 0);
    assert.match(d.stdout, /Dry run/);
    assert.equal(read(fx, 'src/cart.js'), 'agent version\n');
    const j = JSON.parse(run('undo', '--json').stdout);
    assert.equal(j.applied, false);
    assert.deepEqual(j.ops.map(o => o.path), ['src/cart.js']);
  } finally { fx.cleanup(); }
});

test('snapshots dedupe, and only changed content is stored again', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    run('snapshot', '--label', 'first');
    const store = new Store(fx.project, fx.store);
    const blobs1 = blobCount(store);
    const again = run('snapshot');
    assert.match(again.stdout, /Nothing changed/);
    assert.equal(store.readIndex().length, 1);
    write(fx.project, 'src/cart.js', 'changed\n');
    run('snapshot');
    assert.equal(store.readIndex().length, 2);
    assert.equal(blobCount(store), blobs1 + 1);
    const m2 = store.readManifest(2);
    assert.equal(m2.files['README.md'].h, store.readManifest(1).files['README.md'].h);
    assert.equal(run('snapshot', '--force').status, 0);
    assert.equal(store.readIndex().length, 3);
  } finally { fx.cleanup(); }
});

test('restore <id> goes to a given snapshot; unknown ids are refused', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    write(fx.project, 'v.txt', '1\n'); run('snapshot');
    write(fx.project, 'v.txt', '2\n'); run('snapshot');
    write(fx.project, 'v.txt', '3\n');
    assert.equal(run('restore', '1', '--yes').status, 0);
    assert.equal(read(fx, 'v.txt'), '1\n');
    const bad = run('restore', '99', '--yes');
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /no snapshot #99/);
  } finally { fx.cleanup(); }
});

test('files over the size limit are left out, and undo never deletes them', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    write(fx.project, 'data/big.bin', Buffer.alloc(2 * 1024 * 1024, 7));
    const s = run('snapshot', '--max-file-mb', '1');
    assert.match(s.stdout, /Left out.*data\/big\.bin/);
    write(fx.project, 'src/cart.js', 'changed\n');
    const r = run('restore', '1', '--yes', '--max-file-mb', '1');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(has(fx, 'data/big.bin'));
    assert.notEqual(read(fx, 'src/cart.js'), 'changed\n');
  } finally { fx.cleanup(); }
});

test('a project over the total size limit is refused with exit code 3', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    write(fx.project, 'data/a.bin', Buffer.alloc(700 * 1024, 1));
    write(fx.project, 'data/b.bin', Buffer.alloc(700 * 1024, 2));
    const r = run('snapshot', '--max-total-mb', '1');
    assert.equal(r.status, 3);
    assert.match(r.stderr, /over 1 MB/);
  } finally { fx.cleanup(); }
});

test('symlinks are never stored, followed or written through', { skip: isWin }, () => {
  const fx = buildFixture();
  const run = runner(fx);
  const outside = mkdtempSync(join(tmpdir(), 'codex-undo-outside-'));
  try {
    writeFileSync(join(outside, 'secret.txt'), 'outside\n');
    symlinkSync(join(outside, 'secret.txt'), join(fx.project, 'link.txt'));
    run('snapshot');
    const m = new Store(fx.project, fx.store).readManifest(1);
    assert.ok(!m.files['link.txt']);
    // The agent replaces a real file with a symlink to outside; restore must not write through it.
    unlinkSync(join(fx.project, 'README.md'));
    symlinkSync(join(outside, 'secret.txt'), join(fx.project, 'README.md'));
    const r = run('restore', '1', '--yes');
    assert.match(r.stdout, /left alone: README\.md/);
    assert.equal(readFileSync(join(outside, 'secret.txt'), 'utf8'), 'outside\n');
  } finally { fx.cleanup(); rmSync(outside, { recursive: true, force: true }); }
});

test('diff shows a unified diff of what changed since the turn started', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'src/cart.js', read(fx, 'src/cart.js').replace('item.price * item.qty', 'item.price')));
    const d = run('diff');
    assert.equal(d.status, 0);
    assert.match(d.stdout, /modified\s+src\/cart\.js/);
    assert.match(d.stdout, /^--- a\/src\/cart\.js$/m);
    assert.match(d.stdout, /^-  for \(const item of items\) sum \+= item\.price \* item\.qty;$/m);
    assert.match(d.stdout, /^\+  for \(const item of items\) sum \+= item\.price;$/m);
    const j = JSON.parse(run('diff', '--json').stdout);
    assert.deepEqual(j.modified, ['src/cart.js']);
  } finally { fx.cleanup(); }
});

test('list and status report snapshots, turns and the store', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'a.txt', 'a\n'));
    const l = run('list');
    assert.match(l.stdout, /#1 .* codex .* turn/);
    const j = JSON.parse(run('list', '--json').stdout);
    assert.equal(j.snapshots[0].turnStart, true);
    const s = JSON.parse(run('status', '--json', '--codex-home', join(fx.base, 'codex')).stdout);
    assert.equal(s.snapshots, 1);
    assert.equal(s.changedSinceLatest, 1);
    assert.equal(s.codexHooksInstalled, false);
  } finally { fx.cleanup(); }
});

test('prune keeps the newest snapshots and deletes unused stored copies', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    for (let i = 0; i < 5; i++) { write(fx.project, 'v.txt', `v${i}\n`); run('snapshot'); }
    const dry = run('prune', '--keep', '2', '--dry-run');
    assert.match(dry.stdout, /Would delete 3 snapshots/);
    const r = run('prune', '--keep', '2');
    assert.match(r.stdout, /Deleted 3 snapshots and 3 stored copies/);
    const store = new Store(fx.project, fx.store);
    assert.deepEqual(store.readIndex().map(e => e.id), [4, 5]);
    assert.equal(run('restore', '4', '--yes').status, 0);
    assert.equal(read(fx, 'v.txt'), 'v3\n');
    assert.match(run('prune', '--older-than', '1d').stdout, /Nothing to prune/);
    assert.equal(run('prune').status, 2);
  } finally { fx.cleanup(); }
});

test('the user git folder is never read into the store or changed', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    write(fx.project, '.git/HEAD', 'ref: refs/heads/main\n');
    agentTurn(fx, 't1', () => write(fx.project, '.git/HEAD', 'ref: refs/heads/agent\n'));
    const m = new Store(fx.project, fx.store).readManifest(1);
    assert.ok(!Object.keys(m.files).some(p => p.startsWith('.git/')));
    run('undo', '--yes');
    assert.equal(read(fx, '.git/HEAD'), 'ref: refs/heads/agent\n');
  } finally { fx.cleanup(); }
});

test('after undo then redo, undo goes back to the same turn again; new turns after an undo count', () => {
  const fx = buildFixture();
  const run = runner(fx);
  try {
    agentTurn(fx, 't1', () => write(fx.project, 'notes.txt', 'one\n'));
    agentTurn(fx, 't2', () => write(fx.project, 'notes.txt', 'two\n'));
    run('undo', '--yes');
    assert.equal(read(fx, 'notes.txt'), 'one\n');
    run('redo', '--yes');
    assert.equal(read(fx, 'notes.txt'), 'two\n');
    run('undo', '--yes');
    assert.equal(read(fx, 'notes.txt'), 'one\n');
    agentTurn(fx, 't3', () => write(fx.project, 'notes.txt', 'three\n'));
    run('undo', '--yes');
    assert.equal(read(fx, 'notes.txt'), 'one\n');
    run('undo', '--yes');
    assert.ok(!has(fx, 'notes.txt'));
  } finally { fx.cleanup(); }
});

test('a store inside the project folder is never snapshotted or removed by undo', () => {
  const fx = buildFixture();
  const inner = { ...fx, store: join(fx.project, 'undo-store') };
  const run = runner(inner);
  try {
    agentTurn(inner, 't1', () => write(fx.project, 'notes.txt', 'x\n'));
    const m = new Store(fx.project, inner.store).readManifest(1);
    assert.ok(!Object.keys(m.files).some(p => p.startsWith('undo-store/')));
    assert.equal(run('undo', '--yes').status, 0);
    assert.ok(existsSync(join(inner.store)));
    assert.equal(run('redo', '--yes').status, 0);
    assert.equal(read(fx, 'notes.txt'), 'x\n');
  } finally { fx.cleanup(); }
});
