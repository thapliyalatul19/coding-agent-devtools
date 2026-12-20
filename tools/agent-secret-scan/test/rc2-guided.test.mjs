import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { main } from '../dist/main.js';
import { readRecovery, recover, digest, persistRecovery } from '../dist/recovery.js';
import { fakeSecrets } from '../scripts/fixture.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'rc2-guided-')), home = join(root, 'home'), project = join(root, 'project');
  for (const p of [home, project]) mkdirSync(join(p, '.claude'), { recursive: true });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(project, '.claude', 'settings.json'), secret = fakeSecrets().githubToken;
  const body = JSON.stringify({ permissions: { allow: [`Bash(echo ${secret})`] } });
  writeFileSync(file, body);
  const run = async (...args) => {
    let out = '', err = '';
    const code = await main([...args, '--cwd', project, '--home', home, '--no-color'], { out: s => out += s, err: s => err += s, stdin: async () => '' }, {});
    assert.ok(!(out + err).includes(secret), 'no secret in any output');
    return { code, out, err };
  };
  const preview = async (...args) => { const r = await run('preview', '--json', ...args); assert.equal(r.code, 0, r.err); return JSON.parse(r.out); };
  return { root, home, project, file, body, secret, run, preview };
}

test('RC2 guided refuses a selected log reached through a directory link', async t => {
  const f = fixture(t), target = join(f.root, 'external'), alias = join(f.project, 'alias');
  mkdirSync(target); const log = join(target, 'log.jsonl'); writeFileSync(log, JSON.stringify({ message: f.secret }));
  symlinkSync(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const r = await f.run('preview', '--scope', 'log', '--log', join(alias, 'log.jsonl'), '--force');
  assert.equal(r.code, 2);
  assert.ok(readFileSync(log, 'utf8').includes(f.secret));
  assert.equal(existsSync(join(f.home, '.agent-secret-scan')), false);
  console.log('RC2 path boundary PASS: directory-link alias refused before preview approval or writes; external log unchanged.');
});

test('RC2 guided: stale selected bytes/new path refuse, exclusions and cancel never write', async t => {
  const f = fixture(t), p = await f.preview();
  assert.equal(existsSync(join(f.home, '.agent-secret-scan')), false);
  assert.equal((await f.run('apply', '--expected', p.fingerprint)).code, 2);
  assert.equal(readFileSync(f.file, 'utf8'), f.body);
  writeFileSync(f.file, f.body + '\n');
  assert.equal((await f.run('apply', '--expected', p.fingerprint, '--yes')).code, 2);
  writeFileSync(f.file, f.body);
  writeFileSync(join(f.project, '.claude', 'settings.local.json'), '{}');
  assert.equal((await f.run('apply', '--expected', p.fingerprint, '--yes')).code, 2);
  const excluded = await f.preview('--exclude', f.file);
  const result = await f.run('apply', '--exclude', f.file, '--expected', excluded.fingerprint, '--yes', '--json');
  assert.equal(result.code, 0, result.err);
  assert.equal(readFileSync(f.file, 'utf8'), f.body);
  assert.deepEqual(JSON.parse(result.out).fixed, []);
  assert.equal(existsSync(join(f.home, '.agent-secret-scan')), false);
  console.log('RC2 guided stale/cancel/exclude PASS: changed bytes and new paths require fresh approval; preview and cancellation created no backup; excluded file unchanged.');
});

test('RC2 guided: private per-run recovery, exact verified restore/delete, later edits and changed copies protected', async t => {
  const f = fixture(t);
  writeFileSync(f.file + '.bak', 'unrelated existing copy');
  const p = await f.preview();
  const applied = await f.run('apply', '--expected', p.fingerprint, '--yes', '--json');
  assert.equal(applied.code, 0, applied.err);
  const result = JSON.parse(applied.out), run = readRecovery(result.recovery), e = run.entries[0];
  assert.ok(relative(f.project, result.recovery).startsWith('..'));
  assert.ok(applied.err.includes(e.backup));
  assert.equal(readFileSync(e.backup, 'utf8'), f.body);
  assert.equal(readFileSync(f.file + '.bak', 'utf8'), 'unrelated existing copy');
  if (process.platform === 'win32') {
    const acl = execFileSync('icacls.exe', [result.recovery], { encoding: 'utf8', windowsHide: true });
    assert.match(acl, /\(OI\)\(CI\)\(F\)/);
    assert.ok(!acl.includes('(I)'));
    console.log('RC2 Windows ACL read-back:\n' + acl.trim());
  } else assert.equal(statSync(result.recovery).mode & 0o777, 0o700);
  const after = readFileSync(f.file, 'utf8');
  assert.match(recover(result.recovery, 0, 'restore', false), /Preview only/);
  assert.equal(readFileSync(f.file, 'utf8'), after);
  writeFileSync(f.file, 'later manual work');
  assert.throws(() => recover(result.recovery, 0, 'restore', true), /later edits/);
  writeFileSync(f.file, after);
  assert.match(recover(result.recovery, 0, 'restore', true), /Restored original/);
  assert.equal(readFileSync(f.file, 'utf8'), f.body);
  const p2 = await f.preview();
  const again = JSON.parse((await f.run('apply', '--expected', p2.fingerprint, '--yes', '--json')).out);
  assert.notEqual(again.recovery, result.recovery);
  writeFileSync(e.backup, 'changed copy');
  assert.throws(() => recover(result.recovery, 0, 'delete', true), /Backup changed/);
  const second = readRecovery(again.recovery).entries[0];
  assert.match(recover(again.recovery, 0, 'keep', false), /Kept for now/);
  assert.match(recover(again.recovery, 0, 'delete', false), /Preview only/);
  assert.ok(existsSync(second.backup));
  assert.match(recover(again.recovery, 0, 'delete', true), /Deleted verified copy/);
  assert.equal(existsSync(second.backup), false);
  assert.equal(readFileSync(e.backup, 'utf8'), 'changed copy');
  console.log('RC2 recovery PASS: private folder outside project, two distinct runs, cancelled delete/restore unchanged, later edits and modified copies refused, only chosen verified backup deleted.');
});

test('RC2 guided log/no-backup: one selected log only; manual MCP findings separate', async t => {
  const f = fixture(t), log = join(f.root, 'share.jsonl');
  writeFileSync(log, JSON.stringify({ message: f.secret }) + '\n');
  const p = await f.preview('--scope', 'log', '--log', log, '--force', '--no-backup');
  assert.deepEqual(p.files.map(x => x.file), [log]);
  const r = await f.run('apply', '--scope', 'log', '--log', log, '--force', '--no-backup', '--expected', p.fingerprint, '--yes', '--json');
  assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(r.out).recovery, null);
  assert.equal(readFileSync(f.file, 'utf8'), f.body);
  assert.equal(existsSync(join(f.home, '.agent-secret-scan')), false);
  writeFileSync(join(f.project, '.mcp.json'), JSON.stringify({ mcpServers: { demo: { env: { TOKEN: f.secret } } } }));
  const manual = await f.preview();
  assert.ok(manual.needsManualEdit.includes(join(f.project, '.mcp.json')));
  console.log('RC2 log/no-backup PASS: only selected log edited, project settings untouched, no recovery folder created; MCP config reported for manual editing.');
});

