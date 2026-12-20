import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildFixture, SERVER } from '../scripts/fixture.mjs';
import { runClients, configFiles } from '../dist/clients.js';
import { run, find } from './helpers.mjs';
import { finish, renderHuman } from '../dist/report.js';

const fx = buildFixture();
process.on('exit', () => rmSync(fx.root, { recursive: true, force: true }));
const env = { home: fx.home, cwd: fx.cwd, platform: 'linux', env: {} };

test('finds remote servers in Claude Code, Cursor (mcp-remote) and VS Code configs', () => {
  const { entries } = runClients(env);
  const names = entries.map(e => `${e.client}:${e.name}`).sort();
  assert.deepEqual(names, ['Claude Code:shop', 'Claude Code:shop-sse', 'Claude Code:shop-static', 'Claude Code:tickets', 'Cursor:shop', 'VS Code:shop']);
  assert.equal(entries.find(e => e.client === 'Cursor').via, 'mcp-remote');
});

test('flags Claude Code entries without type, static Authorization headers, SSE and VS Code oauth without clientId', () => {
  const { steps } = runClients(env);
  const report = { steps };
  assert.ok(find(report, 1, 'FAIL', /"tickets" has a url but no type/));
  assert.ok(find(report, 1, 'INFO', /static Authorization header is set: Claude Code uses it/));
  assert.ok(find(report, 1, 'WARN', /deprecated SSE/));
  assert.ok(find(report, 1, 'WARN', /"oauth" is set without clientId/));
  assert.ok(find(report, 1, 'INFO', /Scopes are pinned to "mcp:read"/));
});

test('reads cached sign-ins: expired Claude Code token without refresh, valid mcp-remote token matched by hash', () => {
  const { steps, logins } = runClients(env, SERVER);
  const report = { steps };
  assert.ok(find(report, 2, 'WARN', /Claude Code: access token for https:\/\/mcp.example.com\/mcp expired 3.0 h ago/));
  assert.ok(find(report, 2, 'WARN', /Claude Code: no refresh token cached/));
  assert.ok(find(report, 2, 'PASS', /mcp-remote: access token for https:\/\/mcp.example.com\/mcp valid for 40 min/));
  assert.equal(logins.length, 2);
});

test('filtering by URL ignores other servers and trailing slashes', () => {
  const { entries } = runClients(env, SERVER + '/');
  assert.ok(entries.every(e => e.url === SERVER));
  assert.equal(entries.length, 4);
});

test('the CLI never prints header values or cached tokens, and changes no files', async () => {
  const before = statSync(join(fx.home, '.claude.json')).mtimeMs;
  const content = readFileSync(join(fx.home, '.claude.json'), 'utf8');
  const internal=runClients(env);
  const report=finish('internal-clients-fixture',undefined,'0.1.0',internal.steps,false);
  const r={code:report.exitCode,stdout:renderHuman(report,false,[])};
  const j={stdout:JSON.stringify(report)};
  for (const secret of Object.values(fx.secrets)) {
    assert.ok(!r.stdout.includes(secret), 'human output leaks a secret');
    assert.ok(!j.stdout.includes(secret), 'JSON output leaks a secret');
  }
  assert.equal(r.code, 1);
  assert.equal(statSync(join(fx.home, '.claude.json')).mtimeMs, before);
  assert.equal(readFileSync(join(fx.home, '.claude.json'), 'utf8'), content);
});

test('config file locations per platform', () => {
  const mac = configFiles({ home: '/Users/a', cwd: '/w', platform: 'darwin', env: {} }).map(f => f.file);
  assert.ok(mac.includes(join('/Users/a', 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')));
  assert.ok(mac.includes(join('/Users/a', 'Library', 'Application Support', 'Code', 'User', 'mcp.json')));
  const lin = configFiles({ home: '/home/a', cwd: '/w', platform: 'linux', env: { CLAUDE_CONFIG_DIR: '/cfg' } }).map(f => f.file);
  assert.ok(lin.includes(join('/cfg', '.claude.json')));
  assert.ok(lin.includes(join('/home/a', '.cursor', 'mcp.json')));
  assert.ok(lin.includes(join('/w', '.vscode', 'mcp.json')));
});
