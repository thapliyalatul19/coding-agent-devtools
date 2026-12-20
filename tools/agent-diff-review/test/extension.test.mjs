// Runs the compiled extension against a fake `vscode` module (see vscode-stub.mjs) to check the glue:
// manifest and registered commands agree, the tree, baseline documents, code lenses, Keep/Undo and Send.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { readFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixture, write, CART } from '../scripts/fixture.mjs';
import { makeVscode } from '../scripts/vscode-stub.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
const extPath = join(here, '..', 'dist', 'extension.cjs');
// Activated extensions; disposing them stops the store watchers so the test process can exit.
const live = [];
const disposeAll = () => { for (const c of live.splice(0)) for (const d of c.subscriptions) d.dispose?.(); };

test('RC2 first/repeat visit: clickable baseline, available diff, required setting shortcut, no extra snapshot', async () => {
  const { fx, config, done } = project();
  try {
    const { calls } = await loadExtension({ folder: fx.project, config: { ...config, 'diffEditor.codeLens': false } });
    const tree = calls.trees['agentDiffReview.changes'];
    const start = tree.getTreeItem(tree.getChildren()[0]).command;
    assert.equal(start.command, 'agentDiffReview.startBaseline');
    await calls.commands.get(start.command)();
    write(fx.project, 'src/cart.js', 'invented later change\n');
    calls.visibility({ visible: true });
    await Promise.resolve();
    assert.ok(calls.executed.some(e => e[0] === 'vscode.diff'));
    const setting = tree.getChildren().find(n => n.kind === 'info' && n.command?.command === 'agentDiffReview.openRequiredSetting');
    assert.ok(setting);
    await calls.commands.get(setting.command.command)();
    assert.ok(calls.executed.some(e => e[0] === 'workbench.action.openSettings' && e[1] === 'diffEditor.codeLens'));
    const baselineId = tree.projects[0].baseline.id, snapshots = tree.projects[0].store.readIndex().length;
    calls.visibility({ visible: false });
    calls.visibility({ visible: true }); await Promise.resolve();
    assert.equal(calls.executed.filter(e => e[0] === 'vscode.diff').length, 1, 'D14 repeat visibility must not reopen the comparison');
    await calls.commands.get('agentDiffReview.openDiff')({ kind: 'file', project: tree.projects[0], row: tree.projects[0].rows[0] });
    assert.equal(calls.executed.filter(e => e[0] === 'vscode.diff').length, 2, 'explicit open still works');
    assert.equal(tree.projects[0].baseline.id, baselineId);
    assert.equal(tree.projects[0].store.readIndex().length, snapshots);
    console.log('RC2 Diff Review PASS: empty-view baseline action, available comparison opened, setting shortcut, second visit reused the same snapshot without reopening; explicit open still works. VS Code API harness; real VSIX walk separate.');
  } finally { done(); }
});

test('RC2 Undo and Undo All name hand-created files, warn recovery is unavailable, and Cancel preserves bytes', async () => {
  const { fx, config, done } = project();
  const prompts = [];
  try {
    const { calls, answers } = await loadExtension({ folder: fx.project, config });
    answers.warning = (message, items) => { prompts.push({ message, items }); return 'Cancel'; };
    await calls.commands.get('agentDiffReview.startBaseline')();
    const file = write(fx.project, 'hand-created.txt', 'my later work\n');
    await calls.commands.get('agentDiffReview.refresh')();
    const node = calls.trees['agentDiffReview.changes'].getChildren().find(n => n.row.path === 'hand-created.txt');
    await calls.commands.get('agentDiffReview.undoFile')(node);
    await calls.commands.get('agentDiffReview.undoAll')();
    assert.equal(prompts.length, 2);
    for (const p of prompts) {
      const text = p.message + JSON.stringify(p.items);
      assert.match(text, /hand-created.txt/);
      assert.match(text, /cannot bring a deleted new file back/);
      assert.equal(p.items[1], 'Cancel');
    }
    assert.equal(readFileSync(file, 'utf8'), 'my later work\n');
    console.log('RC2 deletion prompts PASS: single/all identify the hand-created file, Cancel first, explicit no-recovery warning, bytes unchanged.');
  } finally { done(); }
});

