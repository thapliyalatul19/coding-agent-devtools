// `clients [server-url]`: read-only look at local MCP client configs and cached sign-ins.
// Never prints header values or tokens; only whether they exist and when they expire.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { formatDuration } from './jwt.js';
import type { Check, Step } from './report.js';
import { tryUrl } from './urls.js';

export interface ClientEnv {
  home: string;
  cwd: string;
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  now?: number;
}

export interface ServerEntry {
  client: string;
  file: string;
  scope: string;
  name: string;
  url: string;
  transport: string;
  via?: 'mcp-remote';
  headerNames: string[];
  checks: Check[];
  mcpRemoteHash?: string;
}

export interface CachedLogin {
  client: string;
  file: string;
  key: string;
  serverUrl?: string;
  hasAccessToken: boolean;
  hasRefreshToken: boolean;
  expiresAt?: number;
  expiryIsEstimate?: boolean;
}

const CC_DOCS = 'code.claude.com/docs/en/mcp';

function readJson(file: string): { json?: Record<string, unknown>; error?: string } {
  try {
    const text = readFileSync(file, 'utf8');
    const v = JSON.parse(text.replace(/^\uFEFF/, ''));
    return v && typeof v === 'object' ? { json: v } : { error: 'not a JSON object' };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export function normalizeUrl(u: string): string {
  const x = tryUrl(u);
  if (!x) return u.trim().replace(/\/$/, '');
  x.hash = '';
  return x.href.replace(/\/$/, '');
}

export function configFiles(e: ClientEnv): { client: string; file: string; scope: string; key: 'mcpServers' | 'servers' | 'claude' }[] {
  const { home, cwd, platform, env } = e;
  const appData = env.APPDATA || join(home, 'AppData', 'Roaming');
  const configDir = env.CLAUDE_CONFIG_DIR;
  const files: { client: string; file: string; scope: string; key: 'mcpServers' | 'servers' | 'claude' }[] = [];
  const claudeJson = [join(home, '.claude.json')];
  if (configDir) claudeJson.unshift(join(configDir, '.claude.json'));
  for (const f of claudeJson) files.push({ client: 'Claude Code', file: f, scope: 'user/local', key: 'claude' });
  files.push({ client: 'Claude Code', file: join(cwd, '.mcp.json'), scope: 'project', key: 'mcpServers' });
  files.push({ client: 'Cursor', file: join(home, '.cursor', 'mcp.json'), scope: 'user', key: 'mcpServers' });
  files.push({ client: 'Cursor', file: join(cwd, '.cursor', 'mcp.json'), scope: 'project', key: 'mcpServers' });
  files.push({ client: 'VS Code', file: join(cwd, '.vscode', 'mcp.json'), scope: 'workspace', key: 'servers' });
  const vscodeUser = platform === 'darwin' ? join(home, 'Library', 'Application Support', 'Code', 'User', 'mcp.json')
    : platform === 'win32' ? join(appData, 'Code', 'User', 'mcp.json')
      : join(env.XDG_CONFIG_HOME || join(home, '.config'), 'Code', 'User', 'mcp.json');
  files.push({ client: 'VS Code', file: vscodeUser, scope: 'user', key: 'servers' });
  const desktop = platform === 'darwin' ? join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
    : platform === 'win32' ? join(appData, 'Claude', 'claude_desktop_config.json')
      : join(env.XDG_CONFIG_HOME || join(home, '.config'), 'Claude', 'claude_desktop_config.json');
  files.push({ client: 'Claude Desktop', file: desktop, scope: 'user', key: 'mcpServers' });
  files.push({ client: 'Windsurf', file: join(home, '.codeium', 'windsurf', 'mcp_config.json'), scope: 'user', key: 'mcpServers' });
  return files;
}

/** mcp-remote's cache key: md5 of the server URL plus optional parts (see mcp-remote src/lib/utils.ts getServerUrlHash). */
export function mcpRemoteHash(serverUrl: string, resource?: string, headers?: Record<string, string>): string {
  const parts = [serverUrl];
  if (resource) parts.push(resource);
  if (headers && Object.keys(headers).length) parts.push(JSON.stringify(headers, Object.keys(headers).sort()));
  return createHash('md5').update(parts.join('|')).digest('hex');
}

function parseMcpRemoteArgs(args: unknown[]): { url?: string; headers: Record<string, string>; resource?: string; unhashable: boolean } {
  const a = args.map(String);
  const idx = a.findIndex(x => /(^|\/)mcp-remote(@[^/\s]*)?$/.test(x));
  const headers: Record<string, string> = {};
  let url: string | undefined;
  let resource: string | undefined;
  let unhashable = false;
  for (let i = idx + 1; i < a.length; i++) {
    if (a[i] === '--header' && a[i + 1]) {
      const m = /^([^:]+):\s*(.*)$/.exec(a[++i]);
      if (m) headers[m[1].trim()] = m[2];
    } else if (a[i] === '--resource' && a[i + 1]) resource = a[++i];
    else if (/^--(static-oauth-client-metadata|static-oauth-client-info|auth-server|authorize-param)/.test(a[i])) unhashable = true;
    else if (!url && /^https?:\/\//.test(a[i])) url = a[i];
  }
  if (Object.values(headers).some(v => /\$\{?[A-Z_]/.test(v))) unhashable = true;
  return { url, headers, resource, unhashable };
}

function entryChecks(client: string, name: string, cfg: Record<string, unknown>, url: string, transport: string): Check[] {
  const out: Check[] = [];
  const headers = cfg.headers && typeof cfg.headers === 'object' ? cfg.headers as Record<string, unknown> : {};
  const hasAuthHeader = Object.keys(headers).some(h => h.toLowerCase() === 'authorization');
  if (client === 'Claude Code') {
    if (!cfg.type) out.push({ status: 'FAIL', title: `"${name}" has a url but no type, so Claude Code reads it as a stdio server`, fix: 'Add "type": "http".', spec: CC_DOCS });
    if (hasAuthHeader) out.push({ status: 'INFO', title: 'A static Authorization header is set: Claude Code uses it and does not fall back to OAuth', detail: ['When that token expires the server fails until you replace it.'], spec: CC_DOCS });
    if (cfg.headersHelper) out.push({ status: 'INFO', title: 'headersHelper is set: if it returns Authorization, OAuth is not used for this server', spec: CC_DOCS });
    const oauth = cfg.oauth && typeof cfg.oauth === 'object' ? cfg.oauth as Record<string, unknown> : undefined;
    if (oauth?.scopes) out.push({ status: 'INFO', title: `Scopes are pinned to "${String(oauth.scopes)}"`, detail: ['Claude Code requests exactly these. If the server answers insufficient_scope, add the scope here and authenticate again.'], spec: CC_DOCS });
    if (oauth?.clientId) out.push({ status: 'INFO', title: `Pre-registered client ID ${String(oauth.clientId)}${oauth.callbackPort ? `, redirect http://localhost:${String(oauth.callbackPort)}/callback` : ''}`, detail: ['Claude Code v2.1.229 sent http://127.0.0.1:PORT/callback instead; v2.1.231 restored localhost.'], spec: CC_DOCS });
    if (oauth?.authServerMetadataUrl) out.push({ status: 'INFO', title: `Discovery is overridden by authServerMetadataUrl ${String(oauth.authServerMetadataUrl)}`, spec: CC_DOCS });
  } else if (hasAuthHeader) {
    out.push({ status: 'INFO', title: 'A static Authorization header is set: OAuth sign-in is not used', detail: ['When that token expires the server fails until you replace it.'] });
  }
  if (client === 'VS Code' && cfg.oauth && typeof cfg.oauth === 'object' && !(cfg.oauth as Record<string, unknown>).clientId) {
    out.push({ status: 'WARN', title: '"oauth" is set without clientId', fix: 'VS Code requires oauth.clientId when oauth is used.', spec: 'code.visualstudio.com/docs/agents/reference/mcp-configuration' });
  }
  if (transport === 'sse') out.push({ status: 'WARN', title: 'Uses the deprecated SSE transport', fix: 'Switch to "type": "http" (Streamable HTTP) if the server supports it.', spec: 'MCP 2025-03-26+, ' + CC_DOCS });
  if (!tryUrl(url)) out.push({ status: 'WARN', title: `The url "${url}" is not a plain http(s) URL (it may use variables that are expanded at run time)` });
  return out;
}

export function scanConfigs(e: ClientEnv): { entries: ServerEntry[]; read: string[]; broken: Check[] } {
  const entries: ServerEntry[] = [];
  const read: string[] = [];
  const broken: Check[] = [];
  const seen = new Set<string>();
  for (const f of configFiles(e)) {
    if (seen.has(f.file) || !existsSync(f.file)) continue;
    seen.add(f.file);
    const { json, error } = readJson(f.file);
    if (!json) { broken.push({ status: 'WARN', title: `${f.client}: cannot parse ${f.file}`, detail: [error ?? ''] }); continue; }
    read.push(f.file);
    const groups: { scope: string; servers: unknown }[] = [];
    if (f.key === 'claude') {
      groups.push({ scope: 'user', servers: json.mcpServers });
      const projects = json.projects && typeof json.projects === 'object' ? json.projects as Record<string, Record<string, unknown>> : {};
      const p = projects[e.cwd];
      if (p) groups.push({ scope: `local (${e.cwd})`, servers: p.mcpServers });
    } else {
      groups.push({ scope: f.scope, servers: json[f.key] ?? (f.key === 'servers' ? json.mcpServers : undefined) });
    }
    for (const g of groups) {
      if (!g.servers || typeof g.servers !== 'object') continue;
      for (const [name, raw] of Object.entries(g.servers as Record<string, unknown>)) {
        if (!raw || typeof raw !== 'object') continue;
        const cfg = raw as Record<string, unknown>;
        const url = typeof cfg.url === 'string' ? cfg.url : typeof cfg.serverUrl === 'string' ? cfg.serverUrl : undefined;
        if (url) {
          const transport = typeof cfg.type === 'string' ? cfg.type : '(none)';
          const headerNames = cfg.headers && typeof cfg.headers === 'object' ? Object.keys(cfg.headers) : [];
          entries.push({ client: f.client, file: f.file, scope: g.scope, name, url, transport, headerNames, checks: entryChecks(f.client, name, cfg, url, transport === '(none)' ? '' : transport) });
          continue;
        }
        const args = Array.isArray(cfg.args) ? cfg.args : [];
        const all = [cfg.command, ...args].map(String);
        if (all.some(x => /(^|\/)mcp-remote(@[^/\s]*)?$/.test(x))) {
          const mr = parseMcpRemoteArgs(all);
          if (!mr.url) continue;
          entries.push({
            client: f.client, file: f.file, scope: g.scope, name, url: mr.url, transport: 'stdio via mcp-remote', via: 'mcp-remote',
            headerNames: Object.keys(mr.headers),
            mcpRemoteHash: mr.unhashable ? undefined : mcpRemoteHash(mr.url, mr.resource, mr.headers),
            checks: Object.keys(mr.headers).some(h => h.toLowerCase() === 'authorization') ? [{ status: 'INFO', title: 'mcp-remote sends a static Authorization header; its OAuth sign-in is not used' }] : [],
          });
        }
      }
    }
  }
  return { entries, read, broken };
}

function pick(o: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k];
  return undefined;
}

function toMs(v: unknown): number | undefined {
  if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
  if (typeof v === 'string' && /^\d+$/.test(v)) return toMs(Number(v));
  if (typeof v === 'string') { const t = Date.parse(v); return Number.isNaN(t) ? undefined : t; }
  return undefined;
}

export function scanCaches(e: ClientEnv): { logins: CachedLogin[]; read: string[]; notes: string[] } {
  const logins: CachedLogin[] = [];
  const read: string[] = [];
  const notes: string[] = [];
  // Claude Code: ~/.claude/.credentials.json "mcpOAuth" (Linux and Windows; macOS uses the Keychain).
  const ccDir = e.env.CLAUDE_CONFIG_DIR || join(e.home, '.claude');
  const cred = join(ccDir, '.credentials.json');
  if (existsSync(cred)) {
    const { json } = readJson(cred);
    const m = json?.mcpOAuth;
    if (m && typeof m === 'object') {
      read.push(cred);
      for (const [key, raw] of Object.entries(m as Record<string, unknown>)) {
        if (!raw || typeof raw !== 'object') continue;
        const o = raw as Record<string, unknown>;
        logins.push({
          client: 'Claude Code', file: cred, key: key.split('|')[0],
          serverUrl: typeof o.serverUrl === 'string' ? o.serverUrl : undefined,
          hasAccessToken: !!pick(o, 'accessToken', 'access_token'),
          hasRefreshToken: !!pick(o, 'refreshToken', 'refresh_token'),
          expiresAt: toMs(pick(o, 'expiresAt', 'expires_at')),
        });
      }
    }
  }
  if (e.platform === 'darwin') notes.push('Claude Code keeps sign-ins in the macOS Keychain, which this tool does not read.');
  // mcp-remote: ~/.mcp-auth/mcp-remote-*/<hash>_tokens.json
  const base = e.env.MCP_REMOTE_CONFIG_DIR || join(e.home, '.mcp-auth');
  if (existsSync(base)) {
    let dirs: string[] = [];
    try { dirs = readdirSync(base).filter(d => d.startsWith('mcp-remote-')).map(d => join(base, d)); } catch { /* unreadable */ }
    for (const dir of dirs) {
      let files: string[] = [];
      try { files = readdirSync(dir).filter(f => f.endsWith('_tokens.json')); } catch { continue; }
      for (const f of files) {
        const file = join(dir, f);
        const { json } = readJson(file);
        if (!json) continue;
        read.push(file);
        let expiresAt = toMs(json.expires_at);
        let estimate = false;
        if (expiresAt === undefined && typeof json.expires_in === 'number') {
          try { expiresAt = statSync(file).mtimeMs + json.expires_in * 1000; estimate = true; } catch { /* ignore */ }
        }
        logins.push({ client: 'mcp-remote', file, key: f.replace(/_tokens\.json$/, ''), hasAccessToken: !!json.access_token, hasRefreshToken: !!json.refresh_token, expiresAt, expiryIsEstimate: estimate });
      }
    }
  }
  notes.push('Cursor, VS Code and Claude Desktop keep sign-ins in their own encrypted storage, which this tool does not read.');
  return { logins, read, notes };
}

export function loginChecks(l: CachedLogin, now: number): Check[] {
  const out: Check[] = [];
  const where = l.serverUrl ?? `cache key ${l.key}`;
  if (!l.hasAccessToken) out.push({ status: 'WARN', title: `${l.client}: a sign-in record for ${where} without an access token`, fix: 'Sign in again from the client.' });
  else if (l.expiresAt === undefined) out.push({ status: 'INFO', title: `${l.client}: access token cached for ${where} (expiry unknown)` });
  else {
    const left = (l.expiresAt - now) / 1000;
    const est = l.expiryIsEstimate ? ' (estimated from file time)' : '';
    if (left <= 0) out.push({ status: l.hasRefreshToken ? 'INFO' : 'WARN', title: `${l.client}: access token for ${where} expired ${formatDuration(-left)} ago${est}`, detail: [l.hasRefreshToken ? 'A refresh token is cached, so the client should renew it on next use.' : 'No refresh token: the client must open the browser again.'], fix: l.hasRefreshToken ? undefined : 'Sign in again; if this repeats daily, the server is not issuing refresh tokens (run `check`).' });
    else out.push({ status: 'PASS', title: `${l.client}: access token for ${where} valid for ${formatDuration(left)}${est}` });
  }
  if (l.hasAccessToken) out.push(l.hasRefreshToken
    ? { status: 'PASS', title: `${l.client}: refresh token cached for ${where}` }
    : { status: 'WARN', title: `${l.client}: no refresh token cached for ${where}`, detail: ['Expect a new browser sign-in each time the access token expires (reported for Claude Code in anthropics/claude-code#65036).'], fix: 'Check that the authorization server issues refresh tokens (`mcp-oauth-doctor check <url>`, step 3).' });
  out[0].detail = [...(out[0].detail ?? []), `from ${l.file}`];
  return out;
}

export function runClients(e: ClientEnv, filterUrl?: string): { steps: Step[]; entries: ServerEntry[]; logins: CachedLogin[] } {
  const now = e.now ?? Date.now();
  const { entries, read, broken } = scanConfigs(e);
  const caches = scanCaches(e);
  const want = filterUrl ? normalizeUrl(filterUrl) : undefined;
  const shown = want ? entries.filter(x => normalizeUrl(x.url) === want) : entries;
  const steps: Step[] = [];
  const s1: Step = { n: 1, name: `Remote MCP servers in client configs${want ? ` matching ${filterUrl}` : ''}`, checks: [...broken] };
  steps.push(s1);
  for (const x of shown) {
    s1.checks.push({ status: 'INFO', title: `${x.client} (${x.scope}): "${x.name}" -> ${x.url}`, detail: [`${x.file}`, `transport: ${x.transport}${x.headerNames.length ? `; headers: ${x.headerNames.join(', ')} (values not shown)` : ''}`] });
    s1.checks.push(...x.checks);
  }
  if (!shown.length) s1.checks.push({ status: 'INFO', title: want ? 'No client config points at this URL' : 'No remote MCP servers found in client configs', detail: read.length ? [`Read: ${read.join(', ')}`] : ['No client config files found.'] });
  const s2: Step = { n: 2, name: 'Cached sign-ins', checks: [] };
  steps.push(s2);
  const hashes = new Map(shown.filter(x => x.mcpRemoteHash).map(x => [x.mcpRemoteHash!, x.url]));
  const logins = caches.logins.filter(l => {
    if (l.client === 'mcp-remote') {
      const url = hashes.get(l.key);
      if (url) l.serverUrl = url;
      return want ? !!url : true;
    }
    return want ? !!l.serverUrl && normalizeUrl(l.serverUrl) === want : true;
  });
  for (const l of logins) s2.checks.push(...loginChecks(l, now));
  if (!logins.length) s2.checks.push({ status: 'INFO', title: want ? 'No cached sign-in found for this URL in readable stores' : 'No cached sign-ins found in readable stores' });
  for (const n of caches.notes) s2.checks.push({ status: 'INFO', title: n });
  return { steps, entries: shown, logins };
}