test('RC2 staged scope checks the exact staged bytes and leaves the index for explicit restaging', async t => {
  const f = fixture(t), git = args => execFileSync('git', ['-C', f.project, ...args], { windowsHide: true });
  git(['init', '-q']); git(['add', '--', '.claude/settings.json']);
  const p = await f.preview('--scope', 'staged');
  assert.deepEqual(p.files.map(x => x.file), [f.file]);
  writeFileSync(f.file, f.body + '\n');
  assert.equal((await f.run('preview', '--scope', 'staged')).code, 2);
  writeFileSync(f.file, f.body);
  const r = await f.run('apply', '--scope', 'staged', '--expected', p.fingerprint, '--yes');
  assert.equal(r.code, 0, r.err);
  assert.match(r.out, /staged index was not changed/);
  assert.equal(git(['show', ':.claude/settings.json']).toString(), f.body);
  assert.ok(!readFileSync(f.file, 'utf8').includes(f.secret));
  console.log('RC2 staged PASS: mismatched working/index bytes refused; only staged paths previewed; working copy cleaned and index preserved for reviewed restaging.');
});


test('D10 autocrlf staged index is scanned while line-ending-only working differences are accepted', async t => {
  const f = fixture(t), git = args => execFileSync('git', ['-C', f.project, ...args], {windowsHide: true});
  git(['init', '-q']); git(['config', 'core.autocrlf', 'true']);
  const crlf = JSON.stringify(JSON.parse(f.body), null, 2).replaceAll('\n', '\r\n') + '\r\n';
  writeFileSync(f.file, crlf); git(['add', '--', '.claude/settings.json']);
  const index = git(['show', ':.claude/settings.json']);
  assert.ok(!index.includes(Buffer.from('\r\n')));
  assert.ok(readFileSync(f.file).includes(Buffer.from('\r\n')));
  const p = await f.preview('--scope', 'staged', '--no-backup');
  assert.equal(p.files[0].edits, 1);
  const human = await f.run('preview', '--scope', 'staged', '--no-backup');
  assert.equal(human.code, 0); assert.match(human.err, /line endings only/);
  const r = await f.run('apply', '--scope', 'staged', '--no-backup', '--expected', p.fingerprint, '--yes');
  assert.equal(r.code, 0, r.err); assert.match(r.err, /no recovery copy/);
  assert.match(r.out, /Fixed: 1/); assert.doesNotMatch(r.out, /Skipped: 0\n\n/);
  assert.deepEqual(git(['show', ':.claude/settings.json']), index);
  assert.ok(!readFileSync(f.file, 'utf8').includes(f.secret));
  console.log('D10 PASS: LF index found 1 edit with CRLF working copy; apply exit 0, index unchanged.');
});