async function loadExtension(opts) {
  const fake = makeVscode(opts);
  const orig = Module._load;
  Module._load = function (req, ...rest) { return req === 'vscode' ? fake.vscode : orig.call(this, req, ...rest); };
  try {
    delete require.cache[require.resolve(extPath)];
    const ext = require(extPath);
    const context = { subscriptions: [] };
    ext.activate(context);
    live.push(context);
    return { ...fake, ext, context };
  } finally { Module._load = orig; }
}

function project() {
  const fx = buildFixture();
  return { fx, config: { storePath: fx.store, autoRefresh: false }, done: () => { disposeAll(); rmSync(fx.base, { recursive: true, force: true }); } };
}

test('package.json is a VS Code manifest and every contributed command is registered', async () => {
  assert.equal(pkg.main, './dist/extension.cjs');
  assert.ok(existsSync(extPath));
  assert.match(pkg.engines.vscode, /^\^1\.\d+\.\d+$/);
  assert.equal(pkg.devDependencies['@types/vscode'], pkg.engines.vscode.slice(1), '@types/vscode must not be newer than engines.vscode');
  assert.equal(pkg.bin['agent-diff-review'], 'dist/cli.js');
  const { fx, config, done } = project();
  try {
    const { calls } = await loadExtension({ folder: fx.project, config });
    const contributed = pkg.contributes.commands.map(c => c.command).sort();
    assert.deepEqual([...calls.commands.keys()].sort(), contributed);
    const known = new Set([...contributed]);
    for (const [where, items] of Object.entries(pkg.contributes.menus)) for (const m of items) assert.ok(known.has(m.command), `${where}: ${m.command}`);
    const settings = Object.keys(pkg.contributes.configuration.properties);
    const src = readFileSync(join(here, '..', 'src', 'extension.ts'), 'utf8');
    for (const s of settings) assert.ok(src.includes(`'${s.replace('agentDiffReview.', '')}'`), `setting ${s} is read`);
    assert.deepEqual(Object.keys(calls.trees).sort(), pkg.contributes.views.scm.map(v => v.id).sort());
  } finally { done(); }
});

