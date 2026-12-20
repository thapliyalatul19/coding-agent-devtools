import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { parseWwwAuthenticate, bearerChallenge } from '../dist/wwwauth.js';
import { prmCandidates, asMetadataCandidates, compareResource, canonicalResource, redactUrl, appendedOauthMetadataUrl } from '../dist/urls.js';
import { decodeJwt, audiences, tokenScopes, fingerprint } from '../dist/jwt.js';
import { readToken, parseArgs } from '../dist/main.js';
import { mcpRemoteHash, normalizeUrl } from '../dist/clients.js';
import { summarize, exitCodeFor } from '../dist/report.js';
import { sseJson } from '../dist/http.js';
import { pkcePair } from '../dist/login.js';

const jwtOf = claims => [{ alg: 'none' }, claims].map(x => Buffer.from(JSON.stringify(x)).toString('base64url')).join('.') + '.sig';

test('parses a Bearer challenge with quoted params, commas and other schemes', () => {
  const c = parseWwwAuthenticate('Basic realm="x", Bearer resource_metadata="https://a.example/.well-known/oauth-protected-resource", scope="files:read files:write", error="insufficient_scope"');
  assert.equal(c.length, 2);
  const b = bearerChallenge(c);
  assert.equal(b.params.resource_metadata, 'https://a.example/.well-known/oauth-protected-resource');
  assert.equal(b.params.scope, 'files:read files:write');
  assert.equal(b.params.error, 'insufficient_scope');
});

test('parses unquoted params, escaped quotes and case-insensitive scheme', () => {
  const b = bearerChallenge(parseWwwAuthenticate('bearer realm=mcp, error_description="say \\"hi\\""'));
  assert.equal(b.params.realm, 'mcp');
  assert.equal(b.params.error_description, 'say "hi"');
  assert.deepEqual(parseWwwAuthenticate(''), []);
  assert.equal(bearerChallenge(parseWwwAuthenticate('Negotiate abc123==')), undefined);
});

test('protected resource metadata URLs: path insertion first, then root', () => {
  assert.deepEqual(prmCandidates('https://example.com/public/mcp'), [
    'https://example.com/.well-known/oauth-protected-resource/public/mcp',
    'https://example.com/.well-known/oauth-protected-resource',
  ]);
  assert.deepEqual(prmCandidates('https://example.com/'), ['https://example.com/.well-known/oauth-protected-resource']);
});

test('authorization server metadata URLs follow the MCP 2025-11-25 priority order', () => {
  assert.deepEqual(asMetadataCandidates('https://auth.example.com/tenant1').map(c => c.url), [
    'https://auth.example.com/.well-known/oauth-authorization-server/tenant1',
    'https://auth.example.com/.well-known/openid-configuration/tenant1',
    'https://auth.example.com/tenant1/.well-known/openid-configuration',
  ]);
  assert.deepEqual(asMetadataCandidates('https://auth.example.com').map(c => c.url), [
    'https://auth.example.com/.well-known/oauth-authorization-server',
    'https://auth.example.com/.well-known/openid-configuration',
  ]);
  assert.equal(appendedOauthMetadataUrl('https://auth.example.com/tenant1'), 'https://auth.example.com/tenant1/.well-known/oauth-authorization-server');
  assert.equal(appendedOauthMetadataUrl('https://auth.example.com'), undefined);
});

test('compares the metadata resource with the server URL', () => {
  assert.equal(compareResource('https://mcp.example.com/mcp', 'https://mcp.example.com/mcp'), 'identical');
  assert.equal(compareResource('https://mcp.example.com/mcp/', 'https://mcp.example.com/mcp'), 'trailing-slash');
  assert.equal(compareResource('https://MCP.example.com/mcp', 'https://mcp.example.com/mcp'), 'case');
  assert.equal(compareResource('https://mcp.example.com', 'https://mcp.example.com/mcp'), 'parent-path');
  assert.equal(compareResource('https://other.example.com/mcp', 'https://mcp.example.com/mcp'), 'different');
  assert.equal(compareResource('https://mcp.example.com/mc', 'https://mcp.example.com/mcp'), 'different');
  assert.equal(canonicalResource('HTTPS://MCP.Example.com/mcp/#frag'), 'https://mcp.example.com/mcp');
});

