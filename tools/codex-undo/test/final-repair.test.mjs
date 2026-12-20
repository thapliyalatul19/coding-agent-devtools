import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, rmSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { codexHooks, installCodex, mergeHooks } from '../dist/codex.js';

const output = mkdtempSync(join(tmpdir(), 'codex-undo-final-repair-'));
after(() => rmSync(output, { recursive: true, force: true }));
const fixture = (name) => mkdtempSync(join(output, `${name}-`));

test('final migration uses the owned hook boundary and preserves the command suffix', () => {
  const home = fixture('migration');
  try {
    const oldAbsolute = 'node "C:/hook/archive/codex-undo/dist/cli.js" hook --agent codex --json --timeout 17';
    const oldRegistry = 'npx -y codex-undo@latest hook --agent codex --verbose';
    const mine = {
      rootMetadata: { keep: true, revision: 7 },
      hooks: {
        PreToolUse: [{
          matcher: 'Bash',
          groupMetadata: { owner: 'synthetic', enabled: true },
          hooks: [
            { type: 'command', command: oldAbsolute, timeout: 30, hookMetadata: 'preserve' },
            { type: 'command', command: 'echo unrelated', timeout: 9 },
          ],
        }],
        UserPromptSubmit: [{
          matcher: 'prompt',
          groupMetadata: { source: 'synthetic' },
          hooks: [{ type: 'command', command: oldRegistry }],
        }],
        Notification: [{ hooks: [{ type: 'command', command: 'echo codex-undo hook' }] }],
      },
    };
    const path = join(home, 'hooks.json');
    writeFileSync(path, JSON.stringify(mine));
    const original = readFileSync(path);
    const expected = codexHooks().hooks.PreToolUse[0].hooks[0].command;
    const expectedAbsolute = `${expected} --json --timeout 17`;
    const expectedRegistry = `${expected} --verbose`;

    const preview = installCodex({ home, write: false, remove: false });
    assert.equal(preview.wrote, false);
    assert.equal(preview.migrated, 2);
    assert.equal(preview.backup, undefined);
    assert.deepEqual(readFileSync(path), original);
    assert.deepEqual(readdirSync(home), ['hooks.json']);
    assert.equal(preview.config.hooks.PreToolUse[0].hooks[0].command, expectedAbsolute);
    assert.equal(preview.config.hooks.UserPromptSubmit[0].hooks[0].command, expectedRegistry);
    assert.equal(preview.config.hooks.PreToolUse[0].hooks[1].command, 'echo unrelated');
    assert.deepEqual(preview.config.rootMetadata, mine.rootMetadata);
    assert.deepEqual(preview.config.hooks.PreToolUse[0].groupMetadata, mine.hooks.PreToolUse[0].groupMetadata);
    assert.deepEqual(preview.config.hooks.Notification, mine.hooks.Notification);

    const written = installCodex({ home, write: true, remove: false, now: new Date('2026-12-18T20:00:00Z') });
    assert.equal(written.wrote, true);
    assert.equal(written.migrated, 2);
    assert.ok(written.backup);
    assert.deepEqual(readFileSync(written.backup), original);
    const after = JSON.parse(readFileSync(path, 'utf8'));
    assert.deepEqual(after.rootMetadata, mine.rootMetadata);
    assert.deepEqual(after.hooks.PreToolUse[0].groupMetadata, mine.hooks.PreToolUse[0].groupMetadata);
    assert.equal(after.hooks.PreToolUse[0].hooks[0].command, expectedAbsolute);
    assert.deepEqual(after.hooks.PreToolUse[0].hooks[1], mine.hooks.PreToolUse[0].hooks[1]);
    assert.equal(after.hooks.UserPromptSubmit[0].hooks[0].command, expectedRegistry);
    assert.deepEqual(after.hooks.Notification, mine.hooks.Notification);

    const writtenBytes = readFileSync(path);
    const backups = readdirSync(home).filter((entry) => entry.startsWith('hooks.json.bak-'));
    const second = installCodex({ home, write: true, remove: false, now: new Date('2026-12-18T20:01:00Z') });
    assert.equal(second.wrote, false);
    assert.equal(second.already, true);
    assert.equal(second.migrated, 0);
    assert.deepEqual(readFileSync(path), writtenBytes);
    assert.deepEqual(readdirSync(home).filter((entry) => entry.startsWith('hooks.json.bak-')), backups);
  } finally {
    assert.ok(existsSync(home));
  }
});

test('final migration also handles a replacement path containing a hook directory', () => {
  const oldCommand = 'node "C:/old/codex-undo/dist/cli.js" hook --agent codex --json';
  const replacement = 'node "C:/installed/hook/archive/codex-undo/dist/cli.js" hook --agent codex --json';
  const existing = {
    rootMetadata: { keep: 'root' },
    hooks: {
      PreToolUse: [{
        matcher: 'Bash',
        groupMetadata: { keep: 'group' },
        hooks: [{ type: 'command', command: oldCommand, timeout: 30 }],
      }],
    },
  };
  const result = mergeHooks(existing, codexHooks(replacement));
  assert.equal(result.migrated, 1);
  assert.equal(result.merged.hooks.PreToolUse[0].hooks[0].command, replacement);
  assert.deepEqual(result.merged.rootMetadata, existing.rootMetadata);
  assert.deepEqual(result.merged.hooks.PreToolUse[0].groupMetadata, existing.hooks.PreToolUse[0].groupMetadata);
});

test('public descriptions and CLI help state bounded hook coverage', () => {
  const root = join(process.cwd());
  const expected = 'Codex undo for Codex CLI and Claude Code users: local snapshots for supported hook events, including shell-command file effects while the hook is active, with one-command restore.';
  const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const pluginJson = JSON.parse(readFileSync(join(root, '.claude-plugin', 'plugin.json'), 'utf8'));
  const marketplaceJson = JSON.parse(readFileSync(join(root, '.claude-plugin', 'marketplace.json'), 'utf8'));
  assert.equal(packageJson.description, expected);
  assert.equal(pluginJson.description, expected);
  assert.equal(marketplaceJson.plugins[0].description, expected);
  for (const description of [packageJson.description, pluginJson.description, marketplaceJson.plugins[0].description]) {
    assert.doesNotMatch(description, /before (?:every|each) agent change/i);
  }

  const help = spawnSync(process.execPath, ['dist/cli.js', '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr);
  const normalized = help.stdout.replace(/\s+/g, ' ');
  assert.match(normalized, /included project files before supported tool and turn events while hooks are active and trusted/i);
  assert.match(normalized, /shell-command file effects are included when a supported hook event fires/i);
  assert.doesNotMatch(normalized, /before (?:every|each) agent change/i);
});
