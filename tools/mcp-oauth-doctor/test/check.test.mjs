import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { startFake } from '../scripts/fake-servers.mjs';
import { run, checks, find } from './helpers.mjs';
import { runCheck } from '../dist/doctor.js';
import { finish } from '../dist/report.js';

async function check(fakeOptions, ...args) {
  const f = await startFake(fakeOptions);
  try {
    if(args.includes('--register')) {
      // Deferred registration keeps internal fixture coverage; the public CLI is
      // separately required to refuse this flag without contacting the server.
      const r=await runCheck(f.mcpUrl,{timeoutMs:5000,protocol:'2025-11-25',register:true,browserClient:false,origin:'https://client.example'});
      const json=finish('internal-registration-fixture',f.mcpUrl,'0.1.0',r.steps,false,{discovered:{requestedScopes:r.discovery.requestedScopes}});
      return {code:json.exitCode,json,f};
    }
    const r = await run(['check', f.mcpUrl, '--json', '--timeout', '5', ...args]);
    return { ...r, f };
  } finally {
    await f.close();
  }
}

test('internal registration fixture passes every step and exits 0', async () => {
  const { code, json } = await check({}, '--register');
  assert.equal(code, 0);
  assert.equal(json.summary.FAIL, 0);
  assert.equal(json.summary.WARN, 0);
  assert.ok(find(json, 1, 'PASS', /401 with WWW-Authenticate: Bearer resource_metadata/));
  assert.ok(find(json, 2, 'PASS', /resource matches/));
  assert.ok(find(json, 3, 'PASS', /issuer matches exactly/));
  assert.ok(find(json, 3, 'PASS', /PKCE S256/));
  assert.ok(find(json, 4, 'PASS', /Registered a public client/));
  assert.ok(find(json, 5, 'INFO', /Clients will request: mcp:read/));
  assert.equal(json.extra.discovered.requestedScopes[0], 'mcp:read');
  assert.ok(checks(json).every(c => !c.spec || typeof c.spec === 'string'));
});

test('human output is plain with --no-color and names spec revisions', async () => {
  const f = await startFake({});
  try {
    const r = await run(['check', f.mcpUrl, '--no-color']);
    assert.equal(r.code, 0);
    assert.ok(!r.stdout.includes('\x1b['));
    assert.match(r.stdout, /MCP 2025-06-18\+/);
    assert.match(r.stdout, /Result: \d+ pass, 0 warn, 0 fail/);
  } finally { await f.close(); }
});

test('no WWW-Authenticate header: warns, then finds metadata by well-known fallback', async () => {
  const { code, json } = await check({ wwwAuth: 'none' });
  assert.equal(code, 0);
  assert.ok(find(json, 1, 'WARN', /401 without a WWW-Authenticate header/));
  assert.ok(find(json, 2, 'PASS', /Found by well-known fallback/));
});

test('--strict turns warnings into exit code 2', async () => {
  const { code } = await check({ wwwAuth: 'no-metadata' }, '--strict');
  assert.equal(code, 2);
});

test('a non-Bearer challenge fails', async () => {
  const { code, json } = await check({ wwwAuth: 'basic' });
  assert.equal(code, 1);
  assert.ok(find(json, 1, 'FAIL', /uses Basic, not Bearer/));
});

test('wrong issuer in authorization server metadata fails with mix-up explanation', async () => {
  const { json } = await check({ issuerOverride: 'https://login.example.com/' });
  const c = find(json, 3, 'FAIL', /issuer mismatch/);
  assert.ok(c);
  assert.match(c.spec, /RFC 8414/);
});

test('issuer with a path: metadata found by RFC 8414 path insertion', async () => {
  const { code, json } = await check({ issuerPath: '/tenant1' });
  assert.equal(code, 0);
  assert.ok(find(json, 3, 'PASS', /oauth-authorization-server\/tenant1/));
});

test('issuer with a path: metadata appended instead of inserted fails with the right URL', async () => {
  const { json } = await check({ issuerPath: '/tenant1', asMetaAt: 'appended' });
  const c = find(json, 3, 'FAIL', /where clients do not look/);
  assert.ok(c);
  assert.match(c.fix, /\.well-known\/oauth-authorization-server\/tenant1/);
});

test('OpenID discovery only: passes for 2025-11-25 clients, warns for 2025-06-18 clients', async () => {
  const { json } = await check({ issuerPath: '/t', asMetaAt: 'oidc-only' });
  assert.ok(find(json, 3, 'PASS', /OpenID configuration/));
  assert.ok(find(json, 3, 'WARN', /Only OpenID discovery/));
});

test('missing code_challenge_methods_supported fails (clients must refuse)', async () => {
  const { json } = await check({ pkce: null });
  assert.ok(find(json, 3, 'FAIL', /code_challenge_methods_supported is missing/));
});

test('PKCE plain only fails', async () => {
  const { json } = await check({ pkce: ['plain'] });
  assert.ok(find(json, 3, 'FAIL', /without S256/));
});

test('no refresh_token grant warns; no registration and no CIMD warns about pre-registration', async () => {
  const { json } = await check({ grantTypes: ['authorization_code'], registration: 'none' });
  assert.ok(find(json, 3, 'WARN', /refresh_token grant not advertised/));
  assert.ok(find(json, 3, 'WARN', /No dynamic registration and no Client ID Metadata/));
  assert.ok(find(json, 4, 'SKIP', /No registration endpoint/));
});

