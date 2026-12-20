import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { buildFixture, write } from '../scripts/fixture.mjs';
import { parseHookInput, runHook, hookLabel, detectAgent } from '../dist/hook.js';
import { installHooks, ourHooks, mergeHooks, removeOurHooks, codexNotes, isOurGroup } from '../dist/install.js';
import { Store } from '../dist/store.js';
import { DEFAULT_LIMITS } from '../dist/scan.js';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const opts = (store, env = {}) => ({ agent: 'auto', storeRoot: store, limits: DEFAULT_LIMITS, keep: 50, env });
const run = (args, input, env = {}) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', ...env } });

test('hook input parsing tolerates empty, broken and non-object input', () => {
  assert.equal(parseHookInput(''), undefined);
  assert.equal(parseHookInput('{nope'), undefined);
  assert.equal(parseHookInput('[1]'), undefined);
  assert.deepEqual(parseHookInput('\uFEFF{"cwd":"/x"}'), { cwd: '/x' });
});

test('UserPromptSubmit saves a baseline; the CLI hook prints nothing and exits 0', () => {
  const fx = buildFixture();
  try {
    const r = run(['hook', '--store', fx.store], JSON.stringify({ hook_event_name: 'UserPromptSubmit', cwd: join(fx.project, 'src'), session_id: 's', prompt_id: 'p1', prompt: 'add a discount' }), { CLAUDE_PROJECT_DIR: '' });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
    const idx = new Store(fx.project, fx.store).readIndex();
    assert.equal(idx.length, 1);
    assert.equal(idx[0].label, 'prompt: add a discount');
    assert.equal(idx[0].source, 'claude-code');
    assert.equal(idx[0].turn, 'p1');
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

test('PreToolUse saves a baseline only for a turn that has none (prompt hook missing)', () => {
  const fx = buildFixture();
  try {
    const ev = (turn, tool = 'Bash') => ({ hook_event_name: 'PreToolUse', cwd: fx.project, session_id: 'cx', turn_id: turn, tool_name: tool, tool_input: { command: 'sed -i s/a/b/ src/cart.js' } });
    assert.equal(runHook(ev('t1'), opts(fx.store)).action, 'baseline');
    assert.equal(runHook(ev('t1', 'apply_patch'), opts(fx.store)).action, 'unchanged');
    assert.equal(runHook({ hook_event_name: 'UserPromptSubmit', cwd: fx.project, session_id: 'cx', turn_id: 't2', prompt: 'next' }, opts(fx.store)).action, 'baseline');
    assert.equal(runHook(ev('t2'), opts(fx.store)).action, 'unchanged');
    assert.equal(runHook(ev('t3', 'Read'), opts(fx.store)).action, 'skip');
    const idx = new Store(fx.project, fx.store).readIndex();
    assert.deepEqual(idx.map(b => [b.turn, b.source]), [['t1', 'codex'], ['t2', 'codex']]);
    assert.match(idx[0].label, /^turn start \(Bash: sed -i/);
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

test('hook skips: disabled, no input, other events, home folder', () => {
  const fx = buildFixture();
  try {
    const p = { hook_event_name: 'UserPromptSubmit', cwd: fx.project, prompt: 'x' };
    assert.equal(runHook(p, opts(fx.store, { AGENT_DIFF_REVIEW_DISABLE: '1' })).action, 'skip');
    assert.equal(runHook(undefined, opts(fx.store)).action, 'skip');
    assert.equal(runHook({ ...p, hook_event_name: 'Stop' }, opts(fx.store)).action, 'skip');
    const home = runHook({ ...p, cwd: homedir() }, opts(fx.store));
    assert.equal(home.action, 'skip');
    assert.equal(new Store(fx.project, fx.store).readIndex().length, 0);
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

test('CLI status reports the legacy ignore migration instead of scanning current files', () => {
  const fx = buildFixture();
  try {
    const common = ['--cwd', fx.project, '--store', fx.store];
    assert.equal(run(['baseline', ...common]).status, 0);
    writeFileSync(join(fx.project, '.agent-diff-review-ignore'), 'src/private.txt\n');
    const r = run(['status', ...common]);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /legacy project ignore file/);
    assert.match(r.stderr, /\.codex-undo-ignore/);
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

test('labels are redacted and agents are detected', () => {
  const token = 'ghp_' + 'A1b2C3d4'.repeat(5);
  assert.equal(hookLabel({ hook_event_name: 'UserPromptSubmit', prompt: `use API_TOKEN=${token} please` }), 'prompt: use API_TOKEN=[redacted] please');
  assert.equal(hookLabel({ hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: '/p/src/a.ts' } }, '/p'), 'turn start (Edit: src/a.ts)');
  assert.equal(detectAgent('auto', { prompt_id: 'x' }, {}), 'claude-code');
  assert.equal(detectAgent('auto', { turn_id: 'x' }, {}), 'codex');
  assert.equal(detectAgent('auto', {}, { CLAUDE_PROJECT_DIR: '/p' }), 'claude-code');
});

test('install-hooks prints by default and writes nothing', () => {
  const fx = buildFixture();
  try {
    const r = run(['install-hooks', '--cwd', fx.project, '--codex-home', join(fx.base, 'codex')]);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /Would add UserPromptSubmit and PreToolUse/);
    assert.match(r.stdout, /cli\.js.*hook --agent codex/);
    assert.doesNotMatch(r.stdout,/npx|@latest/);
    assert.ok(!existsSync(join(fx.project, '.claude')));
    assert.ok(!existsSync(join(fx.base, 'codex')));
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

test('install-hooks --write merges, backs up, is idempotent, and --remove takes it out', () => {
  const fx = buildFixture();
  try {
    const settings = join(fx.project, '.claude', 'settings.local.json');
    mkdirSync(dirname(settings), { recursive: true });
    const mine = { permissions: { allow: ['Bash(npm test)'] }, hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'my-guard' }] }] } };
    writeFileSync(settings, JSON.stringify(mine));
    const now = new Date('2026-12-18T10:00:00Z');
    const r = installHooks({ agent: 'claude-code', path: settings, write: true, remove: false, now });
    assert.deepEqual(r.added, ['UserPromptSubmit', 'PreToolUse']);
    assert.equal(r.backup, `${settings}.bak-20261218-100000`);
    const after = JSON.parse(readFileSync(settings, 'utf8'));
    assert.deepEqual(after.permissions, mine.permissions);
    assert.equal(after.hooks.PreToolUse.length, 2);
    assert.equal(after.hooks.PreToolUse[1].matcher, 'Bash|Edit|Write|MultiEdit|NotebookEdit|PowerShell');
    assert.equal(installHooks({ agent: 'claude-code', path: settings, write: true, remove: false }).already, true);
    const rm = installHooks({ agent: 'claude-code', path: settings, write: true, remove: true, now });
    assert.equal(rm.removed, 2);
    assert.deepEqual(JSON.parse(readFileSync(settings, 'utf8')), mine);
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

test('install-hooks refuses broken JSON; Codex config uses its matcher; feature-off note', () => {
  const fx = buildFixture();
  try {
    const p = join(fx.base, 'hooks.json');
    writeFileSync(p, '{ nope');
    assert.throws(() => installHooks({ agent: 'codex', path: p, write: true, remove: false }), /not valid JSON/);
    assert.equal(readFileSync(p, 'utf8'), '{ nope');
    assert.equal(ourHooks('codex').hooks.PreToolUse[0].matcher, '^(Bash|apply_patch)$');
    assert.ok(isOurGroup({ hooks: [{ type: 'command', command: 'node /x/agent-diff-review/dist/cli.js hook' }] }));
    assert.ok(!isOurGroup({ hooks: [{ type: 'command', command: 'codex-undo hook' }] }));
    assert.deepEqual(mergeHooks({ hooks: [] }, ourHooks('codex')).added, ['UserPromptSubmit', 'PreToolUse']);
    assert.equal(removeOurHooks({ hooks: { Stop: 'odd' } }).removed, 0);
    writeFileSync(join(fx.base, 'config.toml'), 'model = "x"\n[features]\nhooks = false\n');
    assert.equal(codexNotes(fx.base).length, 1);
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

test('CLI: baseline, status, diff, list, prompt, where, --version and errors', () => {
  const fx = buildFixture();
  try {
    const common = ['--cwd', fx.project, '--store', fx.store];
    assert.match(run(['status', ...common]).stderr, /no baselines yet/);
    assert.match(run(['baseline', ...common]).stdout, /Saved baseline #1/);
    write(fx.project, 'src/cart.js', readFileSync(join(fx.project, 'src/cart.js'), 'utf8').replace('return sum;', 'return sum * 0.9;'));
    write(fx.project, 'src/new.js', 'export {};\n');
    const st = run(['status', ...common]);
    assert.match(st.stdout, /2 agent changes since baseline #1/);
    assert.match(st.stdout, /M {2}src\/cart\.js\s+\+1 -1/);
    const js = JSON.parse(run(['status', '--json', ...common]).stdout);
    assert.deepEqual(js.changes.map(c => [c.path, c.status, c.added, c.removed]), [['src/cart.js', 'modified', 1, 1], ['src/new.js', 'added', 1, 0]]);
    const d = run(['diff', 'src/cart.js', ...common]).stdout;
    assert.match(d, /-  return sum;\n\+  return sum \* 0\.9;/);
    assert.ok(!d.includes('new.js'));
    assert.match(run(['list', ...common]).stdout, /> {4}#1 .* cli +manual/);
    assert.equal(run(['prompt', ...common]).status,2);
    new Store(fx.project, fx.store).writeComments([{ id: 'a', path: 'src/cart.js', line: 4, text: 'name the rate', time: 'x' }]);
    assert.match(run(['prompt', ...common]).stderr, /deferred/);
    assert.match(run(['where', ...common]).stdout, /Baselines: 1/);
    assert.equal(run(['--version']).stdout.trim(), '0.1.0');
    assert.equal(run(['bogus', ...common]).status, 2);
    assert.equal(run(['status', '--baseline', '9', ...common]).status, 2);
    assert.equal(run(['status', '--mode', 'nope']).status, 2);
    assert.ok(!readdirSync(fx.project).some(n => n.includes('agent-diff-review')));
  } finally { rmSync(fx.base, { recursive: true, force: true }); }
});

test('legacy and moved hook commands migrate without touching unrelated mixed hooks',()=>{
 const fx=buildFixture();try {
  const file=join(fx.base,'hooks.json');
  const existing={note:'keep',hooks:{PreToolUse:[{matcher:'Bash',custom:7,hooks:[{type:'command',command:'node "C:/hook/archive/agent-diff-review/dist/cli.js" hook --agent codex'},{type:'command',command:'unrelated-guard'}]}]}};
  writeFileSync(file,JSON.stringify(existing));const before=readFileSync(file,'utf8');
  const preview=installHooks({agent:'codex',path:file,write:false,remove:false});assert.equal(readFileSync(file,'utf8'),before);
  const after=installHooks({agent:'codex',path:file,write:true,remove:false});
  const group=after.config.hooks.PreToolUse[0];assert.equal(group.custom,7);assert.equal(group.hooks[1].command,'unrelated-guard');
  assert.match(group.hooks[0].command,/^node "[^"\n]+" hook --agent codex$/);assert.ok(!group.hooks[0].command.includes('archive'));
  assert.equal(installHooks({agent:'codex',path:file,write:true,remove:false}).already,true);
  const removed=installHooks({agent:'codex',path:file,write:true,remove:true});assert.deepEqual(removed.config.hooks.PreToolUse[0].hooks,[{type:'command',command:'unrelated-guard'}]);
  assert.equal(removed.config.note,'keep');
 }finally{rmSync(fx.base,{recursive:true,force:true});}
});
