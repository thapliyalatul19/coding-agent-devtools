import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startFake } from '../scripts/fake-servers.mjs';
import { runLogin } from '../dist/login.js';
import { finish, renderHuman } from '../dist/report.js';

const base = { timeoutMs: 5000, protocol: '2025-11-25', register: false, browserClient: false, origin: 'https://client.example', open: false, port: 0, redirectHost: '127.0.0.1', testRefresh: false, loginTimeoutMs: 5000 };

// Plays the user's browser: follows the authorization URL, whose redirect lands on the CLI's callback.
const browser = async url => { await fetch(url); };

const all = steps => steps.flatMap(s => s.checks);

test('login: full authorization code + PKCE flow end to end, with refresh, without printing tokens', async () => {
  const f = await startFake({});
  const dir = mkdtempSync(join(tmpdir(), 'mod-login-'));
  try {
    let authUrl;
    const save = join(dir, 'tokens.json');
    const { steps } = await runLogin(f.mcpUrl, { ...base, testRefresh: true, save }, { onAuthorizeUrl: async u => { authUrl = u; await browser(u); } });
    const checks = all(steps);
    assert.deepEqual(checks.filter(c => c.status === 'FAIL'), []);
    const q = new URL(authUrl).searchParams;
    assert.equal(q.get('code_challenge_method'), 'S256');
    assert.equal(q.get('resource'), f.mcpUrl);
    assert.equal(q.get('scope'), 'mcp:read');
    assert.ok(q.get('state'));
    assert.ok(checks.find(c => c.status === 'PASS' && /Registered a public client/.test(c.title)));
    assert.ok(checks.find(c => c.status === 'PASS' && /authorization code \(state ok, iss ok\)/.test(c.title)));
    assert.ok(checks.find(c => c.status === 'PASS' && /refresh token was issued/.test(c.title)));
    assert.ok(checks.find(c => c.status === 'PASS' && /accepted the new token/.test(c.title)));
    assert.ok(checks.find(c => c.status === 'PASS' && /Refresh works.*rotated/.test(c.title)));
    assert.equal(f.state.refreshed, 1);
    const saved = JSON.parse(readFileSync(save, 'utf8'));
    assert.ok(saved.access_token && saved.refresh_token);
    if (process.platform !== 'win32') assert.equal(statSync(save).mode & 0o777, 0o600);
    const text = renderHuman(finish('login', f.mcpUrl, '0.1.0', steps, false), false, []);
    assert.ok(!text.includes(saved.access_token));
    assert.ok(!text.includes(saved.refresh_token));
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await f.close();
  }
});

test('login: no refresh token issued is a warning, and nothing is saved without --save', async () => {
  const f = await startFake({ issueRefresh: false });
  try {
    const { steps } = await runLogin(f.mcpUrl, base, { onAuthorizeUrl: browser });
    const checks = all(steps);
    assert.ok(checks.find(c => c.status === 'WARN' && /No refresh token was issued/.test(c.title)));
    assert.ok(!checks.find(c => /Saved the tokens/.test(c.title)));
  } finally { await f.close(); }
});

test('login: refuses when the authorization server lacks PKCE S256', async () => {
  const f = await startFake({ pkce: null });
  try {
    const { steps } = await runLogin(f.mcpUrl, base, { onAuthorizeUrl: browser });
    assert.ok(all(steps).find(c => c.status === 'FAIL' && /PKCE S256/.test(c.title)));
    assert.equal(f.state.registered, 0);
  } finally { await f.close(); }
});

test('login: no registration endpoint and no --client-id fails with a fix', async () => {
  const f = await startFake({ registration: 'none' });
  try {
    const { steps } = await runLogin(f.mcpUrl, base, { onAuthorizeUrl: browser });
    const c = all(steps).find(x => x.status === 'FAIL' && /No way to get a client ID/.test(x.title));
    assert.ok(c);
    assert.match(c.fix, /--client-id/);
  } finally { await f.close(); }
});

test('login: times out when the browser never comes back', async () => {
  const f = await startFake({});
  try {
    const { steps } = await runLogin(f.mcpUrl, { ...base, loginTimeoutMs: 300 }, {});
    assert.ok(all(steps).find(c => c.status === 'FAIL' && /No callback within/.test(c.title)));
  } finally { await f.close(); }
});