test('D10 scanner source override reads the supplied index blob, not the working file', async t => {
  const f = fixture(t);
  const { Scanner } = await import('../dist/scan.js');
  const scanner = new Scanner();
  writeFileSync(f.file, '{}');
  await scanner.scanSource({path: f.file, format: 'json', agent: 'claude', scope: 'project', label: 'invented index'}, Buffer.from(f.body));
  assert.equal(scanner.findings.length, 1);
  assert.equal(scanner.findings[0].file, f.file);
  assert.equal(scanner.stats.bytes, Buffer.byteLength(f.body));
});

test('D11 staged content mismatch names the file and the next step', async t => {
  const f = fixture(t), git = args => execFileSync('git', ['-C', f.project, ...args], {windowsHide: true});
  git(['init', '-q']); git(['add', '--', '.claude/settings.json']);
  writeFileSync(f.file, f.body + ' real later content');
  const before = readFileSync(f.file);
  const r = await f.run('preview', '--scope', 'staged');
  assert.equal(r.code, 2); assert.ok(r.err.includes(f.file));
  assert.match(r.err, /staged copy differs.*stage the intended content again, then run preview/);
  assert.deepEqual(readFileSync(f.file), before);
});

function recoveryFixture(f) {
  const directory = join(f.home, 'invented-run'); mkdirSync(directory);
  const backup = join(directory, '0.bak'); writeFileSync(backup, f.body);
  writeFileSync(f.file, 'cleaned');
  persistRecovery({schema: 1, directory, entries: [{file: f.file, backup, before: digest(f.body), after: digest('cleaned'), written: true}]});
  return {directory, backup};
}

test('D11 changed backup refusal names the copy and says not deleted', async t => {
  const f = fixture(t), r = recoveryFixture(f); writeFileSync(r.backup, 'tampered');
  const result = await f.run('recover', '--run', r.directory, '--backup-id', '0', '--action', 'delete', '--yes');
  assert.equal(result.code, 2); assert.ok(result.err.includes(r.backup));
  assert.match(result.err, /Backup changed.*not deleted.*Inspect the copy/);
  assert.equal(readFileSync(r.backup, 'utf8'), 'tampered');
});

test('D11 later-edit restore refusal names the original and preserves it', async t => {
  const f = fixture(t), r = recoveryFixture(f); writeFileSync(f.file, 'later edits');
  const result = await f.run('recover', '--run', r.directory, '--backup-id', '0', '--action', 'restore', '--yes');
  assert.equal(result.code, 2); assert.ok(result.err.includes(f.file));
  assert.match(result.err, /later edits.*Keep those edits/);
  assert.equal(readFileSync(f.file, 'utf8'), 'later edits');
});

