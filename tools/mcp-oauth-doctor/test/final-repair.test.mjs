import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { find, run } from './helpers.mjs';

const initialize = (overrides = {}) => ({
  jsonrpc: '2.0', id: 1,
  result: { protocolVersion: '2025-11-25', capabilities: {}, serverInfo: { name: 'synthetic', version: '1' }, ...overrides },
});

async function probe(response, protocol = '2025-11-25') {
  const server = createServer((req, res) => {
    if (req.url?.startsWith('/.well-known/')) { res.writeHead(404); res.end(); return; }
    if (req.method === 'POST') { response(req, res); return; }
    res.writeHead(404); res.end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/mcp`;
  try {
    return await run(['check', url, '--json', '--timeout', '2', ...(protocol === '2025-11-25' ? [] : ['--protocol', protocol])]);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

function noUnobservedAuthPrescription(report) {
  const text = JSON.stringify(report.steps);
  assert.doesNotMatch(text, /No protected resource metadata found/);
  assert.doesNotMatch(text, /\bMUST\b/);
  assert.doesNotMatch(text, /return 401|Bearer challenge/i);
}

test('arbitrary JSON keeps authentication unknown and avoids OAuth prescriptions', async () => {
  const r = await probe((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"healthy":true}'); });
  assert.equal(r.code, 1);
  assert.equal(r.json.extra.discovered.requiresAuth, null);
  assert.ok(find(r.json, 1, 'FAIL', /valid MCP initialize response/));
  noUnobservedAuthPrescription(r.json);
});

test('matching JSON-RPC errors retain their code and keep authentication unknown', async () => {
  const r = await probe((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32601, message: 'Method not found' } }));
  });
  assert.equal(r.code, 1);
  assert.equal(r.json.extra.discovered.requiresAuth, null);
  const failure = find(r.json, 1, 'FAIL', /valid MCP initialize response/);
  assert.ok(failure);
  assert.match(failure.detail.join(' '), /JSON-RPC error -32601: Method not found/);
  noUnobservedAuthPrescription(r.json);
});

test('supported legacy negotiation succeeds and unsupported versions fail structurally', async () => {
  const negotiated = await probe((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(initialize({ protocolVersion: '2025-06-18' })));
  });
  assert.equal(negotiated.code, 0);
  assert.equal(negotiated.json.extra.discovered.requiresAuth, false);
  assert.ok(find(negotiated.json, 1, 'INFO', /does not require OAuth/));

  const unsupported = await probe((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(initialize({ protocolVersion: '2099-01-01' })));
  });
  assert.equal(unsupported.code, 1);
  assert.equal(unsupported.json.extra.discovered.requiresAuth, null);
  const failure = find(unsupported.json, 1, 'FAIL', /valid MCP initialize response/);
  assert.ok(failure);
  assert.match(failure.detail.join(' '), /supported MCP protocol version/i);
  noUnobservedAuthPrescription(unsupported.json);
});

test('modern tools/list accepts empty and well-formed tools but rejects null entries', async () => {
  for (const tools of [[], [{ name: 'echo', description: 'synthetic', inputSchema: { type: 'object', properties: {} } }]]) {
    const valid = await probe((req, res) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { tools } }));
    }, '2026-07-28');
    assert.equal(valid.code, 0);
    assert.equal(valid.json.extra.discovered.requiresAuth, false);
  }

  const invalid = await probe((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { tools: [null] } }));
  }, '2026-07-28');
  assert.equal(invalid.code, 1);
  assert.equal(invalid.json.extra.discovered.requiresAuth, null);
  const failure = find(invalid.json, 1, 'FAIL', /valid MCP tools\/list response/);
  assert.ok(failure);
  assert.match(failure.detail.join(' '), /tool definition/i);
  noUnobservedAuthPrescription(invalid.json);
});

test('a real 401 Bearer challenge is positive authentication evidence', async () => {
  const r = await probe((req, res) => {
    const resource = `http://${req.headers.host}/.well-known/oauth-protected-resource`;
    res.writeHead(401, { 'www-authenticate': `Bearer resource_metadata="${resource}"` });
    res.end();
  });
  assert.equal(r.code, 1);
  assert.equal(r.json.extra.discovered.requiresAuth, true);
  assert.ok(find(r.json, 1, 'PASS', /401 with WWW-Authenticate: Bearer/));
});
