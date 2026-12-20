import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../dist/main.js';
import { redactFile } from '../dist/redact.js';
import { fakeSecrets } from '../scripts/fixture.mjs';

test('RC2 scope: preview and write stay in project A, shared history preserves B and personal settings', async () => {
  const root = mkdtempSync(join(tmpdir(), 'rc2-scope-'));
  try {
    const home = join(root, 'home'), a = join(root, 'A'), b = join(root, 'B');
    for (const dir of [home, a, b]) mkdirSync(join(dir, '.claude'), { recursive: true });
    const secret = fakeSecrets().githubToken;
    const body = JSON.stringify({ permissions: { allow: [`Bash(echo ${secret})`] } });
    const file = join(a, '.claude', 'settings.json'), other = join(b, '.claude', 'settings.json'), personal = join(home, '.claude', 'settings.json');
    for (const path of [file, other, personal]) writeFileSync(path, body);
    writeFileSync(file + '.bak', 'unrelated old copy');
    const history = join(home, '.claude', 'history.jsonl');
    const bLine = JSON.stringify({ project: b, display: secret });
    writeFileSync(history, JSON.stringify({ project: a, display: secret }) + '\n' + bLine + '\n');
    const args = ['--cwd', a, '--home', home, '--project-only', '--days', '7', '--force', '--no-color', '--progress', 'off'];
    let stdout = '', stderr = '';
    const io = { out: s => stdout += s, err: s => stderr += s, stdin: async () => '' };
    assert.equal(await main(['redact', '--dry-run', ...args], io, {}), 0);
    assert.ok(stdout.includes(file));
    assert.ok(stdout.includes(history));
    assert.equal(readFileSync(file, 'utf8'), body);
    assert.equal(existsSync(file + '.bak.1'), false);
    stdout = ''; stderr = '';
    assert.equal(await main(['redact', ...args], io, {}), 0);
    assert.ok(stderr.includes(`${file}: 1 edits`));
    assert.ok(stderr.includes(`${history}: 1 edits`));
    assert.ok(!stderr.includes(other));
    assert.equal(readFileSync(other, 'utf8'), body);
    assert.equal(readFileSync(personal, 'utf8'), body);
    assert.equal(readFileSync(history, 'utf8').split('\n')[1], bLine);
    assert.ok(stdout.includes(file + '.bak.1'));
    assert.equal(readFileSync(file + '.bak', 'utf8'), 'unrelated old copy');
    assert.equal(readFileSync(file + '.bak.1', 'utf8'), body);
    assert.ok(!(stdout + stderr).includes(secret));
    stdout = ''; stderr = '';
    assert.equal(await main(args, io, {}), 0);
    for (const path of [file + '.bak', file + '.bak.1', history + '.bak']) assert.ok(stderr.includes(path));
    assert.match(stdout, /skipped recovery copies may still hold secrets/);
    assert.doesNotMatch(stdout, /No secrets found|clean/i);
    stdout = '';
    assert.equal(await main([...args, '--json'], io, {}), 0);
    const skipped = JSON.parse(stdout).skippedBackups;
    for (const path of [file + '.bak', file + '.bak.1', history + '.bak']) assert.ok(skipped.includes(path));
    console.log('RC2 scope PASS: A edited; B and personal settings byte-identical; B history record preserved; exact .bak/.bak.1/history backup paths reported; no secret output.');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('RC2 failed write names the created recovery copy and preserves original', async () => {
  const root = mkdtempSync(join(tmpdir(), 'rc2-copy-'));
  try {
    const file = join(root, 'default.rules'), secret = fakeSecrets().githubToken;
    writeFileSync(file, `allow ${secret}`);
    const result = await redactFile(file, 'codex-rules', [[secret, 'github-token']], {
      dryRun: false, backup: true, force: true, rename: () => { throw Object.assign(new Error('invented full disk'), { code: 'ENOSPC' }); },
    });
    assert.equal(result.error, true);
    assert.equal(result.written, false);
    assert.equal(result.backup, file + '.bak');
    assert.equal(readFileSync(file, 'utf8'), readFileSync(result.backup, 'utf8'));
    assert.equal(existsSync(file + '.agent-secret-scan.tmp'), false);
    console.log('RC2 failed-write PASS: recovery path retained, original byte-identical, temporary output removed.');
  } finally { rmSync(root, { recursive: true, force: true }); }
});


test('D2 no backups retains the ordinary no-secrets headline and empty JSON array', async () => {
  const root = mkdtempSync(join(tmpdir(), 'rc2-empty-'));
  try {
    let stdout = '';
    const io = {out: s => stdout += s, err: () => {}, stdin: async () => ''};
    const args = ['--cwd', root, '--home', root, '--no-home', '--no-color', '--progress', 'off'];
    assert.equal(await main(args, io, {}), 0);
    assert.match(stdout, /No secrets found/);
    stdout = '';
    assert.equal(await main([...args, '--json'], io, {}), 0);
    assert.deepEqual(JSON.parse(stdout).skippedBackups, []);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('D3 summary counts two successful writes and names the third failed file and recovery copy', async () => {
  const root = mkdtempSync(join(tmpdir(), 'rc2-three-'));
  const originalRename = fs.renameSync;
  try {
    const files = ['one', 'two', 'three'].map(n => join(root, n, '.claude', 'settings.json'));
    const body = JSON.stringify({permissions: {allow: [`Bash(echo ${fakeSecrets().githubToken})`]}});
    for (const file of files) { mkdirSync(join(file, '..'), {recursive: true}); writeFileSync(file, body); }
    fs.renameSync = (from, to) => { if (to === files[1]) throw Object.assign(new Error('invented full disk'), {code: 'ENOSPC'}); return originalRename(from, to); };
    syncBuiltinESMExports();
    let stdout = '';
    const io = {out: s => stdout += s, err: () => {}, stdin: async () => ''};
    const code = await main(['redact', '--cwd', root, '--home', root, '--no-home', '--recursive', '--no-color', '--progress', 'off'], io, {});
    assert.equal(code, 1);
    assert.match(stdout, /Made 2 replacements/);
    assert.ok(stdout.includes(files[1]));
    assert.ok(stdout.includes('recovery copy: ' + files[1] + '.bak'));
    assert.equal(readFileSync(files[1], 'utf8'), body);
    for (const file of [files[0], files[2]]) assert.notEqual(readFileSync(file, 'utf8'), body);
    console.log('D3 PASS: Made 2 replacements; failed file and exact .bak reported; original preserved.');
  } finally { fs.renameSync = originalRename; syncBuiltinESMExports(); rmSync(root, {recursive: true, force: true}); }
});