test('start a baseline, see changes in the tree, the baseline document and code lenses', async () => {
  const { fx, config, done } = project();
  try {
    const { calls } = await loadExtension({ folder: fx.project, config });
    const tree = calls.trees['agentDiffReview.changes'];
    assert.match(tree.getTreeItem(tree.getChildren()[0]).label, /No baseline yet/);
    await calls.commands.get('agentDiffReview.startBaseline')();
    assert.match(calls.info.at(-1), /Review baseline #1 saved/);
    write(fx.project, 'src/cart.js', CART.replace('let sum = 0;', 'let sum = 0; // cents').replace('return sum;', 'return sum * 0.9;'));
    write(fx.project, 'src/rate.js', 'export const RATE = 0.9;\n');
    await calls.commands.get('agentDiffReview.refresh')();
    const nodes = tree.getChildren();
    assert.deepEqual(nodes.map(n => [n.row.path, n.row.status]), [['src/cart.js', 'modified'], ['src/rate.js', 'added']]);
    const item = tree.getTreeItem(nodes[0]);
    assert.equal(item.description, 'M  src  +2 -2');
    assert.equal(item.contextValue, 'agentChange.modified');
    assert.equal(calls.context['agentDiffReview.hasChanges'], true);

    await calls.commands.get('agentDiffReview.openDiff')(nodes[0]);
    const [, left, right, title] = calls.executed.find(e => e[0] === 'vscode.diff');
    assert.equal(right.fsPath, join(fx.project, 'src', 'cart.js'));
    assert.equal(calls.providers.content.provideTextDocumentContent(left), CART);
    assert.match(title, /src\/cart\.js \(baseline #1/);

    const doc = { uri: right, getText: () => readFileSync(right.fsPath, 'utf8'), lineCount: 11 };
    const lenses = await calls.providers.lens.provideCodeLenses(doc);
    assert.equal(lenses.length, 6);
    assert.deepEqual(lenses.slice(0, 3).map(l => l.command.command), ['agentDiffReview.keepHunk', 'agentDiffReview.undoHunk', '']);
    assert.equal(lenses[0].range.start.line, 1);
    assert.equal(lenses[3].range.start.line, 3);
  } finally { done(); }
});

test('Keep one hunk, Undo the other (restored on disk), then the file is clean', async () => {
  const { fx, config, done } = project();
  try {
    const { calls } = await loadExtension({ folder: fx.project, config });
    await calls.commands.get('agentDiffReview.startBaseline')();
    const changed = CART.replace('let sum = 0;', 'let sum = 0; // cents').replace('return sum;', 'return sum * 0.9;');
    const file = write(fx.project, 'src/cart.js', changed);
    await calls.commands.get('agentDiffReview.refresh')();
    const uri = calls.trees['agentDiffReview.changes'].getTreeItem(calls.trees['agentDiffReview.changes'].getChildren()[0]).resourceUri;
    let lenses = await calls.providers.lens.provideCodeLenses({ uri, getText: () => readFileSync(file, 'utf8'), lineCount: 11 });
    await calls.commands.get('agentDiffReview.keepHunk')(lenses[0].command.arguments[0]);
    lenses = await calls.providers.lens.provideCodeLenses({ uri, getText: () => readFileSync(file, 'utf8'), lineCount: 11 });
    assert.equal(lenses.length, 3, 'one hunk left');
    await calls.commands.get('agentDiffReview.undoHunk')(lenses[1].command.arguments[0]);
    assert.equal(readFileSync(file, 'utf8'), CART.replace('let sum = 0;', 'let sum = 0; // cents'));
    assert.equal(calls.trees['agentDiffReview.changes'].getChildren()[0].kind, 'info');
    assert.deepEqual(calls.errors, []);
  } finally { done(); }
});

test('stale repeated-hunk Keep and Undo lenses refuse to retarget another occurrence', async () => {
  const { fx, config, done } = project();
  const file = write(fx.project, 'src/cart.js', 'A\nold\nB\nold\nC\n');
  try {
    const { calls, docFor } = await loadExtension({ folder: fx.project, config });
    await calls.commands.get('agentDiffReview.startBaseline')();
    write(fx.project, 'src/cart.js', 'A\nnew\nB\nnew\nC\n');
    await calls.commands.get('agentDiffReview.refresh')();
    const uri = calls.trees['agentDiffReview.changes'].getTreeItem(calls.trees['agentDiffReview.changes'].getChildren()[0]).resourceUri;
    const lenses = await calls.providers.lens.provideCodeLenses(docFor(uri));
    const staleKeep = lenses[0].command.arguments[0];
    const staleUndo = lenses[1].command.arguments[0];

    // Reverting only the first occurrence changes the current document state and renumbers the second.
    write(fx.project, 'src/cart.js', 'A\nold\nB\nnew\nC\n');
    await calls.commands.get('agentDiffReview.keepHunk')(staleKeep);
    await calls.commands.get('agentDiffReview.undoHunk')(staleUndo);
    assert.equal(readFileSync(file, 'utf8'), 'A\nold\nB\nnew\nC\n');
    assert.equal(calls.errors.filter(x => x.includes('reviewed file state')).length, 2);

    // The remaining hunk has a fresh state binding and can still be undone.
    const fresh = await calls.providers.lens.provideCodeLenses(docFor(uri));
    assert.equal(fresh.length, 3);
    await calls.commands.get('agentDiffReview.undoHunk')(fresh[1].command.arguments[0]);
    assert.equal(readFileSync(file, 'utf8'), 'A\nold\nB\nold\nC\n');
  } finally { done(); }
});

test('stale hunk action refuses after an earlier Keep changes the reviewed baseline', async () => {
  const { fx, config, done } = project();
  const file = write(fx.project, 'src/cart.js', 'A\nold\nB\nold\nC\n');
  try {
    const { calls, docFor } = await loadExtension({ folder: fx.project, config });
    await calls.commands.get('agentDiffReview.startBaseline')();
    write(fx.project, 'src/cart.js', 'A\nnew\nB\nnew\nC\n');
    await calls.commands.get('agentDiffReview.refresh')();
    const uri = calls.trees['agentDiffReview.changes'].getTreeItem(calls.trees['agentDiffReview.changes'].getChildren()[0]).resourceUri;
    const lenses = await calls.providers.lens.provideCodeLenses(docFor(uri));
    const staleSecondUndo = lenses[4].command.arguments[0];
    await calls.commands.get('agentDiffReview.keepHunk')(lenses[0].command.arguments[0]);
    await calls.commands.get('agentDiffReview.undoHunk')(staleSecondUndo);
    assert.equal(readFileSync(file, 'utf8'), 'A\nnew\nB\nnew\nC\n');
    assert.ok(calls.errors.some(x => x.includes('reviewed file state')));

    const fresh = await calls.providers.lens.provideCodeLenses(docFor(uri));
    assert.equal(fresh.length, 3);
    await calls.commands.get('agentDiffReview.undoHunk')(fresh[1].command.arguments[0]);
    assert.equal(readFileSync(file, 'utf8'), 'A\nnew\nB\nold\nC\n');
  } finally { done(); }
});

test('Undo All restores modified and deleted files and deletes created ones (after confirming)', async () => {
  const { fx, config, done } = project();
  try {
    const { calls, answers } = await loadExtension({ folder: fx.project, config });
    await calls.commands.get('agentDiffReview.startBaseline')();
    write(fx.project, 'src/cart.js', 'gone\n');
    write(fx.project, 'src/rate.js', 'x\n');
    rmSync(join(fx.project, 'src', 'checkout.js'));
    await calls.commands.get('agentDiffReview.refresh')();
    answers.warning = () => undefined;
    await calls.commands.get('agentDiffReview.undoAll')();
    assert.ok(existsSync(join(fx.project, 'src', 'rate.js')), 'nothing happens without confirming');
    answers.warning = (_m, items) => items.find(i => typeof i === 'string' && i !== 'Cancel');
    await calls.commands.get('agentDiffReview.undoAll')();
    assert.equal(readFileSync(join(fx.project, 'src', 'cart.js'), 'utf8'), CART);
    assert.ok(existsSync(join(fx.project, 'src', 'checkout.js')));
    assert.ok(!existsSync(join(fx.project, 'src', 'rate.js')));
    assert.equal(calls.context['agentDiffReview.hasChanges'], false);
  } finally { done(); }
});

test('Undo on a created file asks for confirmation first; declining leaves the file in place', async () => {
  const { fx, config, done } = project();
  try {
    const { calls, answers } = await loadExtension({ folder: fx.project, config });
    await calls.commands.get('agentDiffReview.startBaseline')();
    write(fx.project, 'src/rate.js', 'export const RATE = 0.9;\n');
    await calls.commands.get('agentDiffReview.refresh')();
    const tree = calls.trees['agentDiffReview.changes'];
    const walk = ns => ns.flatMap(n => [n, ...walk(tree.getChildren(n) ?? [])]);
    const node = walk(tree.getChildren()).find(n => n.kind === 'file' && n.row.path === 'src/rate.js');
    assert.ok(node, 'created file is listed');
    const warnBefore = calls.warn.length;
    answers.warning = () => undefined;
    await calls.commands.get('agentDiffReview.undoFile')(node);
    assert.equal(calls.warn.length, warnBefore + 1, 'a confirm prompt was shown');
    assert.match(calls.warn.at(-1), /Undo creating src\/rate\.js\? The file will be deleted\./);
    assert.ok(existsSync(join(fx.project, 'src', 'rate.js')), 'declining leaves the file in place');
    answers.warning = (_m, items) => items.find(i => typeof i === 'string' && i !== 'Cancel');
    await calls.commands.get('agentDiffReview.undoFile')(node);
    assert.ok(!existsSync(join(fx.project, 'src', 'rate.js')), 'confirming deletes it');
  } finally { done(); }
});

test('deferred comments and terminal sending are not registered or shown', async () => {
  const {fx,config,done}=project();
  try {
    const sent=[];
    const {calls}=await loadExtension({folder:fx.project,config,terminals:[{name:'claude',show(){},sendText:(...a)=>sent.push(a)}]});
    for(const name of ['addComment','removeComment','clearComments','sendReview','copyReview']) assert.equal(calls.commands.has('agentDiffReview.'+name),false);
    assert.equal(calls.trees['agentDiffReview.comments'],undefined);
    assert.deepEqual(sent,[]);
  } finally {done();}
});

test('legacy ignore migration is shown in the extension instead of reading current files', async () => {
  const { fx, config, done } = project();
  try {
    const { calls } = await loadExtension({ folder: fx.project, config });
    await calls.commands.get('agentDiffReview.startBaseline')();
    write(fx.project, '.agent-diff-review-ignore', 'src/private.txt\n');
    await calls.commands.get('agentDiffReview.refresh')();
    const child = calls.trees['agentDiffReview.changes'].getChildren()[0];
    assert.match(calls.trees['agentDiffReview.changes'].getTreeItem(child).label, /legacy project ignore file/);
  } finally { done(); }
});
