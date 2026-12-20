// `login <server-url>`: a real authorization code + PKCE (S256) sign-in with a loopback callback,
// to prove the whole flow works end to end. Prints no tokens; stores none unless --save is given.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { runCheck, registerClient, type CheckOptions } from './doctor.js';
import { request, type TransportLog } from './http.js';
import { decodeJwt, audiences, fingerprint, formatDuration } from './jwt.js';
import { mcpRequest, serverInfo } from './mcp.js';
import type { Check, Step } from './report.js';
import { canonicalResource, tryUrl } from './urls.js';

export interface LoginOptions extends CheckOptions {
  open: boolean;
  save?: string;
  clientId?: string;
  clientSecret?: string;
  clientMetadataUrl?: string;
  port: number;
  redirectHost: '127.0.0.1' | 'localhost';
  scope?: string;
  testRefresh: boolean;
  loginTimeoutMs: number;
}

export interface LoginHooks {
  /** Called with the authorization URL (tests fetch it; the CLI prints or opens it). */
  onAuthorizeUrl?: (url: string) => void | Promise<void>;
  say?: (line: string) => void;
}

export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

interface CallbackResult { params: URLSearchParams }

async function startCallback(host: string, port: number): Promise<{ servers: Server[]; port: number; wait: (ms: number) => Promise<CallbackResult> }> {
  let resolve!: (r: CallbackResult) => void;
  const done = new Promise<CallbackResult>(r => (resolve = r));
  const handler = (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => {
    const u = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (u.pathname !== '/callback') { res.writeHead(404).end(); return; }
    const ok = u.searchParams.has('code');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(`<!doctype html><meta charset="utf-8"><title>mcp-oauth-doctor</title><p>${ok ? 'Sign-in received.' : 'The authorization server returned an error.'} You can close this tab and go back to the terminal.</p>`);
    resolve({ params: u.searchParams });
  };
  const listen = (h: string, p: number) => new Promise<Server>((res, rej) => {
    const s = createServer(handler);
    s.once('error', rej);
    s.listen(p, h, () => res(s));
  });
  const servers: Server[] = [];
  const first = await listen(host === 'localhost' ? '127.0.0.1' : host, port);
  servers.push(first);
  const actual = (first.address() as AddressInfo).port;
  if (host === 'localhost') {
    // "localhost" may resolve to ::1 in the browser; listen there too when IPv6 is available.
    try { servers.push(await listen('::1', actual)); } catch { /* no IPv6 loopback */ }
  }
  const wait = (ms: number) => new Promise<CallbackResult>((res, rej) => {
    const t = setTimeout(() => rej(new Error(`No callback within ${Math.round(ms / 1000)}s`)), ms);
    done.then(r => { clearTimeout(t); res(r); });
  });
  return { servers, port: actual, wait };
}

export function openBrowser(url: string): void {
  const cmd = process.platform === 'darwin' ? ['open', [url]] as const
    : process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] as const
      : ['xdg-open', [url]] as const;
  try {
    const child = spawn(cmd[0], [...cmd[1]], { stdio: 'ignore', detached: true });
    child.on('error', () => undefined);
    child.unref();
  } catch { /* print-only fallback */ }
}

function tokenSummary(j: Record<string, unknown>, resource: string, requested: string | undefined): Check[] {
  const out: Check[] = [];
  const at = typeof j.access_token === 'string' ? j.access_token : '';
  out.push({ status: 'PASS', title: `Got an access token (${fingerprint(at)}, token_type ${String(j.token_type ?? '?')})` });
  if (typeof j.expires_in === 'number') out.push({ status: j.expires_in < 300 ? 'WARN' : 'INFO', title: `Access token lifetime: ${formatDuration(j.expires_in)}` });
  else out.push({ status: 'INFO', title: 'No expires_in in the token response' });
  if (typeof j.refresh_token === 'string') out.push({ status: 'PASS', title: 'A refresh token was issued: clients can renew without opening the browser' });
  else out.push({ status: 'WARN', title: 'No refresh token was issued', detail: ['Users will have to sign in again in the browser whenever the access token expires.'], fix: 'Issue refresh tokens to public clients (rotate them on use), or offer offline_access.' });
  if (typeof j.scope === 'string') out.push({ status: 'INFO', title: `Granted scope: ${j.scope}${requested && j.scope !== requested ? ` (requested: ${requested})` : ''}` });
  const jwt = decodeJwt(at);
  if (jwt) {
    const auds = audiences(jwt.claims);
    const norm = (s: string) => s.replace(/\/$/, '').toLowerCase();
    if (auds.length && !auds.some(a => norm(a) === norm(resource))) out.push({ status: 'WARN', title: `The token's audience is ${auds.join(', ')}, not ${resource}`, detail: ['The authorization server may ignore the resource parameter (RFC 8707).'] });
    else if (auds.length) out.push({ status: 'PASS', title: `Token audience is this server (${auds.join(', ')})`, spec: 'RFC 8707' });
  }
  return out;
}

