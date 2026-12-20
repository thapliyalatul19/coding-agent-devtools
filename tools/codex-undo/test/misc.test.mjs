import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { diffLines, unifiedDiff, isBinary, splitLines } from '../dist/diff.js';
import { installCodex, mergeHooks, codexHooks, hasOurHooks, configTomlWarnings } from '../dist/codex.js';
import { parseAge } from '../dist/prune.js';

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const tmp = () => mkdtempSync(join(tmpdir(), 'codex-undo-t-'));

test('line diff finds the smallest edit', () => {
  const e = diffLines(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'e']);
  assert.deepEqual(e.map(x => x.op + x.line), [' a', '-b', '+x', ' c', ' d', '+e']);
  assert.deepEqual(diffLines([], []), []);
  assert.deepEqual(diffLines(['a'], []).map(x => x.op), ['-']);
  assert.deepEqual(diffLines([], ['a', 'b']).map(x => x.op), ['+', '+']);
});

test('unified diff has correct hunk headers and context', () => {
  const old = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  const neu = old.replace('line 10\n', 'line ten\n');
  const d = unifiedDiff(old, neu, 'a/f', 'b/f');
  assert.deepEqual(d.slice(0, 3), ['--- a/f', '+++ b/f', '@@ -7,7 +7,7 @@']);
  assert.ok(d.includes('-line 10') && d.includes('+line ten'));
  const added = unifiedDiff('', 'x\ny\n', '/dev/null', 'b/n');
  assert.equal(added[2], '@@ -0,0 +1,2 @@');
});

test('far-apart changes give separate hunks; CRLF is handled', () => {
  const old = Array.from({ length: 40 }, (_, i) => `l${i}`).join('\r\n');
  const neu = old.replace('l2\r', 'X\r').replace('l35', 'Y');
  const d = unifiedDiff(old, neu, 'a', 'b');
  assert.equal(d.filter(l => l.startsWith('@@')).length, 2);
  assert.deepEqual(splitLines('a\r\nb\r\n'), ['a', 'b']);
});

test('binary detection looks for NUL bytes', () => {
  assert.equal(isBinary(Buffer.from('plain text\n')), false);
  assert.equal(isBinary(Buffer.from([0x89, 0x50, 0, 1])), true);
});

test('ages parse for prune --older-than', () => {
  assert.equal(parseAge('7d'), 7 * 86400e3);
  assert.equal(parseAge('12h'), 12 * 3600e3);
  assert.equal(parseAge('30m'), 30 * 60e3);
  assert.equal(parseAge('2w'), 14 * 86400e3);
  assert.equal(parseAge('3'), 3 * 86400e3);
  assert.equal(parseAge('soon'), undefined);
});