test('D11 unknown backup ID gives a list-and-choose instruction', async t => {
  const f = fixture(t), r = recoveryFixture(f);
  const result = await f.run('recover', '--run', r.directory, '--backup-id', '99', '--action', 'delete', '--yes');
  assert.equal(result.code, 2); assert.match(result.err, /No backup with ID 99.*list recover.*choose a listed ID/);
  assert.equal(readFileSync(r.backup, 'utf8'), f.body);
});

test('D11 missing run names the directory and tells where to find it', async t => {
  const f = fixture(t), directory = join(f.home, 'missing-run');
  const result = await f.run('recover', '--run', directory);
  assert.equal(result.code, 2); assert.ok(result.err.includes(directory));
  assert.match(result.err, /No recovery run.*Recovery run path printed by apply/);
});

test('D11 deleted backup refusal names the unavailable copy', async t => {
  const f = fixture(t), r = recoveryFixture(f);
  recover(r.directory, 0, 'delete', true);
  const result = await f.run('recover', '--run', r.directory, '--backup-id', '0', '--action', 'delete', '--yes');
  assert.equal(result.code, 2); assert.ok(result.err.includes(r.backup));
  assert.match(result.err, /unavailable.*not deleted.*intact recovery run/);
});

test('D11 stale preview and unknown action each retain a specific next step', async t => {
  const f = fixture(t), p = await f.preview();
  writeFileSync(f.file, f.body + '\n');
  const stale = await f.run('apply', '--expected', p.fingerprint, '--yes');
  assert.equal(stale.code, 2); assert.match(stale.err, /Preview is missing or stale.*Run a fresh preview/);
  const r = recoveryFixture(f);
  const unknown = await f.run('recover', '--run', r.directory, '--backup-id', '0', '--action', 'invented');
  assert.equal(unknown.code, 2); assert.match(unknown.err, /Unknown recovery action.*choose keep, restore or delete/);
});

test('D11 cosmetic excluded files are separate from skipped files without changing JSON keys', async t => {
  const f = fixture(t), p = await f.preview('--exclude', f.file);
  const r = await f.run('apply', '--exclude', f.file, '--expected', p.fingerprint, '--yes');
  assert.equal(r.code, 0); assert.match(r.out, /Skipped: 0\nUnresolved: 0/); assert.match(r.out, /Excluded: 1/);
  const j = await f.run('apply', '--exclude', f.file, '--expected', p.fingerprint, '--yes', '--json');
  assert.deepEqual(Object.keys(JSON.parse(j.out)).sort(), ['fixed', 'needsManualEdit', 'recovery', 'skipped', 'unresolved']);
  assert.deepEqual(JSON.parse(j.out).skipped, [f.file]);
});


test('D11 edit during apply names the file, requests preview again and keeps the later bytes', async t => {
  const f = fixture(t), p = await f.preview('--no-backup');
  let out = '', err = '';
  const code = await main(['apply', '--no-backup', '--cwd', f.project, '--home', f.home, '--expected', p.fingerprint, '--yes'], {
    out: text => out += text,
    err: text => { err += text; if (text.includes('Exact approved paths')) writeFileSync(f.file, 'later manual bytes'); },
    stdin: async () => '',
  }, {});
  assert.equal(code, 1); assert.ok(err.includes(f.file));
  assert.match(err, /was edited after the preview; run preview again/);
  assert.equal(readFileSync(f.file, 'utf8'), 'later manual bytes');
});


test('D11 invalid recovery manifest explains the intact-run next step without echoing contents', async t => {
  const f = fixture(t), r = recoveryFixture(f);
  for (const text of ['{"invented":"' + f.secret + '"}', '{broken ' + f.secret]) {
    writeFileSync(join(r.directory, 'manifest.json'), text);
    const result = await f.run('recover', '--run', r.directory);
    assert.equal(result.code, 2); assert.match(result.err, /manifest.*intact run directory printed by apply/);
    assert.ok(!result.err.includes(f.secret));
  }
});


