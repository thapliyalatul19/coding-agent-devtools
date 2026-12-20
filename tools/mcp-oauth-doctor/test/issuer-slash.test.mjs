import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startFake } from '../scripts/fake-servers.mjs';
import { run, find } from './helpers.mjs';
import { issuersDifferOnlyByRootSlash } from '../dist/urls.js';

async function check(fakeOptions) {
  const f = await startFake(fakeOptions);
  try { return await run(['check', f.mcpUrl, '--json', '--timeout', '5']); } finally { await f.close(); }
}

test('root slash: metadata issuer with a trailing "/" passes (empty path equals "/", RFC 3986 6.2.3)', async () => {
  const { code, json } = await check({ issuerSuffixInMetadata: '/' });
  assert.equal(code, 0);
  assert.equal(json.summary.FAIL, 0);
  const c = find(json, 3, 'PASS', /issuer/);
  assert.ok(c);
  assert.match((c.detail || []).join(' '), /root slash/);
  assert.match((c.detail || []).join(' '), /RFC 3986/);
  assert.ok(!find(json, 3, 'FAIL', /issuer mismatch/));
});

test('root slash: resource metadata issuer with a trailing "/" passes (other direction)', async () => {
  const { code, json } = await check({ prmIssuerSuffix: '/' });
  assert.equal(code, 0);
  assert.equal(json.summary.FAIL, 0);
  assert.ok(find(json, 3, 'PASS', /issuer/));
  assert.ok(!find(json, 3, 'FAIL', /issuer mismatch/));
});

test('issuer comparison: only the root slash is forgiven', () => {
  const same = issuersDifferOnlyByRootSlash;
  assert.equal(same('https://accounts.google.com', 'https://accounts.google.com/'), true);
  assert.equal(same('https://accounts.google.com/', 'https://accounts.google.com'), true);
  assert.equal(same('https://x.com/t', 'https://x.com/t/'), false);
  assert.equal(same('https://x.com/t/', 'https://x.com/t'), false);
  assert.equal(same('https://x.com', 'https://y.com/'), false);
  assert.equal(same('http://x.com', 'https://x.com/'), false);
  assert.equal(same('https://x.com:8443', 'https://x.com/'), false);
  assert.equal(same('https://x.com/T', 'https://x.com/t/'), false);
  assert.equal(same('https://x.com', 'https://x.com'), false);
  assert.equal(same('https://x.com?a=1', 'https://x.com?a=1/'), false);
});

test('non-root trailing slash still fails: issuer with a path', async () => {
  const { code, json } = await check({ issuerPath: '/t', issuerSuffixInMetadata: '/' });
  assert.equal(code, 1);
  assert.ok(find(json, 3, 'FAIL', /issuer mismatch/));
});

test('different host still fails', async () => {
  const { code, json } = await check({ issuerOverride: 'https://login.example.com' });
  assert.equal(code, 1);
  assert.ok(find(json, 3, 'FAIL', /issuer mismatch/));
});

test('a stdio/local server command is not an http(s) URL: exit 3', async () => {
  const r = await run(['check', 'npx some-local-mcp-server']);
  assert.equal(r.code, 3);
  assert.match(r.stderr + r.stdout, /Not an http\(s\) URL/);
});
