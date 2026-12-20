// URL rules from the MCP authorization spec, RFC 9728 and RFC 8414.

export function isLoopbackHost(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  return h === 'localhost' || h === '::1' || /^127\.\d+\.\d+\.\d+$/.test(h) || h.endsWith('.localhost');
}

export type SchemeVerdict = 'https' | 'loopback-http' | 'insecure';

export function schemeVerdict(u: string | URL): SchemeVerdict {
  const url = typeof u === 'string' ? new URL(u) : u;
  if (url.protocol === 'https:') return 'https';
  if (url.protocol === 'http:' && isLoopbackHost(url.hostname)) return 'loopback-http';
  return 'insecure';
}

export function tryUrl(s: unknown): URL | undefined {
  if (typeof s !== 'string') return undefined;
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : undefined;
  } catch {
    return undefined;
  }
}

/** Whole decoded parameter names only; ordinary names such as design are allowed. */
export const CREDENTIAL_NAMES = new Set([
  'access_token', 'access token', 'token', 'id_token', 'refresh_token', 'api_key', 'apikey',
  'key', 'client_secret', 'secret', 'password', 'passwd', 'pass', 'pwd', 'code', 'sig',
  'signature', 'auth', 'authorization', 'x-api-key', 'credential',
]);
const credentialValue = /^(?:Bearer\s|gh[pousr]_|github_pat_|sk-|xox[baprs]-|eyJ[A-Za-z0-9_-]+\.)/i;

/** Check query and fragment before network access, without echoing either. */
export function credentialQuery(url: URL): boolean {
  const fragment = url.hash.slice(1);
  for (const params of [url.searchParams, new URLSearchParams(fragment)]) {
    for (const [key, value] of params) {
      if (CREDENTIAL_NAMES.has(key.toLowerCase()) || credentialValue.test(value)) return true;
    }
  }
  try { if (credentialValue.test(decodeURIComponent(fragment))) return true; } catch { /* malformed encoding */ }
  return false;
}

/** Path of a URL without a trailing slash ("" for the root). */
function pathOf(u: URL): string {
  return u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '');
}

/**
 * Protected resource metadata well-known URLs, in the order MCP clients try them when the
 * 401 has no resource_metadata (MCP 2025-11-25 and 2026-07-28, RFC 9728 section 3.1):
 * path insertion first, then the root.
 */
export function prmCandidates(serverUrl: string): string[] {
  const u = new URL(serverUrl);
  const p = pathOf(u);
  const root = `${u.origin}/.well-known/oauth-protected-resource`;
  return p ? [`${root}${p}${u.search}`, root] : [root];
}

/**
 * Authorization server metadata URLs, in the priority order of MCP 2025-11-25 / 2026-07-28
 * (RFC 8414 section 3.1 path insertion, then OpenID Connect Discovery).
 */
export function asMetadataCandidates(issuer: string): { url: string; kind: 'oauth' | 'oidc' }[] {
  const u = new URL(issuer);
  const p = pathOf(u);
  if (p) {
    return [
      { url: `${u.origin}/.well-known/oauth-authorization-server${p}`, kind: 'oauth' },
      { url: `${u.origin}/.well-known/openid-configuration${p}`, kind: 'oidc' },
      { url: `${u.origin}${p}/.well-known/openid-configuration`, kind: 'oidc' },
    ];
  }
  return [
    { url: `${u.origin}/.well-known/oauth-authorization-server`, kind: 'oauth' },
    { url: `${u.origin}/.well-known/openid-configuration`, kind: 'oidc' },
  ];
}

/** A common wrong place for metadata of an issuer with a path: appended instead of inserted. */
export function appendedOauthMetadataUrl(issuer: string): string | undefined {
  const u = new URL(issuer);
  const p = pathOf(u);
  return p ? `${u.origin}${p}/.well-known/oauth-authorization-server` : undefined;
}

export type ResourceMatch = 'identical' | 'trailing-slash' | 'case' | 'parent-path' | 'different';

/**
 * Compares a protected resource metadata "resource" value with the MCP server URL.
 * RFC 9728 section 3.3 requires them to be identical.
 */
export function compareResource(resource: string, serverUrl: string): ResourceMatch {
  if (resource === serverUrl) return 'identical';
  const r = tryUrl(resource);
  const s = tryUrl(serverUrl);
  if (!r || !s) return 'different';
  const strip = (x: URL) => `${x.protocol}//${x.host}${pathOf(x)}${x.search}`;
  if (strip(r) === strip(s)) {
    return resource.replace(/\/$/, '') === serverUrl.replace(/\/$/, '') ? 'trailing-slash' : 'case';
  }
  if (r.origin === s.origin) {
    const rp = pathOf(r);
    const sp = pathOf(s);
    if (rp === '' || sp.startsWith(rp + '/')) return 'parent-path';
  }
  return 'different';
}

/** Canonical server URI for the RFC 8707 resource parameter: lower-case scheme and host, no fragment, no trailing slash. */
export function canonicalResource(serverUrl: string): string {
  const u = new URL(serverUrl);
  u.hash = '';
  const p = pathOf(u);
  return `${u.protocol}//${u.host}${p}${u.search}`;
}

/** Display origin + path only; query and fragment values are never output. */
export function redactUrl(s: string): string {
  const u = tryUrl(s);
  if (!u) return s;
  if (!u.search && !u.hash && !u.username && !u.password) return s;
  return `${u.origin}${u.pathname}${u.search ? '?…' : ''}${u.hash ? '#…' : ''}`;
}

/** Sanitize URLs embedded in messages, including metadata and error strings. */
export function redactUrlText(s: string): string {
  return s.replace(/https?:\/\/[^\s"'<>()[\]]+/gi, redactUrl);
}

/** True when the two issuers differ only in an empty path versus "/" (RFC 3986 section 6.2.3). */
export function issuersDifferOnlyByRootSlash(a: string, b: string): boolean {
  const bare = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]+$/i;
  return (bare.test(a) && b === `${a}/`) || (bare.test(b) && a === `${b}/`);
}
