// npm run demo: runs mcp-oauth-doctor against fake servers on 127.0.0.1 (no real network)
// and a generated home folder. Ports are shown as 8787 so the docs stay stable.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startFake } from './fake-servers.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const cli = join(here, '..', 'dist', 'cli.js');
const color = process.argv.includes('--no-color') ? ['--no-color'] : ['--color'];
const short = process.argv.includes('--short');

function run(args, show, expectedExit) {
  return new Promise((resolve, reject) => {
    process.stdout.write(`$ npx mcp-oauth-doctor ${show}\n`);
    const p = spawn(process.execPath, [cli, ...args, ...color], { env: process.env });
    let out = '';
    p.stdout.on('data', d => (out += d));
    p.stderr.on('data', d => (out += d));
    p.on('error',reject);
    p.on('close', code => { process.stdout.write(out.replace(/127\.0\.0\.1:\d+/g, '127.0.0.1:8787') + '\n'); code === expectedExit ? resolve() : reject(new Error(`Demo expected exit ${expectedExit}, got ${code}`)); });
  });
}

// A server with three common mistakes: an issuer with a path (/tenant1) that differs from
// the metadata issuer by a trailing slash (a real failure; a root-only slash is accepted),
// no refresh tokens, and a challenge scope the authorization server does not know.
const broken = await startFake({ issuerPath: '/tenant1', issuerSuffixInMetadata: '/', grantTypes: ['authorization_code'], challengeScope: 'tickets:read', asScopes: ['read:tickets', 'offline_access'] });
const good = await startFake({});
try {
  if (short) {
    await run(['check', broken.mcpUrl], 'check http://127.0.0.1:8787/mcp', 1);
  } else {
    await run(['check', broken.mcpUrl], 'check http://127.0.0.1:8787/mcp', 1);
    await run(['check', good.mcpUrl], 'check http://127.0.0.1:8787/mcp', 0);
  }
} finally {
  await broken.close();
  await good.close();
}
