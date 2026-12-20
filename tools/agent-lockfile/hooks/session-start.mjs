#!/usr/bin/env node
// SessionStart hook of the agent-lockfile plugin. Warns (never blocks) when agent-lock.json no longer
// matches the skills, plugins, hooks and MCP servers on disk. Prints nothing when there is no lockfile
// or everything matches. Always exits 0.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let raw = '';
let input = {};
try {
  raw = readFileSync(0, 'utf8');
  input = JSON.parse(raw || '{}');
} catch { /* no input */ }
const cwd = typeof input.cwd === 'string' ? input.cwd : process.cwd();
const configHome = process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
const hasLock = existsSync(join(cwd, 'agent-lock.json')) || existsSync(join(configHome, 'agent-lockfile', 'agent-lock.json'));
if (!hasLock) process.exit(0);

// The session's cwd goes to the CLI on stdin, never on a command line.
const root = process.env.CLAUDE_PLUGIN_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const local = join(root, 'dist', 'cli.js');
const opts = { input: raw || JSON.stringify({ cwd }), encoding: 'utf8', timeout: 25000 };
if (!existsSync(local)) {
  process.stderr.write('agent-lockfile: bundled dist/cli.js is missing; build the installed plugin before using its hook.\n');
  process.exit(0);
}
const r = spawnSync(process.execPath, [local, 'check', '--hook', '--no-color'], opts);
if (r.status === 0 && r.stdout && r.stdout.trim().startsWith('{')) process.stdout.write(r.stdout);
process.exit(0);
