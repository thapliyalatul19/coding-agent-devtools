// Builds a throwaway home folder and project with MCP client configs and cached sign-ins,
// for the `clients` tests and the demo. All token values are random and generated here.
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const SERVER = 'https://mcp.example.com/mcp';
export const OTHER = 'https://tickets.example.org/mcp';

const fake = label => `fake-${label}-${randomBytes(12).toString('hex')}`;

export function buildFixture(root = mkdtempSync(join(tmpdir(), 'mcp-oauth-doctor-'))) {
  const home = join(root, 'home');
  const cwd = join(home, 'code', 'shop-api');
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(home, '.cursor'), { recursive: true });
  mkdirSync(join(cwd, '.vscode'), { recursive: true });
  mkdirSync(join(home, '.mcp-auth', 'mcp-remote-v1'), { recursive: true });
  const secrets = { header: fake('header'), cc: fake('cc-access'), mr: fake('mr-access'), mrRefresh: fake('mr-refresh') };

  writeFileSync(join(home, '.claude.json'), JSON.stringify({
    mcpServers: {
      shop: { type: 'http', url: SERVER, oauth: { scopes: 'mcp:read' } },
      tickets: { url: OTHER },
    },
    projects: {
      [cwd]: { mcpServers: { 'shop-static': { type: 'http', url: SERVER, headers: { Authorization: `Bearer ${secrets.header}` } } } },
    },
  }, null, 2));
  writeFileSync(join(cwd, '.mcp.json'), JSON.stringify({ mcpServers: { 'shop-sse': { type: 'sse', url: 'https://mcp.example.com/sse' } } }, null, 2));
  writeFileSync(join(home, '.cursor', 'mcp.json'), JSON.stringify({ mcpServers: { shop: { command: 'npx', args: ['-y', 'mcp-remote', SERVER] } } }, null, 2));
  writeFileSync(join(cwd, '.vscode', 'mcp.json'), JSON.stringify({ servers: { shop: { type: 'http', url: SERVER, oauth: {} } } }, null, 2));

  const now = Date.now();
  writeFileSync(join(home, '.claude', '.credentials.json'), JSON.stringify({
    mcpOAuth: {
      'shop|0f3a': { serverName: 'shop', serverUrl: SERVER, clientId: 'client_demo', accessToken: secrets.cc, expiresAt: now - 3 * 3600_000 },
    },
  }, null, 2));
  const hash = createHash('md5').update(SERVER).digest('hex');
  writeFileSync(join(home, '.mcp-auth', 'mcp-remote-v1', `${hash}_tokens.json`), JSON.stringify({
    access_token: secrets.mr, token_type: 'Bearer', expires_in: 3600, refresh_token: secrets.mrRefresh, expires_at: now + 40 * 60_000,
  }, null, 2));
  return { root, home, cwd, secrets };
}