test('D17 project and home beneath a linked ancestor allow preview, apply, restore and delete', async t => {
  const f = fixture(t), physical = join(f.root, 'physical'), alias = join(f.root, 'linked-parent');
  const project = join(physical, 'project'), home = join(physical, 'home');
  mkdirSync(join(project, '.claude'), {recursive: true}); mkdirSync(home);
  symlinkSync(physical, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const file = join(alias, 'project', '.claude', 'settings.json'); writeFileSync(file, f.body);
  const run = async (...args) => {
    let out = '', err = '';
    const code = await main([...args, '--cwd', join(alias, 'project'), '--home', join(alias, 'home'), '--no-color'], {out: text => out += text, err: text => err += text, stdin: async () => ''}, {});
    assert.ok(!(out + err).includes(f.secret)); return {code, out, err};
  };
  const preview = await run('preview', '--json'); assert.equal(preview.code, 0, preview.err);
  const p = JSON.parse(preview.out); assert.equal(p.files[0].edits, 1);
  const applied = await run('apply', '--expected', p.fingerprint, '--yes', '--json');
  assert.equal(applied.code, 0, applied.err);
  assert.ok(!readFileSync(file, 'utf8').includes(f.secret));
  const recovery = JSON.parse(applied.out).recovery;
  assert.equal((await run('recover', '--run', recovery, '--backup-id', '0', '--action', 'restore', '--yes')).code, 0);
  assert.equal(readFileSync(file, 'utf8'), f.body);
  assert.equal((await run('recover', '--run', recovery, '--backup-id', '0', '--action', 'delete', '--yes')).code, 0);
  assert.equal(existsSync(readRecovery(recovery).entries[0].backup), false);
  console.log('D17 linked-root PASS: preview/apply/restore/delete exit 0 through a linked ancestor; original restored exactly.');
});

test('D17 transcript under a linked home root is allowed but a link inside that root is refused', async t => {
  const f = fixture(t), homeAlias = join(f.root, 'linked-home');
  symlinkSync(f.home, homeAlias, process.platform === 'win32' ? 'junction' : 'dir');
  const log = join(homeAlias, '.claude', 'chat.jsonl'); writeFileSync(log, JSON.stringify({message: f.secret}) + '\n');
  const run = async (...args) => {
    let out = '', err = '';
    const code = await main([...args, '--cwd', f.project, '--home', homeAlias], {out: text => out += text, err: text => err += text, stdin: async () => ''}, {});
    return {code, out, err};
  };
  const preview = await run('preview', '--scope', 'log', '--log', log, '--force', '--no-backup', '--json');
  assert.equal(preview.code, 0, preview.err);
  const applied = await run('apply', '--scope', 'log', '--log', log, '--force', '--no-backup', '--yes', '--expected', JSON.parse(preview.out).fingerprint);
  assert.equal(applied.code, 0, applied.err);
  const outside = join(f.root, 'outside'); mkdirSync(outside); const target = join(outside, 'chat.jsonl'); writeFileSync(target, JSON.stringify({message: f.secret}));
  symlinkSync(outside, join(f.home, 'escape'), process.platform === 'win32' ? 'junction' : 'dir');
  const denied = await run('preview', '--scope', 'log', '--log', join(homeAlias, 'escape', 'chat.jsonl'), '--force');
  assert.equal(denied.code, 2); assert.match(denied.err, /symbolic link/);
  assert.ok(readFileSync(target, 'utf8').includes(f.secret));
});

test('D17 selected file link inside project is refused without changing the external file', async t => {
  const f = fixture(t), outside = join(f.root, 'outside.jsonl'), selected = join(f.project, 'linked.jsonl');
  writeFileSync(outside, JSON.stringify({message: f.secret})); const before = readFileSync(outside);
  try { symlinkSync(outside, selected, 'file'); }
  catch (error) { if (process.platform === 'win32' && error.code === 'EPERM') { t.skip('Windows file symlink privilege unavailable'); return; } throw error; }
  const denied = await f.run('preview', '--scope', 'log', '--log', selected, '--force');
  assert.equal(denied.code, 2); assert.match(denied.err, /symbolic link/);
  assert.deepEqual(readFileSync(outside), before);
  assert.equal(existsSync(join(f.home, '.agent-secret-scan')), false);
  console.log('D17 file-link PASS: external file unchanged; preview refused with exit 2.');
});