export async function runLogin(serverUrl: string, opts: LoginOptions, hooks: LoginHooks = {}): Promise<{ steps: Step[]; log: TransportLog }> {
  const say = hooks.say ?? (() => undefined);
  const { steps: checkSteps, discovery: d, log } = await runCheck(serverUrl, { ...opts, register: false, browserClient: false, token: undefined });
  const steps: Step[] = [];
  const disc: Step = { n: 1, name: 'Discovery (same as check, steps 1 to 3)', checks: [] };
  steps.push(disc);
  const blocking = checkSteps.filter(s => s.n <= 3).flatMap(s => s.checks).filter(c => c.status === 'FAIL');
  const meta = d.asMeta;
  const authEp = typeof meta?.authorization_endpoint === 'string' ? meta.authorization_endpoint : undefined;
  const tokenEp = typeof meta?.token_endpoint === 'string' ? meta.token_endpoint : undefined;
  const ccm = Array.isArray(meta?.code_challenge_methods_supported) ? meta!.code_challenge_methods_supported as unknown[] : [];
  if (!meta || !authEp || !tokenEp || !ccm.includes('S256')) {
    disc.checks.push({ status: 'FAIL', title: 'Cannot sign in: discovery did not produce a usable authorization server with PKCE S256', detail: blocking.map(c => c.title), fix: 'Run `mcp-oauth-doctor check <url>` and fix the failures first.' });
    return { steps, log };
  }
  disc.checks.push({ status: 'PASS', title: `Authorization server ${d.issuer}`, detail: blocking.length ? blocking.map(c => `also failing: ${c.title}`) : undefined });
  const resource = typeof d.prm?.resource === 'string' ? d.prm.resource : canonicalResource(serverUrl);

  // Client
  const client: Step = { n: 2, name: 'Client ID', checks: [] };
  steps.push(client);
  const cb = await startCallback(opts.redirectHost, opts.port);
  const redirectUri = `http://${opts.redirectHost}:${cb.port}/callback`;
  const close = () => cb.servers.forEach(s => s.close());
  try {
    let clientId: string | undefined;
    let clientSecret = opts.clientSecret;
    let authMethod = clientSecret ? 'client_secret_post' : 'none';
    if (opts.clientId) {
      clientId = opts.clientId;
      client.checks.push({ status: 'INFO', title: `Using the pre-registered client ID ${clientId}`, detail: [`Redirect URI: ${redirectUri} (it must be registered for this client; use --port and --redirect-host to match)`] });
    } else if (opts.clientMetadataUrl) {
      const u = tryUrl(opts.clientMetadataUrl);
      if (!u || u.protocol !== 'https:' || u.pathname === '/') {
        client.checks.push({ status: 'FAIL', title: 'A client ID metadata document URL must be https with a path', spec: 'MCP 2025-11-25+ CIMD' });
        return { steps, log };
      }
      clientId = u.href;
      if (meta.client_id_metadata_document_supported !== true) client.checks.push({ status: 'WARN', title: 'The authorization server does not advertise client_id_metadata_document_supported; trying anyway' });
      client.checks.push({ status: 'INFO', title: `Using the client ID metadata document ${clientId}`, detail: [`Its redirect_uris must include ${redirectUri}.`] });
    } else if (typeof meta.registration_endpoint === 'string') {
      const reg = await registerClient(meta.registration_endpoint, [redirectUri], opts.timeoutMs, log);
      client.checks.push(...reg.checks);
      if (!reg.clientId) return { steps, log };
      clientId = reg.clientId;
      clientSecret = reg.clientSecret;
      authMethod = reg.authMethod ?? 'none';
    } else {
      client.checks.push({ status: 'FAIL', title: 'No way to get a client ID: no registration endpoint, and no --client-id or --client-metadata-url given', fix: 'Pass --client-id <id> (and --port to match its registered redirect URI).' });
      return { steps, log };
    }

    // Authorization
    const auth: Step = { n: 3, name: 'Authorization (browser)', checks: [] };
    steps.push(auth);
    const { verifier, challenge } = pkcePair();
    const state = randomBytes(16).toString('base64url');
    const scope = opts.scope ?? d.requestedScopes?.join(' ');
    const au = new URL(authEp);
    au.searchParams.set('response_type', 'code');
    au.searchParams.set('client_id', clientId);
    au.searchParams.set('redirect_uri', redirectUri);
    au.searchParams.set('code_challenge', challenge);
    au.searchParams.set('code_challenge_method', 'S256');
    au.searchParams.set('state', state);
    au.searchParams.set('resource', resource);
    if (scope) au.searchParams.set('scope', scope);
    const authUrl = au.href;
    say(`Open this URL to sign in${opts.open ? ' (opening your browser)' : ''}:\n\n  ${authUrl}\n\nWaiting for the redirect to ${redirectUri} ...`);
    if (opts.open) openBrowser(authUrl);
    if (hooks.onAuthorizeUrl) await hooks.onAuthorizeUrl(authUrl);
    let cbr: CallbackResult;
    try {
      cbr = await cb.wait(opts.loginTimeoutMs);
    } catch (e) {
      auth.checks.push({ status: 'FAIL', title: (e as Error).message, fix: 'Finish the sign-in in the browser, or raise --login-timeout.' });
      return { steps, log };
    }
    const q = cbr.params;
    const iss = q.get('iss');
    const issSupported = meta.authorization_response_iss_parameter_supported === true;
    if (iss !== null && iss !== d.issuer) {
      auth.checks.push({ status: 'FAIL', title: `The response's iss "${iss}" is not the expected issuer "${d.issuer}"`, detail: ['Possible mix-up attack or misconfiguration; the code was not used.'], spec: 'RFC 9207 §2.4, MCP 2026-07-28' });
      return { steps, log };
    }
    if (iss === null && issSupported) {
      auth.checks.push({ status: 'FAIL', title: 'The server advertises iss in responses but none came back', spec: 'RFC 9207 §2.4, MCP 2026-07-28' });
      return { steps, log };
    }
    if (q.get('state') !== state) {
      auth.checks.push({ status: 'FAIL', title: 'state in the redirect does not match', fix: 'The authorization server must return state unchanged.', spec: 'OAuth 2.1 §4.1.2' });
      return { steps, log };
    }
    if (q.get('error')) {
      auth.checks.push({ status: 'FAIL', title: `The authorization server returned error=${q.get('error')}${q.get('error_description') ? `: ${q.get('error_description')}` : ''}`, fix: q.get('error') === 'invalid_scope' ? 'The requested scope is not allowed; compare step 5 of `check`.' : 'See the error description; check the client\'s redirect URI and scopes.' });
      return { steps, log };
    }
    const code = q.get('code');
    if (!code) { auth.checks.push({ status: 'FAIL', title: 'The redirect carried no code' }); return { steps, log }; }
    auth.checks.push({ status: 'PASS', title: `Got an authorization code (state ok${iss ? ', iss ok' : ''})`, spec: 'OAuth 2.1 §4.1' });

    // Token
    const tok: Step = { n: 4, name: 'Token exchange', checks: [] };
    steps.push(tok);
    const tokenRequest = async (params: Record<string, string>) => {
      const form = new URLSearchParams({ ...params, client_id: clientId!, resource });
      const headers: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' };
      if (clientSecret && authMethod === 'client_secret_basic') {
        form.delete('client_id');
        headers.authorization = 'Basic ' + Buffer.from(`${encodeURIComponent(clientId!)}:${encodeURIComponent(clientSecret)}`).toString('base64');
      } else if (clientSecret) form.set('client_secret', clientSecret);
      return request(tokenEp, { method: 'POST', headers, body: form.toString(), timeoutMs: opts.timeoutMs }, log);
    };
    const tr = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier });
    const tj = (tr.json && typeof tr.json === 'object' ? tr.json : {}) as Record<string, unknown>;
    if (tr.status !== 200 || typeof tj.access_token !== 'string') {
      tok.checks.push({ status: 'FAIL', title: `Token request failed: HTTP ${tr.status || tr.error?.code}${tj.error ? ` ${String(tj.error)}` : ''}${tj.error_description ? `: ${String(tj.error_description)}` : ''}`, fix: tj.error === 'invalid_grant' ? 'The code or PKCE verifier was rejected: check that the server verifies S256 and that redirect_uri matches exactly.' : tj.error === 'invalid_target' ? 'The authorization server rejected the resource parameter (RFC 8707). Accept the MCP server URL as a resource.' : 'See the error; check client authentication and redirect URI.' });
      return { steps, log };
    }
    tok.checks.push(...tokenSummary(tj, resource, scope));
    let saved: Record<string, unknown> = {
      server_url: serverUrl, issuer: d.issuer, client_id: clientId, access_token: tj.access_token,
      refresh_token: tj.refresh_token, scope: tj.scope ?? scope,
      expires_at: typeof tj.expires_in === 'number' ? Date.now() + tj.expires_in * 1000 : undefined,
    };

    // Server accepts it?
    const use: Step = { n: 5, name: 'Use the token on the MCP server', checks: [] };
    steps.push(use);
    const r = await mcpRequest(serverUrl, opts.protocol, opts.timeoutMs, log, { authorization: `Bearer ${tj.access_token}` });
    if (r.status >= 200 && r.status < 300 && !r.isHtml) use.checks.push({ status: 'PASS', title: `The MCP server accepted the new token (HTTP ${r.status}${serverInfo(r.json) ? `, ${serverInfo(r.json)}` : ''})` });
    else use.checks.push({ status: 'FAIL', title: `The MCP server answered HTTP ${r.status || r.error?.code} to the new token`, detail: [r.headers.get('www-authenticate') ?? ''].filter(Boolean), fix: 'The authorization server issues tokens the MCP server does not accept: compare the token audience and issuer with what the server validates.' });

    // Refresh
    const ref: Step = { n: 6, name: 'Refresh', checks: [] };
    steps.push(ref);
    if (typeof tj.refresh_token !== 'string') ref.checks.push({ status: 'SKIP', title: 'No refresh token to test' });
    else if (!opts.testRefresh) ref.checks.push({ status: 'SKIP', title: 'Not tested. Add --test-refresh to redeem the refresh token once' });
    else {
      const rr = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tj.refresh_token });
      const rj = (rr.json && typeof rr.json === 'object' ? rr.json : {}) as Record<string, unknown>;
      if (rr.status === 200 && typeof rj.access_token === 'string') {
        ref.checks.push({ status: 'PASS', title: `Refresh works${typeof rj.expires_in === 'number' ? `: new token valid ${formatDuration(rj.expires_in)}` : ''}${typeof rj.refresh_token === 'string' ? ', refresh token rotated' : ''}` });
        saved = { ...saved, access_token: rj.access_token, refresh_token: rj.refresh_token ?? saved.refresh_token, expires_at: typeof rj.expires_in === 'number' ? Date.now() + rj.expires_in * 1000 : saved.expires_at };
      } else ref.checks.push({ status: 'FAIL', title: `Refresh failed: HTTP ${rr.status}${rj.error ? ` ${String(rj.error)}` : ''}`, fix: 'Clients will force a new browser sign-in when the access token expires. Check that refresh tokens are valid for public clients and accept the resource parameter.' });
    }

    if (opts.save) {
      writeFileSync(opts.save, JSON.stringify(saved, null, 2) + '\n', { mode: 0o600 });
      try { chmodSync(opts.save, 0o600); } catch { /* Windows */ }
      ref.checks.push({ status: 'INFO', title: `Saved the tokens to ${opts.save} (mode 600). Delete it when done` });
    }
    return { steps, log };
  } finally {
    close();
  }
}