test('Client ID Metadata Document support is recognised', async () => {
  const { json } = await check({ cimd: true });
  assert.ok(find(json, 3, 'PASS', /Client ID Metadata Documents supported/));
});

test('an HTML login page behind a redirect fails at step 1', async () => {
  const { code, json } = await check({ htmlLogin: true });
  assert.equal(code, 1);
  assert.ok(find(json, 1, 'WARN', /redirected/));
  assert.ok(find(json, 1, 'FAIL', /HTML page/));
  assert.ok(find(json, 2, 'SKIP', /step 1 failed/));
});

test('resource with a trailing slash warns; a different resource fails', async () => {
  const w = await check({ prmResourceSuffix: '/' });
  assert.ok(find(w.json, 2, 'WARN', /differs only by a trailing slash/));
  const f = await check({ prmResource: 'http://127.0.0.1:1/elsewhere' });
  assert.ok(find(f.json, 2, 'FAIL', /is not this server/));
});

test('registration failure is explained', async () => {
  const { json } = await check({ registration: 'fail' }, '--register');
  const c = find(json, 4, 'FAIL', /invalid_redirect_uri/);
  assert.ok(c);
  assert.match(c.fix, /loopback/);
});

test('registration is not attempted without --register', async () => {
  const { json, f } = await check({});
  assert.equal(f.state.registered, 0);
  assert.ok(find(json, 4, 'SKIP', /not tested/));
});

test('requested scope missing from the authorization server warns (scope mismatch)', async () => {
  const { json } = await check({ challengeScope: 'jira:read', asScopes: ['read:jira-work', 'offline_access'] });
  assert.ok(find(json, 5, 'WARN', /not in the authorization server's scopes_supported: jira:read/));
});

test('without a challenge scope, clients use resource scopes_supported', async () => {
  const { json } = await check({ challengeScope: undefined, prmScopes: ['files:read'], asScopes: ['files:read'] });
  assert.ok(find(json, 5, 'INFO', /Clients will request: files:read/));
});

test('offline_access in resource metadata scopes_supported warns (2026-07-28)', async () => {
  const { json } = await check({ challengeScope: undefined, prmScopes: ['mcp:read', 'offline_access'] });
  const c = find(json, 2, 'WARN', /offline_access/);
  assert.ok(c);
  assert.match(c.spec, /2026-07-28/);
});

test('wrong content type on resource metadata warns', async () => {
  const { json } = await check({ prmContentType: 'text/plain' });
  assert.ok(find(json, 2, 'WARN', /instead of application\/json/));
});

test('CORS: --browser-client passes with CORS headers and fails without', async () => {
  const good = await check({ cors: true }, '--browser-client');
  assert.equal(checks(good.json, 6).filter(c => c.status === 'FAIL').length, 0);
  assert.ok(find(good.json, 6, 'PASS', /exposes WWW-Authenticate/));
  const bad = await check({}, '--browser-client');
  assert.ok(find(bad.json, 6, 'FAIL', /Preflight to the MCP endpoint/));
});

test('a server that answers without a token is reported as not using OAuth', async () => {
  const srv = createServer((req, res) => {
    if (req.method !== 'POST') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { protocolVersion: '2025-11-25', serverInfo: { name: 'open', version: '1' }, capabilities: {} } }));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    const { code, json } = await run(['check', `http://127.0.0.1:${srv.address().port}/mcp`, '--json']);
    assert.equal(code, 0);
    assert.ok(find(json, 1, 'INFO', /does not require OAuth/));
    assert.equal(json.extra.discovered.requiresAuth, false);
  } finally { srv.close(); }
});

test('404 on the MCP path and refused connections fail at step 1 with a fix', async () => {
  const f = await startFake({});
  const port = new URL(f.origin).port;
  try {
    const r = await run(['check', `${f.origin}/wrong`, '--json']);
    assert.ok(find(r.json, 1, 'FAIL', /HTTP 404/));
  } finally { await f.close(); }
  const r2 = await run(['check', `http://127.0.0.1:${port}/mcp`, '--json', '--timeout', '3']);
  const c = find(r2.json, 1, 'FAIL', /Could not reach/);
  assert.ok(c);
  assert.ok(c.fix);
});

test('a server that never answers times out with a clear message', async () => {
  const srv = createServer(() => { /* never respond */ });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    const { json } = await run(['check', `http://127.0.0.1:${srv.address().port}/mcp`, '--json', '--timeout', '1']);
    const c = find(json, 1, 'FAIL', /TIMEOUT/);
    assert.ok(c);
    assert.match(c.fix, /--timeout/);
  } finally { srv.closeAllConnections?.(); srv.close(); }
});

test('--protocol 2026-07-28 sends a per-request tools/list with Mcp-Method', async () => {
  const seen = [];
  const srv = createServer((req, res) => {
    let b = '';
    req.on('data', d => (b += d));
    req.on('end', () => {
      seen.push({ method: req.headers['mcp-method'], version: req.headers['mcp-protocol-version'], body: b ? JSON.parse(b) : undefined });
      res.writeHead(401, { 'www-authenticate': 'Bearer' });
      res.end();
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try {
    await run(['check', `http://127.0.0.1:${srv.address().port}/mcp`, '--json', '--protocol', '2026-07-28']);
    const first = seen.find(s => s.body);
    assert.equal(first.method, 'tools/list');
    assert.equal(first.version, '2026-07-28');
    assert.equal(first.body.params._meta['io.modelcontextprotocol/protocolVersion'], '2026-07-28');
  } finally { srv.close(); }
});
