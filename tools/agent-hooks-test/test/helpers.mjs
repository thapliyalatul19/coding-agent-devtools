import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after } from 'node:test';

const roots = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

export function tempRoot(prefix = 'aht-test-') {
  const r = mkdtempSync(join(tmpdir(), prefix));
  roots.push(r);
  return r;
}

export function writeJson(file, data) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2));
}

/** Env for loadHooks that never touches the real machine. */
export function envFor(home, cwd, extra = {}) {
  return {
    home, cwd, platform: process.platform,
    claudeDir: join(home, '.claude'), codexHome: join(home, '.codex'),
    managedDir: null, codexSystemDir: null, ...extra,
  };
}

export const cmd = (command, extra = {}) => ({ type: 'command', command, ...extra });