test('install-codex prints the config and writes nothing by default', () => {
  const home = tmp();
  try {
    const r = spawnSync(process.execPath, [cli, 'install-codex', '--codex-home', home, '--no-color'], { encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.match(r.stdout, /"PreToolUse"/);
    assert.match(r.stdout, /\^\(Bash\|apply_patch\)\$/);
    const installedCommand = `node "${cli.replace(/\\/g, '/')}" hook --agent codex`;
    const config = JSON.parse(r.stdout.slice(r.stdout.indexOf('{'), r.stdout.indexOf('\n\nNext:')));
    const installedCommands = [
      config.hooks.PreToolUse[0].hooks[0].command,
      config.hooks.UserPromptSubmit[0].hooks[0].command,
    ];
    assert.deepEqual(installedCommands, [installedCommand, installedCommand]);
    for (const command of installedCommands) assert.doesNotMatch(command, /\bnpx\b|@latest/);
    assert.doesNotMatch(r.stdout, /\bnpx\b|@latest/);
    assert.match(r.stdout, /\/hooks/);
    assert.deepEqual(readdirSync(home), []);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('install-codex --write keeps existing hooks, backs up, is idempotent, and --remove undoes it', () => {
  const home = tmp();
  try {
    const mine = { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'my-policy-check' }] }] }, other: 1 };
    writeFileSync(join(home, 'hooks.json'), JSON.stringify(mine));
    const r1 = installCodex({ home, write: true, remove: false });
    assert.equal(r1.wrote, true);
    assert.ok(r1.backup && readFileSync(r1.backup, 'utf8') === JSON.stringify(mine));
    const after = JSON.parse(readFileSync(join(home, 'hooks.json'), 'utf8'));
    assert.equal(after.other, 1);
    assert.equal(after.hooks.PreToolUse.length, 2);
    assert.equal(after.hooks.PreToolUse[0].hooks[0].command, 'my-policy-check');
    assert.ok(hasOurHooks(after));
    assert.deepEqual(r1.added.sort(), ['PreToolUse', 'UserPromptSubmit']);
    const r2 = installCodex({ home, write: true, remove: false });
    assert.equal(r2.wrote, false);
    assert.equal(r2.already, true);
    const r3 = installCodex({ home, write: true, remove: true });
    assert.equal(r3.removed, 2);
    const back = JSON.parse(readFileSync(join(home, 'hooks.json'), 'utf8'));
    assert.deepEqual(back.hooks, mine.hooks);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('install-codex migrates old owned commands and preserves mixed unrelated hooks', () => {
  const home = tmp();
  try {
    const oldAbsolute = 'node "C:/old/codex-undo/dist/cli.js" hook --agent codex';
    const oldRegistry = 'npx -y codex-undo@latest hook --agent codex';
    const mine = {
      other: { keep: true },
      hooks: {
        PreToolUse: [{ matcher: 'Bash', hooks: [
          { type: 'command', command: oldAbsolute, timeout: 30 },
          { type: 'command', command: 'my-policy-check', timeout: 9 },
        ] }],
        UserPromptSubmit: [{ hooks: [{ type: 'command', command: oldRegistry }] }],
        Notification: [{ hooks: [{ type: 'command', command: 'echo codex-undo hook' }] }],
      },
    };
    writeFileSync(join(home, 'hooks.json'), JSON.stringify(mine));
    const original = readFileSync(join(home, 'hooks.json'), 'utf8');
    const preview = installCodex({ home, write: false, remove: false });
    assert.equal(preview.wrote, false);
    assert.equal(preview.migrated, 2);
    assert.equal(readFileSync(join(home, 'hooks.json'), 'utf8'), original);
    const expected = codexHooks().hooks.PreToolUse[0].hooks[0].command;
    assert.equal(preview.config.hooks.PreToolUse[0].hooks[0].command, expected);
    assert.equal(preview.config.hooks.UserPromptSubmit[0].hooks[0].command, expected);

    const written = installCodex({ home, write: true, remove: false, now: new Date('2026-12-18T20:00:00Z') });
    assert.equal(written.wrote, true);
    assert.equal(written.migrated, 2);
    assert.ok(written.backup && readFileSync(written.backup, 'utf8') === original);
    const after = JSON.parse(readFileSync(join(home, 'hooks.json'), 'utf8'));
    assert.deepEqual(after.other, mine.other);
    assert.equal(after.hooks.PreToolUse[0].hooks[0].command, expected);
    assert.deepEqual(after.hooks.PreToolUse[0].hooks[1], mine.hooks.PreToolUse[0].hooks[1]);
    assert.equal(after.hooks.UserPromptSubmit[0].hooks[0].command, expected);
    assert.deepEqual(after.hooks.Notification, mine.hooks.Notification);
    assert.doesNotMatch(JSON.stringify(after), /codex-undo@latest|C:\/old\/codex-undo/);

    const second = installCodex({ home, write: true, remove: false });
    assert.equal(second.wrote, false);
    assert.equal(second.already, true);
    assert.equal(second.migrated, 0);
    assert.deepEqual(second.added, []);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('install-codex refuses to touch a broken hooks.json', () => {
  const home = tmp();
  try {
    writeFileSync(join(home, 'hooks.json'), '{ broken');
    assert.throws(() => installCodex({ home, write: true, remove: false }), /not valid JSON/);
    assert.equal(readFileSync(join(home, 'hooks.json'), 'utf8'), '{ broken');
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('config.toml warnings: inline hooks and hooks turned off', () => {
  const home = tmp();
  try {
    writeFileSync(join(home, 'config.toml'), 'model = "x"\n\n[features]\nhooks = false\n\n[[hooks.PreToolUse]]\nmatcher = "Bash"\n');
    const w = configTomlWarnings(home);
    assert.equal(w.length, 2);
    writeFileSync(join(home, 'config.toml'), '[features]\nother = true\n');
    assert.deepEqual(configTomlWarnings(home), []);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test('mergeHooks with a custom command (global install)', () => {
  const { merged } = mergeHooks({}, codexHooks('codex-undo hook --agent codex'));
  assert.equal(merged.hooks.UserPromptSubmit[0].hooks[0].command, 'codex-undo hook --agent codex');
  assert.ok(hasOurHooks(merged));
  assert.equal(hasOurHooks({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'echo codex-undo-ish' }] }] } }), false);
});

test('--help, --version, unknown commands and the home-folder guard', () => {
  const h = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  assert.equal(h.status, 0);
  assert.match(h.stdout, /codex-undo undo \[N\]/);
  assert.match(spawnSync(process.execPath, [cli, '--version'], { encoding: 'utf8' }).stdout, /^\d+\.\d+\.\d+\n$/);
  const u = spawnSync(process.execPath, [cli, 'frobnicate', '--cwd', tmpdir()], { encoding: 'utf8' });
  assert.equal(u.status, 2);
  const store = tmp();
  try {
    const home = spawnSync(process.execPath, [cli, 'snapshot', '--cwd', '/', '--store', store], { encoding: 'utf8' });
    assert.equal(home.status, 2);
    assert.match(home.stderr, /home folder or a drive root/);
  } finally { rmSync(store, { recursive: true, force: true }); }
});

test('the hooks.json of the Claude Code plugin is valid and never blocks', () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const cfg = JSON.parse(readFileSync(join(root, 'hooks', 'hooks.json'), 'utf8'));
  const pre = cfg.hooks.PreToolUse[0];
  for (const tool of ['Bash', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit']) assert.ok(pre.matcher.split('|').includes(tool), tool);
  const claudeCommand = 'node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" hook --agent claude-code';
  assert.equal(pre.hooks[0].command, claudeCommand);
  assert.doesNotMatch(pre.hooks[0].command, /\bnpx\b|@latest/);
  assert.ok(cfg.hooks.UserPromptSubmit[0].hooks[0].command.includes('--agent claude-code'));
  assert.equal(cfg.hooks.UserPromptSubmit[0].hooks[0].command, claudeCommand);
  assert.doesNotMatch(cfg.hooks.UserPromptSubmit[0].hooks[0].command, /\bnpx\b|@latest/);
  const plugin = JSON.parse(readFileSync(join(root, '.claude-plugin', 'plugin.json'), 'utf8'));
  assert.equal(plugin.name, 'codex-undo');
  assert.ok(!/^(claude-|anthropic-|cc-plugin-)/.test(plugin.name));
});
