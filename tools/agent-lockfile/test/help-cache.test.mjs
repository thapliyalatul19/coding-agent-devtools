import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { run } from '../dist/main.js';

const home = resolve('invented-home');
const local = resolve('invented-local');
const xdg = resolve('invented-xdg');
for (const [name, env, args, expected] of [
  ['plain default', { HOME: home }, [], join(home, '.cache', 'agent-lockfile')],
  ['Windows LOCALAPPDATA', { HOME: home, LOCALAPPDATA: local }, [], process.platform === 'win32' ? join(local, 'agent-lockfile', 'cache') : join(home, '.cache', 'agent-lockfile')],
  ['XDG precedence', { HOME: home, LOCALAPPDATA: local, XDG_CACHE_HOME: xdg }, [], join(xdg, 'agent-lockfile')],
  ['explicit home', { HOME: home, LOCALAPPDATA: local, XDG_CACHE_HOME: xdg }, ['--home', 'invented-selected-home'], join(resolve('invented-selected-home'), '.cache', 'agent-lockfile')],
  ['explicit cache', { HOME: home }, ['--cache-dir', 'invented-cache'], resolve('invented-cache')],
]) {
  test(`F1 help uses actual snapshot folder: ${name}`, async () => {
    let out = ''; let err = '';
    assert.equal(await run(['--help', ...args], { env, out: s => { out += s; }, err: s => { err += s; } }), 0);
    assert.ok(out.includes(expected), 'help must show the selected snapshot folder');
    assert.match(out, /Snapshots can hold extension text; keep them private/);
    assert.equal(err, '');
  });
}