test('redacts secrets in URLs and keeps other URLs unchanged', () => {
  assert.equal(redactUrl('https://a.example/mcp?api_key=abc&x=1'), 'https://a.example/mcp?…');
  assert.equal(redactUrl('https://a.example'), 'https://a.example');
});

test('decodes JWT claims without verifying, and fingerprints never contain the token', () => {
  const t = jwtOf({ aud: ['https://a.example/mcp', 'x'], scope: 'a b', exp: 1 });
  const d = decodeJwt(t);
  assert.deepEqual(audiences(d.claims), ['https://a.example/mcp', 'x']);
  assert.deepEqual(tokenScopes(d.claims), ['a', 'b']);
  assert.deepEqual(tokenScopes({ scp: ['c'] }), ['c']);
  assert.equal(decodeJwt('opaque-token-value'), undefined);
  assert.ok(!fingerprint(t).includes(t.slice(0, 10)));
});

test('--token reads env vars, plain files and JSON token files, and refuses raw tokens', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mod-tok-'));
  try {
    const value = jwtOf({ a: 1 });
    assert.equal(readToken('MY_TOKEN', { MY_TOKEN: value }, dir).value, value);
    writeFileSync(join(dir, 'tok.txt'), `Bearer ${value}\n`);
    assert.equal(readToken('tok.txt', {}, dir).value, value);
    writeFileSync(join(dir, 'tok.json'), JSON.stringify({ access_token: value }));
    assert.equal(readToken('tok.json', {}, dir).value, value);
    assert.throws(() => readToken(value, {}, dir), /not the token itself/);
    assert.throws(() => readToken('MISSING_VAR', {}, dir), /not set/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('argument parsing: default command, protocol, refusing secrets on the command line', () => {
  const o = parseArgs(['https://mcp.example.com/mcp', '--json', '--timeout', '5', '--protocol', '2026-07-28'], {});
  assert.equal(o.cmd, 'check');
  assert.equal(o.timeoutMs, 5000);
  assert.equal(o.protocol, '2026-07-28');
  assert.throws(() => parseArgs(['login', 'https://a.example', '--client-secret', 'x'], {}), /Secrets are not taken/);
  assert.throws(() => parseArgs(['check'], {}), /needs a server URL/);
  assert.throws(() => parseArgs(['check', 'ftp://x'], {}), /Not an http/);
  assert.throws(()=>parseArgs(['clients'],{}),/deferred/);
});

test('mcp-remote cache key matches md5 of the server URL (plus resource and headers)', () => {
  assert.equal(mcpRemoteHash('https://a.example/mcp'), createHash('md5').update('https://a.example/mcp').digest('hex'));
  assert.notEqual(mcpRemoteHash('https://a.example/mcp', 'https://r'), mcpRemoteHash('https://a.example/mcp'));
  assert.equal(mcpRemoteHash('u', undefined, { b: '2', a: '1' }), createHash('md5').update('u|{"a":"1","b":"2"}').digest('hex'));
  assert.equal(normalizeUrl('HTTPS://A.example/mcp/'), 'https://a.example/mcp');
});

test('exit codes: 1 on any FAIL, 2 on warnings only with --strict, else 0', () => {
  const steps = [{ n: 1, name: 'x', checks: [{ status: 'PASS', title: '' }, { status: 'WARN', title: '' }] }];
  const s = summarize(steps);
  assert.equal(exitCodeFor(s, false), 0);
  assert.equal(exitCodeFor(s, true), 2);
  assert.equal(exitCodeFor(summarize([{ n: 1, name: 'x', checks: [{ status: 'FAIL', title: '' }] }]), true), 1);
});

test('reads JSON-RPC from an SSE body and builds a valid S256 PKCE pair', () => {
  assert.deepEqual(sseJson('event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{}}\n\n'), { jsonrpc: '2.0', id: 1, result: {} });
  const { verifier, challenge } = pkcePair();
  assert.ok(verifier.length >= 43 && verifier.length <= 128);
  assert.equal(challenge, createHash('sha256').update(verifier).digest('base64url'));
});
