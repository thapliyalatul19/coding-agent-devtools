import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startFake } from '../scripts/fake-servers.mjs';
import { run, find } from './helpers.mjs';
import { runCheck } from '../dist/doctor.js';
import { finish } from '../dist/report.js';
import { readToken } from '../dist/main.js';

async function internalTokenCheck(url,token) {
  const r=await runCheck(url,{timeoutMs:5000,protocol:'2025-11-25',register:false,browserClient:false,origin:'https://client.example',token});
  const json=finish('internal-token-fixture',url,'0.1.0',r.steps,false);
  return {code:json.exitCode,json,stdout:JSON.stringify(json)};
}

async function withToken(fakeOptions, claims, extraArgs = []) {
  const f = await startFake(fakeOptions);
  try {
    const token = typeof claims === 'string' ? claims : f.makeToken(claims);
    const r = await internalTokenCheck(f.mcpUrl,{value:token,source:'synthetic fixture'});
    return { ...r, token };
  } finally {
    await f.close();
  }
}

test('a valid token: claims pass and the server accepts it; the token is never printed', async () => {
  const { code, json, stdout, token } = await withToken({}, {});
  assert.equal(code, 0);
  assert.ok(find(json, 8, 'PASS', /Valid for another/));
  assert.ok(find(json, 8, 'PASS', /Audience is this server/));
  assert.ok(find(json, 8, 'PASS', /The server accepted the token.*fake-mcp/));
  assert.ok(!stdout.includes(token));
  assert.ok(!stdout.includes(token.split('.')[2]));
});

test('an expired JWT fails locally and at the server', async () => {
  const now = Math.floor(Date.now() / 1000);
  const { code, json } = await withToken({}, { iat: now - 7200, exp: now - 3600 });
  assert.equal(code, 1);
  assert.ok(find(json, 8, 'FAIL', /Expired 60 min ago/));
  assert.ok(find(json, 8, 'FAIL', /rejected the token: 401 invalid_token: token expired/));
});

test('a token for another audience fails with an RFC 8707 explanation', async () => {
  const { json } = await withToken({}, { aud: 'https://api.other.example' });
  const c = find(json, 8, 'FAIL', /Audience https:\/\/api.other.example is not this server/);
  assert.ok(c);
  assert.match(c.detail.join(' '), /resource=/);
});

test('a token from another issuer fails', async () => {
  const { json } = await withToken({}, { iss: 'https://evil.example' });
  assert.ok(find(json, 8, 'FAIL', /Issued by https:\/\/evil.example/));
});

test('insufficient_scope: reports the scope the server wants and the step-up fix', async () => {
  const { json } = await withToken({ requiredScope: 'mcp:write' }, { scope: 'mcp:read' });
  const c = find(json, 8, 'FAIL', /insufficient_scope: the server wants scope "mcp:write"/);
  assert.ok(c);
  assert.match(c.fix, /step-up/);
  assert.match(c.spec, /2025-11-25/);
});

test('an opaque token is tested at the server only', async () => {
  const { json } = await withToken({}, 'opaque-' + 'x'.repeat(30));
  assert.ok(find(json, 8, 'INFO', /Opaque/));
  assert.ok(find(json, 8, 'FAIL', /rejected the token/));
});

test('internal token reader retains file support; public token flag is deferred', async () => {
  const f = await startFake({});
  const dir = mkdtempSync(join(tmpdir(), 'mod-tokfile-'));
  try {
    const file = join(dir, 'token.json');
    writeFileSync(file, JSON.stringify({ access_token: f.makeToken({}) }));
    const r = await internalTokenCheck(f.mcpUrl,readToken(file,{},dir));
    assert.equal(r.code, 0);
    assert.ok(find(r.json, 8, 'INFO', /Token read from file/));
    const bad = await run(['check', f.mcpUrl, '--token', f.makeToken({})]);
    assert.equal(bad.code, 3);
    assert.match(bad.stderr, /deferred/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    await f.close();
  }
});
