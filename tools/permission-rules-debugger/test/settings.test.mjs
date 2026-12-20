import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadSettings } from '../dist/settings.js';

test('home project reads one physical settings file and preserves source labels', t => {
  const home = mkdtempSync(join(tmpdir(), 'prd-settings-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, '.claude'));
  const file = join(home, '.claude', 'settings.json');
  writeFileSync(file, JSON.stringify({ permissions: { allow: ['Bash(echo *)'], additionalDirectories: ['./shared', 'shared', join(home, 'shared')] } }));
  const loaded = loadSettings({ home, cwd: home, claudeDir: join(home, '.claude'), platform: process.platform, extraSettings: [file] });
  assert.equal(loaded.rules.length, 1);
  assert.deepEqual(loaded.rules[0].sourceLabels, ['user', 'project', 'extra']);
  assert.equal(loaded.files.filter(f => f.exists).length, 1);
  assert.equal(loaded.additionalDirectories.length, 1);
});

test('same rule in distinct source files retains both anchors', t => {
  const home = mkdtempSync(join(tmpdir(), 'prd-settings-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cwd = join(home, 'project');
  for (const folder of [home, cwd]) {
    mkdirSync(join(folder, '.claude'), { recursive: true });
    writeFileSync(join(folder, '.claude', 'settings.json'), JSON.stringify({ permissions: { deny: ['Read(/private/**)'] } }));
  }
  const loaded = loadSettings({ home, cwd, claudeDir: join(home, '.claude'), platform: process.platform });
  assert.equal(loaded.rules.length, 2);
  assert.notEqual(loaded.rules[0].base, loaded.rules[1].base);
});
