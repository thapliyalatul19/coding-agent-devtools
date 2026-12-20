// Fake MCP server + OAuth authorization server on 127.0.0.1, for the tests and the demo.
// Everything (keys, tokens, codes) is generated at run time; nothing here is a real credential.
import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes } from 'node:crypto';

const b64u = b => Buffer.from(b).toString('base64url');

/**
 * Starts one HTTP server that plays both the MCP server (at mcpPath) and its authorization server.
 * Options switch individual parts of the setup to a broken variant.
 */
export async function startFake(options = {}) {
  const o = {
    mcpPath: '/mcp',
    wwwAuth: 'full',            // full | none | no-metadata | basic
    challengeScope: 'mcp:read',
    prm: true,
    prmResource: undefined,     // default: the MCP URL
    prmResourceSuffix: '',      // e.g. '/' for a trailing-slash mismatch
    prmScopes: ['mcp:read'],
    prmContentType: 'application/json',
    issuerPath: '',             // e.g. '/tenant1'
    asMetaAt: 'inserted',       // inserted | appended | oidc-only
    issuerOverride: undefined,  // a wrong issuer value inside the metadata
    issuerSuffixInMetadata: '', // e.g. '/' so the metadata issuer differs by a trailing slash
    prmIssuerSuffix: '',        // e.g. '/' so the resource metadata lists the issuer with a trailing slash
    pkce: ['S256'],
    grantTypes: ['authorization_code', 'refresh_token'],
    registration: 'ok',         // ok | fail | none
    cimd: false,
    asScopes: ['mcp:read', 'mcp:write', 'offline_access'],
    htmlLogin: false,
    requiredScope: undefined,   // valid tokens without this scope get 403 insufficient_scope
    tokenTtl: 3600,
    issueRefresh: true,
    sendIss: true,
    cors: false,
    ...options,
  };
  const key = randomBytes(32);
  const clients = new Map();
  const codes = new Map();
  const refreshTokens = new Map();
  const state = { registered: 0, tokensIssued: 0, refreshed: 0, requests: [] };

  const server = createServer((req, res) => {
    let body = '';
    req.on('data', c => (body += c));
    req.on('end', () => handle(req, res, body).catch(e => { res.writeHead(500); res.end(String(e)); }));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const mcpUrl = origin + o.mcpPath;
  const issuer = origin + o.issuerPath;
  const resource = o.prmResource ?? mcpUrl + o.prmResourceSuffix;
  const prmPath = `/.well-known/oauth-protected-resource${o.mcpPath}`;

  function sign(claims) {
    const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const p = b64u(JSON.stringify(claims));
    return `${h}.${p}.${createHmac('sha256', key).update(`${h}.${p}`).digest('base64url')}`;
  }
  function verify(tok) {
    const [h, p, s] = tok.split('.');
    if (!s || createHmac('sha256', key).update(`${h}.${p}`).digest('base64url') !== s) return undefined;
    return JSON.parse(Buffer.from(p, 'base64url').toString());
  }
  /** Mints a token signed by this fake server; tests use it for expired or wrong-audience cases. */
  function makeToken(claims = {}) {
    const now = Math.floor(Date.now() / 1000);
    return sign({ iss: issuer, aud: resource, sub: 'demo-user', client_id: 'test-client', scope: 'mcp:read', iat: now, exp: now + o.tokenTtl, ...claims });
  }

  const json = (res, status, obj, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', ...cors(), ...headers });
    res.end(JSON.stringify(obj));
  };
  const cors = () => (o.cors ? { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'WWW-Authenticate, Mcp-Session-Id' } : {});
  const challenge = (extra = '') => {
    if (o.wwwAuth === 'none') return {};
    if (o.wwwAuth === 'basic') return { 'www-authenticate': 'Basic realm="mcp"' };
    const parts = [];
    if (o.wwwAuth === 'full') parts.push(`resource_metadata="${origin}${prmPath}"`);
    if (o.challengeScope) parts.push(`scope="${o.challengeScope}"`);
    if (extra) parts.push(extra);
    return { 'www-authenticate': `Bearer${parts.length ? ' ' + parts.join(', ') : ''}` };
  };

  function asMetadata() {
    const m = {
      issuer: o.issuerOverride ?? issuer + o.issuerSuffixInMetadata,
      authorization_endpoint: `${origin}/authorize`,
      token_endpoint: `${origin}/token`,
      response_types_supported: ['code'],
      grant_types_supported: o.grantTypes,
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
      scopes_supported: o.asScopes,
    };
    if (o.pkce) m.code_challenge_methods_supported = o.pkce;
    if (o.registration !== 'none') m.registration_endpoint = `${origin}/register`;
    if (o.cimd) m.client_id_metadata_document_supported = true;
    if (o.sendIss) m.authorization_response_iss_parameter_supported = true;
    return m;
  }

  async function handle(req, res, body) {
    const u = new URL(req.url, origin);
    const p = u.pathname;
    state.requests.push(`${req.method} ${p}`);
    if (req.method === 'OPTIONS') {
      if (!o.cors) { res.writeHead(405); res.end(); return; }
      res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'Authorization, Content-Type, MCP-Protocol-Version, Mcp-Session-Id, Mcp-Method', 'access-control-max-age': '600' });
      res.end();
      return;
    }
    // ---- MCP endpoint
    if (p === o.mcpPath) {
      if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
      if (o.htmlLogin) { res.writeHead(302, { location: `${origin}/login?next=${encodeURIComponent(o.mcpPath)}` }); res.end(); return; }
      const auth = req.headers.authorization;
      if (!auth) return json(res, 401, { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized' } }, challenge());
      const claims = verify(auth.replace(/^Bearer\s+/i, ''));
      const now = Math.floor(Date.now() / 1000);
      if (!claims || claims.exp <= now || claims.aud !== resource || claims.iss !== issuer) {
        return json(res, 401, { error: 'invalid_token' }, { 'www-authenticate': `Bearer error="invalid_token", error_description="${!claims ? 'bad signature' : claims.exp <= now ? 'token expired' : claims.aud !== resource ? 'wrong audience' : 'wrong issuer'}", resource_metadata="${origin}${prmPath}"` });
      }
      if (o.requiredScope && !String(claims.scope ?? '').split(' ').includes(o.requiredScope)) {
        return json(res, 403, { error: 'insufficient_scope' }, { 'www-authenticate': `Bearer error="insufficient_scope", scope="${o.requiredScope}", resource_metadata="${origin}${prmPath}", error_description="Write access needed"` });
      }
      const rpc = JSON.parse(body || '{}');
      return json(res, 200, { jsonrpc: '2.0', id: rpc.id ?? 1, result: { protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'fake-mcp', version: '1.0.0' } } });
    }
    if (p === '/login') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><html><body><form>Sign in with SSO</form></body></html>'); return; }
    // ---- protected resource metadata
    if (o.prm && (p === prmPath)) {
      res.writeHead(200, { 'content-type': o.prmContentType, ...cors() });
      res.end(JSON.stringify({ resource, authorization_servers: [issuer + o.prmIssuerSuffix], scopes_supported: o.prmScopes, bearer_methods_supported: ['header'] }));
      return;
    }
    // ---- authorization server metadata
    const inserted = `/.well-known/oauth-authorization-server${o.issuerPath}`;
    const oidc = `/.well-known/openid-configuration${o.issuerPath}`;
    const appended = `${o.issuerPath}/.well-known/oauth-authorization-server`;
    if ((o.asMetaAt === 'inserted' && p === inserted) || (o.asMetaAt === 'oidc-only' && p === oidc) || (o.asMetaAt === 'appended' && p === appended)) {
      return json(res, 200, asMetadata());
    }
    if (p === '/register' && req.method === 'POST' && o.registration !== 'none') {
      if (o.registration === 'fail') return json(res, 400, { error: 'invalid_redirect_uri', error_description: 'Only https redirect URIs are allowed' });
      const meta = JSON.parse(body || '{}');
      const id = 'client_' + randomBytes(6).toString('hex');
      clients.set(id, meta);
      state.registered++;
      return json(res, 201, { client_id: id, client_name: meta.client_name, redirect_uris: meta.redirect_uris, token_endpoint_auth_method: 'none', grant_types: meta.grant_types });
    }
    if (p === '/authorize' && req.method === 'GET') {
      const q = u.searchParams;
      const client = clients.get(q.get('client_id'));
      const redirect = q.get('redirect_uri');
      if (!client || !client.redirect_uris.includes(redirect)) return json(res, 400, { error: 'invalid_request', error_description: 'unknown client or redirect_uri' });
      const back = new URL(redirect);
      back.searchParams.set('state', q.get('state') ?? '');
      if (o.sendIss) back.searchParams.set('iss', issuer);
      if (q.get('code_challenge_method') !== 'S256' || !q.get('code_challenge')) back.searchParams.set('error', 'invalid_request');
      else {
        const code = randomBytes(16).toString('base64url');
        codes.set(code, { client: q.get('client_id'), redirect, challenge: q.get('code_challenge'), resource: q.get('resource'), scope: q.get('scope') ?? '' });
        back.searchParams.set('code', code);
      }
      res.writeHead(302, { location: back.href });
      res.end();
      return;
    }
    if (p === '/token' && req.method === 'POST') {
      const f = new URLSearchParams(body);
      const issue = (client, scope, aud) => {
        state.tokensIssued++;
        const out = { access_token: makeToken({ client_id: client, scope, aud }), token_type: 'Bearer', expires_in: o.tokenTtl, scope };
        if (o.issueRefresh) {
          const rt = randomBytes(24).toString('base64url');
          refreshTokens.set(rt, { client, scope, aud });
          out.refresh_token = rt;
        }
        return out;
      };
      if (f.get('grant_type') === 'authorization_code') {
        const c = codes.get(f.get('code'));
        codes.delete(f.get('code'));
        if (!c || c.client !== f.get('client_id') || c.redirect !== f.get('redirect_uri')) return json(res, 400, { error: 'invalid_grant' });
        const ok = createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url') === c.challenge;
        if (!ok) return json(res, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed' });
        return json(res, 200, issue(c.client, c.scope, f.get('resource') ?? resource));
      }
      if (f.get('grant_type') === 'refresh_token') {
        const r = refreshTokens.get(f.get('refresh_token'));
        refreshTokens.delete(f.get('refresh_token'));
        if (!r) return json(res, 400, { error: 'invalid_grant' });
        state.refreshed++;
        return json(res, 200, issue(r.client, r.scope, r.aud));
      }
      return json(res, 400, { error: 'unsupported_grant_type' });
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  }

  return { origin, mcpUrl, issuer, resource, state, makeToken, close: () => new Promise(r => server.close(r)) };
}
