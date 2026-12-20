import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isUnstableInstallPath, UNSTABLE_INSTALL_WARNING } from '../dist/codex.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const scratch = () => mkdtempSync(join(tmpdir(), 'codex-undo-install-route-'));

function copyCli(target) {
  mkdirSync(target, { recursive: true });
  cpSync(dist, join(target, 'dist'), { recursive: true });
  writeFileSync(join(target, 'package.json'), '{"type":"module"}\n');
  return join(target, 'dist', 'cli.js');
}

function run(cli, args, codexHome, cwd = process.cwd()) {
  return spawnSync(process.execPath, [cli, ...args, '--no-color'], {
    encoding: 'utf8',
    cwd,
    env: { ...process.env, CODEX_HOME: codexHome },
  });
}

function hooksWithUnrelated() {
  return {
    hooks: {
      Notification: [{ hooks: [{ type: 'command', command: 'echo unrelated' }] }],
    },
    keep: true,
  };
}

test('temporary install detection uses canonical roots and exact path components', () => {
  const stable = join(root, 'node_modules', 'codex-undo-npx-cache', 'dist', 'cli.js');
  const similar = join(root, 'node_modules', '_npxx', 'codex-undo', 'dist', 'cli.js');
  const customNpx = join(root, 'node_modules', 'custom-cache', '_npx', 'pkg', 'codex-undo', 'dist', 'cli.js');
  assert.equal(isUnstableInstallPath(stable), false);
  assert.equal(isUnstableInstallPath(similar), false);
  assert.equal(isUnstableInstallPath(customNpx), true);
  assert.equal(isUnstableInstallPath(join(tmpdir(), 'stable-looking-sibling')), true);
  const alternateRoot = process.platform === 'win32'
    ? join(process.env.SystemRoot ?? process.env.windir ?? 'C:\\Windows', 'Temp')
    : '/var/tmp';
  assert.equal(isUnstableInstallPath(join(alternateRoot, 'codex-undo-route-alt-root', 'dist', 'cli.js')), true);
  assert.equal(isUnstableInstallPath(join(`${alternateRoot}-sibling`, 'codex-undo', 'dist', 'cli.js')), false);
});

test('temporary root aliases still classify a missing descendant', (t) => {
  const runRoot = scratch();
  const target = join(runRoot, 'temporary-root');
  const alias = join(runRoot, 'temporary-root-alias');
  mkdirSync(target, { recursive: true });
  try {
    symlinkSync(target, alias, process.platform === 'win32' ? 'junction' : 'dir');
  } catch (error) {
    const code = error?.code;
    if (['EACCES', 'EPERM', 'ENOTSUP', 'EOPNOTSUPP'].includes(code)) {
      t.skip(`symlink creation unavailable (${code})`);
      rmSync(runRoot, { recursive: true, force: true });
      return;
    }
    rmSync(runRoot, { recursive: true, force: true });
    throw error;
  }
  try {
    const missingChild = join(alias, 'not-yet-created', 'dist', 'cli.js');
    assert.equal(isUnstableInstallPath(missingChild, [target]), true);
  } finally {
    rmSync(runRoot, { recursive: true, force: true });
  }
});

