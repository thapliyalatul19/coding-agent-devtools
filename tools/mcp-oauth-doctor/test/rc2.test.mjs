import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { run } from './helpers.mjs';
import { startFake } from '../scripts/fake-servers.mjs';

test('RC2 copyable report names mismatch step and differing paths without query values', async () => {
  const f = await startFake({ prmResource: 'https://public.example/wrong-path?tenant=invented-private-value#private-fragment' });
  try {
    assert.equal((await run(['check', f.mcpUrl, '--share', '--json'])).code, 3);
    const r = await run(['check', f.mcpUrl, '--share']);
    assert.equal(r.code, 1);
    assert.match(r.stdout, /Step 2:/);
    assert.match(r.stdout, /\/wrong-path/);
    assert.match(r.stdout, /\/mcp/);
    assert.ok(!r.stdout.includes('invented-private-value'));
    assert.ok(!r.stdout.includes('private-fragment'));
    assert.match(r.stdout, /Clean example:/);
    assert.match(r.stdout, /connection documentation/);
    console.log('RC2 share report PASS: failed step 2 and /wrong-path versus /mcp shown; query/fragment omitted; clean example and address source included.');
  } finally { await f.close(); }
});

test('RC2 credential query and malformed URL: no request, no value in output; clean discovery still works', async () => {
  let requests = 0;
  const server = createServer((_req, res) => { requests++; res.end('{}'); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const base = `http://127.0.0.1:${server.address().port}/mcp`;
    for (const query of ['?api_key=invented-private-value', '?access_token=invented-private-value', '?%61uth=invented-private-value', '?x=Bearer%20invented-private-value']) {
      const r = await run(['check', base + query]);
      assert.equal(r.code, 3);
      assert.ok(!(r.stdout + r.stderr).includes('invented-private-value'));
      assert.match(r.stdout + r.stderr, /no request sent/);
    }
    const bad = await run(['check', 'malformed-invented-private-value']);
    assert.equal(bad.code, 3);
    assert.ok(!(bad.stdout + bad.stderr).includes('invented-private-value'));
    assert.equal(requests, 0);
  } finally { await new Promise(r => server.close(r)); }
  const clean = await startFake({});
  try { const r = await run(['check', clean.mcpUrl, '--json']); assert.equal(r.code, 0); }
  finally { await clean.close(); }
  console.log('RC2 URL PASS: 4 credential-like queries rejected, 0 requests, no supplied value echoed; clean local discovery exit 0.');
});


test('D7/D8 decoded whole credential names and value forms refuse before requests; ordinary names reach server', async () => {
  let requests = 0;
  const userAgents = new Set();
  const server = createServer((_req, res) => { requests++; userAgents.add(_req.headers['user-agent']); res.writeHead(404); res.end('{}'); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/mcp`;
  const names = ['access_token', 'access token', 'token', 'id_token', 'refresh_token', 'api_key', 'apikey', 'key', 'client_secret', 'secret', 'password', 'passwd', 'pass', 'pwd', 'code', 'sig', 'signature', 'auth', 'authorization', 'x-api-key', 'credential'];
  try {
    for (const name of names) {
      const mixed = [...name].map((c, i) => i % 2 ? c : c.toUpperCase()).join('');
      const encoded = [...mixed].map(c => '%' + c.charCodeAt(0).toString(16)).join('');
      for (const key of [mixed.replaceAll(' ', '+'), encoded]) {
        for (const prefix of ['?a=1&', '#']) {
          const r = await run(['check', `${base}${prefix}${key}=INVENTEDSECRET123`]);
          assert.equal(r.code, 3, key);
          assert.match(r.stderr, /no request sent/);
          assert.ok(!(r.stdout + r.stderr).includes('INVENTEDSECRET123'));
          assert.equal(requests, 0);
        }
      }
    }
    for (const suffix of ['?x=Bearer%20INVENTEDSECRET123', '?x=sk-INVENTEDSECRET123', '?acc%65ss%5Ftoken=INVENTEDSECRET123', '?access+token=INVENTEDSECRET123', '#x=Bearer%20INVENTEDSECRET123']) {
      const r = await run([base + suffix]);
      assert.equal(r.code, 3);
      assert.ok(!(r.stdout + r.stderr).includes('INVENTEDSECRET123'));
    }
    assert.equal(requests, 0);
    for (const suffix of ['?design=1', '?assignment=2', '?tokens_page=1', '?ok=1&page=2']) {
      const before = requests;
      const r = await run([base + suffix]);
      assert.notEqual(r.code, 3, r.stderr);
      assert.ok(requests > before);
    }
    for (const mode of [[], ['--json'], ['--share']]) {
      const r = await run([base + '?design=INVENTEDQUERY123#INVENTEDFRAGMENT123', ...mode]);
      assert.notEqual(r.code, 3);
      assert.ok(!(r.stdout + r.stderr).includes('INVENTEDQUERY123'));
      assert.ok(!(r.stdout + r.stderr).includes('INVENTEDFRAGMENT123'));
      if (!mode.length) assert.ok(r.stdout.split('\n')[0].includes(base + '?…#…'));
      if (mode[0] === '--json') assert.equal(JSON.parse(r.stdout).target, base + '?…#…');
    }
    assert.deepEqual([...userAgents], ['mcp-oauth-doctor (+https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/mcp-oauth-doctor)']);
    console.log(`D7/D8 PASS: ${names.length * 4 + 5} credential cases refused with zero requests; benign names reach server; human/JSON/share omit query and fragment.`);
  } finally { await new Promise(r => server.close(r)); }
});

test('D7 metadata URLs omit query and fragment from human, JSON and share output', async () => {
  const f = await startFake({prmResource: 'https://public.example/wrong?tenant=INVENTEDQUERY123#INVENTEDFRAGMENT123'});
  try {
    for (const mode of [[], ['--json'], ['--share']]) {
      const r = await run([f.mcpUrl, ...mode]);
      assert.equal(r.code, 1);
      assert.ok(!(r.stdout + r.stderr).includes('INVENTEDQUERY123'));
      assert.ok(!(r.stdout + r.stderr).includes('INVENTEDFRAGMENT123'));
    }
  } finally { await f.close(); }
});