test('npx cache writes refuse before creating home or backup, while preview warns and remove remains allowed', () => {
  const runRoot = scratch();
  try {
    const cacheCli = copyCli(join(runRoot, 'cache', '_npx', 'custom-cache', 'node_modules', 'codex-undo'));
    const missingHome = join(runRoot, 'missing-home');
    const refusedMissing = run(cacheCli, ['install-codex', '--write', '--codex-home', missingHome], missingHome);
    assert.equal(refusedMissing.status, 2);
    assert.match(refusedMissing.stderr, new RegExp(UNSTABLE_INSTALL_WARNING.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(existsSync(missingHome), false);

    const home = join(runRoot, 'existing-home');
    mkdirSync(home, { recursive: true });
    const original = JSON.stringify(hooksWithUnrelated());
    writeFileSync(join(home, 'hooks.json'), original);
    const preview = run(cacheCli, ['install-codex', '--codex-home', home], home);
    assert.equal(preview.status, 0, preview.stderr);
    assert.match(preview.stdout, new RegExp(UNSTABLE_INSTALL_WARNING.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(readFileSync(join(home, 'hooks.json'), 'utf8'), original);
    assert.deepEqual(readdirSync(home).sort(), ['hooks.json']);

    const refused = run(cacheCli, ['install-codex', '--write', '--command', 'codex-undo hook --agent codex', '--codex-home', home], home);
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, new RegExp(UNSTABLE_INSTALL_WARNING.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(readFileSync(join(home, 'hooks.json'), 'utf8'), original);
    assert.deepEqual(readdirSync(home).sort(), ['hooks.json']);

    const plainTempCli = copyCli(join(runRoot, 'plain-temp-copy', 'codex-undo'));
    const plainTempHome = join(runRoot, 'plain-temp-home');
    const refusedPlainTemp = run(plainTempCli, ['install-codex', '--write', '--codex-home', plainTempHome], plainTempHome);
    assert.equal(refusedPlainTemp.status, 2);
    assert.match(refusedPlainTemp.stderr, new RegExp(UNSTABLE_INSTALL_WARNING.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(existsSync(plainTempHome), false);

    const stale = {
      hooks: {
        PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node "C:/old/codex-undo/dist/cli.js" hook --agent codex' }] }],
        Notification: [{ hooks: [{ type: 'command', command: 'echo unrelated' }] }],
      },
      keep: true,
    };
    writeFileSync(join(home, 'hooks.json'), JSON.stringify(stale));
    const removed = run(cacheCli, ['install-codex', '--remove', '--codex-home', home], home);
    assert.equal(removed.status, 0, removed.stderr);
    const after = JSON.parse(readFileSync(join(home, 'hooks.json'), 'utf8'));
    assert.equal(after.keep, true);
    assert.equal(after.hooks.PreToolUse, undefined);
    assert.equal(after.hooks.Notification[0].hooks[0].command, 'echo unrelated');
    assert.ok(readdirSync(home).some(name => name.startsWith('hooks.json.bak-')));
  } finally {
    rmSync(runRoot, { recursive: true, force: true });
  }
});

test('stable package copy installs with backup and idempotence, rejects npx commands, and removes only its hooks', () => {
  const runRoot = scratch();
  const stableRoot = join(root, 'node_modules', `.codex-undo-install-route-${process.pid}-${Date.now()}`);
  try {
    const stableCli = copyCli(stableRoot);
    const home = join(runRoot, 'codex-home');
    const store = join(runRoot, 'store');
    const project = join(runRoot, 'project');
    mkdirSync(home, { recursive: true });
    mkdirSync(project, { recursive: true });
    writeFileSync(join(project, 'file.txt'), 'before\n');
    const original = JSON.stringify(hooksWithUnrelated());
    writeFileSync(join(home, 'hooks.json'), original);

    const preview = run(stableCli, ['install-codex', '--codex-home', home], home, runRoot);
    assert.equal(preview.status, 0, preview.stderr);
    assert.equal(readFileSync(join(home, 'hooks.json'), 'utf8'), original);

    const installed = run(stableCli, ['install-codex', '--write', '--codex-home', home], home, runRoot);
    assert.equal(installed.status, 0, installed.stderr);
    const config = JSON.parse(readFileSync(join(home, 'hooks.json'), 'utf8'));
    const expected = `node "${stableCli.replace(/\\/g, '/')}" hook --agent codex`;
    assert.equal(config.hooks.PreToolUse[0].hooks[0].command, expected);
    assert.equal(config.hooks.UserPromptSubmit[0].hooks[0].command, expected);
    const backups = readdirSync(home).filter(name => name.startsWith('hooks.json.bak-'));
    assert.equal(backups.length, 1);
    assert.equal(readFileSync(join(home, backups[0]), 'utf8'), original);

    const second = run(stableCli, ['install-codex', '--write', '--codex-home', home], home);
    assert.equal(second.status, 0, second.stderr);
    assert.deepEqual(readdirSync(home).filter(name => name.startsWith('hooks.json.bak-')), backups);

    const npxHome = join(runRoot, 'npx-home');
    const npx = run(stableCli, ['install-codex', '--write', '--command', 'npx codex-undo@0.1.0 hook --agent codex', '--codex-home', npxHome], npxHome);
    assert.equal(npx.status, 2);
    assert.equal(existsSync(npxHome), false);
    assert.match(npx.stderr, /must not use npx/);

    const status = run(stableCli, ['status', '--cwd', project, '--store', store, '--codex-home', home], home);
    assert.equal(status.status, 0, status.stderr);
    const snapshot = run(stableCli, ['snapshot', '--cwd', project, '--store', store, '--codex-home', home], home);
    assert.equal(snapshot.status, 0, snapshot.stderr);
    writeFileSync(join(project, 'file.txt'), 'after\n');
    const dryRun = run(stableCli, ['undo', '--dry-run', '--cwd', project, '--store', store, '--codex-home', home], home);
    assert.equal(dryRun.status, 0, dryRun.stderr);
    assert.equal(readFileSync(join(project, 'file.txt'), 'utf8'), 'after\n');

    const beforeRemoval = readFileSync(join(home, 'hooks.json'), 'utf8');
    const removed = run(stableCli, ['install-codex', '--remove', '--codex-home', home], home, runRoot);
    assert.equal(removed.status, 0, removed.stderr);
    const after = JSON.parse(readFileSync(join(home, 'hooks.json'), 'utf8'));
    assert.equal(after.keep, true);
    assert.equal(after.hooks.PreToolUse, undefined);
    assert.equal(after.hooks.UserPromptSubmit, undefined);
    assert.equal(after.hooks.Notification[0].hooks[0].command, 'echo unrelated');
    const removalBackups = readdirSync(home).filter(name => name.startsWith('hooks.json.bak-'));
    assert.ok(removalBackups.some(name => readFileSync(join(home, name), 'utf8') === beforeRemoval));
  } finally {
    rmSync(stableRoot, { recursive: true, force: true });
    rmSync(runRoot, { recursive: true, force: true });
  }
});
