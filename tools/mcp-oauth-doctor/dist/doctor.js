// `check <server-url>`: walks the MCP authorization flow step by step.
// Each check names the spec revision (MCP 2025-06-18 / 2025-11-25 / 2026-07-28) or RFC it comes from.
import { request, isJsonContentType, newLog } from './http.js';
import { decodeJwt, audiences, tokenScopes, formatDuration, fingerprint } from './jwt.js';
import { mcpProbe, mcpRequest, serverInfo, jsonRpcError, validateMcpResponse } from './mcp.js';
import { appendedOauthMetadataUrl, asMetadataCandidates, compareResource, issuersDifferOnlyByRootSlash, prmCandidates, redactUrl, schemeVerdict, tryUrl, } from './urls.js';
import { bearerChallenge, parseWwwAuthenticate } from './wwwauth.js';
const S = {
    v0618: 'MCP 2025-06-18',
    v1125: 'MCP 2025-11-25',
    v0728: 'MCP 2026-07-28',
};
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const strArr = (v) => (Array.isArray(v) && v.every(x => typeof x === 'string') ? v : undefined);
const short = (u) => redactUrl(u);
function fetchLine(r) {
    if (r.error)
        return `${r.error.code}: ${r.error.message}`;
    const ct = r.contentType ? `, ${r.contentType.split(';')[0]}` : '';
    return `HTTP ${r.status}${ct}${r.isHtml ? ' (HTML page)' : ''}${r.redirects.length ? `, after ${r.redirects.length} redirect(s)` : ''}`;
}
function urlSecurity(label, u, spec) {
    const url = tryUrl(u);
    if (!url)
        return { status: 'FAIL', title: `${label} is not a valid http(s) URL: ${u}`, fix: `Publish an absolute https URL for ${label}.`, spec };
    const v = schemeVerdict(url);
    if (v === 'insecure')
        return { status: 'FAIL', title: `${label} uses plain http: ${short(u)}`, fix: 'Serve it over https. Clients refuse http except on localhost.', spec };
    if (v === 'loopback-http')
        return { status: 'INFO', title: `${label} uses http on localhost (fine for local testing only)`, spec };
    return undefined;
}
export async function runCheck(serverUrl, opts) {
    const log = newLog();
    const steps = [];
    const d = { serverUrl, requiresAuth: null };
    const local = schemeVerdict(serverUrl) === 'loopback-http';
    // On a local test setup, one note about http on localhost is enough.
    const sec = (label, u, spec) => {
        const c = urlSecurity(label, u, spec);
        return c?.status === 'INFO' && local ? undefined : c;
    };
    const get = (url, headers = {}) => request(url, { method: 'GET', headers: { accept: 'application/json', ...headers }, timeoutMs: opts.timeoutMs }, log);
    // ---------------------------------------------------------------- 1. unauthenticated request
    const s1 = { n: 1, name: 'Unauthenticated MCP request', checks: [] };
    steps.push(s1);
    const su = urlSecurity('The MCP server URL', serverUrl, 'OAuth 2.1 §1.5');
    if (su)
        s1.checks.push(local ? { ...su, title: 'The MCP server is on http://localhost: http endpoints on localhost are accepted as a local test setup' } : su);
    const probe = await mcpRequest(serverUrl, opts.protocol, opts.timeoutMs, log);
    const probeName = opts.protocol === '2026-07-28' ? 'tools/list' : 'initialize';
    let fallbackNeeded = false;
    let stop = false;
    if (probe.error) {
        s1.checks.push({ status: 'FAIL', title: `Could not reach the server: ${probe.error.code}`, detail: [probe.error.message], fix: probe.error.fix });
        stop = true;
    }
    else {
        if (probe.redirects.length) {
            const r = probe.redirects[0];
            s1.checks.push({
                status: 'WARN',
                title: `The POST was redirected (${r.status} to ${short(r.to)})`,
                detail: probe.redirects.map(x => `${x.status} ${short(x.from)} -> ${short(x.to)}`),
                fix: `Configure clients with the final URL. ${r.status === 301 || r.status === 302 ? '301/302 turn the POST into a GET in many HTTP stacks, and ' : ''}many MCP clients do not re-send a POST after a redirect.`,
            });
        }
        const challenges = parseWwwAuthenticate(probe.headers.get('www-authenticate'));
        const bearer = bearerChallenge(challenges);
        if (probe.status === 401) {
            d.requiresAuth = true;
            if (!challenges.length) {
                s1.checks.push({
                    status: 'WARN', title: '401 without a WWW-Authenticate header',
                    detail: ['Clients following MCP 2025-11-25 or later fall back to /.well-known/oauth-protected-resource; clients on 2025-06-18 rules stop here.'],
                    fix: 'Send WWW-Authenticate: Bearer resource_metadata="<your protected resource metadata URL>" with every 401.',
                    spec: `${S.v0618} (MUST), ${S.v1125}+ (one of header or well-known), RFC 9728 §5.1`,
                });
                fallbackNeeded = true;
            }
            else if (!bearer) {
                s1.checks.push({
                    status: 'FAIL', title: `The 401 challenge uses ${challenges.map(c => c.scheme).join(', ')}, not Bearer`,
                    fix: 'MCP OAuth uses Bearer tokens: answer with WWW-Authenticate: Bearer resource_metadata="...".',
                    spec: 'RFC 6750 §3, RFC 9728 §5.1',
                });
                fallbackNeeded = true;
            }
            else {
                d.challenge = bearer;
                const rm = bearer.params.resource_metadata;
                if (rm) {
                    const bad = sec('resource_metadata', rm, 'RFC 9728 §5.1');
                    if (bad?.status === 'FAIL') {
                        s1.checks.push(bad);
                        fallbackNeeded = true;
                    }
                    else
                        s1.checks.push({ status: 'PASS', title: `401 with WWW-Authenticate: Bearer resource_metadata="${short(rm)}"`, spec: `${S.v0618}+, RFC 9728 §5.1` });
                    if (bad?.status === 'INFO')
                        s1.checks.push(bad);
                    d.prmUrl = tryUrl(rm) ? new URL(rm).href : undefined;
                }
                else {
                    s1.checks.push({
                        status: 'WARN', title: '401 Bearer challenge has no resource_metadata parameter',
                        detail: ['Clients following MCP 2025-11-25 or later fall back to the well-known URL; 2025-06-18 clients need the parameter.'],
                        fix: 'Add resource_metadata="<your protected resource metadata URL>" to the Bearer challenge.',
                        spec: `${S.v0618} (MUST), ${S.v1125}+, RFC 9728 §5.1`,
                    });
                    fallbackNeeded = true;
                }
                if (bearer.params.scope) {
                    d.challengeScopes = bearer.params.scope.split(/\s+/).filter(Boolean);
                    s1.checks.push({ status: 'INFO', title: `The challenge asks for scope "${bearer.params.scope}"`, spec: `${S.v1125}+ scope selection` });
                }
                if (bearer.params.error) {
                    s1.checks.push({ status: 'INFO', title: `The challenge carries error="${bearer.params.error}" although no token was sent`, detail: ['RFC 6750 §3.1: without a token the server should not send an error code. Harmless for most clients.'] });
                }
            }
        }
        else if (probe.status >= 200 && probe.status < 300) {
            if (probe.isHtml) {
                s1.checks.push({
                    status: 'FAIL', title: `Got an HTML page (${probe.redirects.length ? 'after a redirect' : 'HTTP ' + probe.status}) instead of a 401 or an MCP response`,
                    detail: [`Final URL: ${short(probe.url)}`],
                    fix: 'A login wall or SSO proxy sits in front of the MCP endpoint. Exempt the MCP path and /.well-known/* from it and let the MCP server answer 401 with WWW-Authenticate.',
                });
                stop = true;
            }
            else {
                const valid = validateMcpResponse(probe.json, opts.protocol, 1);
                if (!valid.ok) {
                    s1.checks.push({
                        status: 'FAIL', title: `HTTP ${probe.status} did not return a valid MCP ${probeName} response`,
                        detail: [valid.detail, ...(probe.jsonError ? [`Malformed JSON: ${probe.jsonError}`] : [])],
                        fix: `Return a JSON-RPC 2.0 ${probeName} response with id 1 and the required result fields; this response does not establish whether the endpoint requires authentication.`,
                    });
                }
                else {
                    d.requiresAuth = false;
                    const info = serverInfo(probe.json);
                    s1.checks.push({ status: 'INFO', title: `The server answered ${probeName} without a token (HTTP ${probe.status}${info ? `, ${info}` : ''}): it does not require OAuth for this request` });
                }
                fallbackNeeded = true;
            }
        }
        else if (probe.status === 403) {
            s1.checks.push({
                status: 'FAIL', title: `403 Forbidden without a token${probe.isHtml ? ' (HTML page: often a firewall or bot protection)' : ''}`,
                detail: [jsonRpcError(probe.json) ?? fetchLine(probe)],
                fix: 'Answer requests without a token with 401 and a Bearer challenge. 403 is for valid tokens with too little scope (or a rejected Origin header).',
                spec: `${S.v0618}+ error handling, RFC 6750 §3.1`,
            });
            fallbackNeeded = true;
        }
        else if (probe.status === 404 || probe.status === 405) {
            s1.checks.push({
                status: 'FAIL', title: `HTTP ${probe.status}: this URL does not accept MCP POST requests`,
                detail: [jsonRpcError(probe.json) ?? fetchLine(probe)],
                fix: probe.status === 405
                    ? 'Check the path. A 405 on POST often means an old HTTP+SSE endpoint (/sse); use the Streamable HTTP endpoint (often /mcp).'
                    : 'Check the path (often /mcp). Use the exact MCP endpoint URL from the server docs.',
            });
            stop = true;
        }
        else if (probe.status === 400) {
            s1.checks.push({
                status: 'WARN', title: '400 Bad Request without a token (the server checked the request before authentication)',
                detail: [jsonRpcError(probe.json) ?? fetchLine(probe)],
                fix: `Return 401 before validating the body. If the error is about the protocol version, re-run with --protocol ${opts.protocol === '2026-07-28' ? '2025-11-25' : '2026-07-28'}.`,
            });
            fallbackNeeded = true;
        }
        else {
            s1.checks.push({ status: 'FAIL', title: `Unexpected HTTP ${probe.status}`, detail: [fetchLine(probe), probe.text.slice(0, 200)], fix: probe.status >= 500 ? 'The server errored. Check its logs.' : 'Expected 401 with a Bearer challenge.' });
            fallbackNeeded = true;
        }
    }
    const skipRest = (from, why) => {
        const names = ['', '', 'Protected resource metadata (RFC 9728)', 'Authorization server metadata', 'Client registration', 'Scopes', 'CORS for browser-based clients', 'Transport: TLS, redirects, timeouts, content types', 'Your access token'];
        for (let n = from; n <= 8; n++) {
            if (n === 8 && !opts.token)
                continue;
            steps.push({ n, name: names[n], checks: [{ status: 'SKIP', title: why }] });
        }
    };
    if (stop) {
        skipRest(2, 'Skipped: step 1 failed');
        return { steps, discovery: d, log };
    }
    // ---------------------------------------------------------------- 2. protected resource metadata
    const s2 = { n: 2, name: 'Protected resource metadata (RFC 9728)', checks: [] };
    steps.push(s2);
    const tried = [];
    let prmRes;
    const tryPrm = async (url) => {
        const r = await get(url);
        tried.push(`${short(url)}: ${fetchLine(r)}`);
        return r.status === 200 && isObj(r.json) ? r : undefined;
    };
    if (d.prmUrl) {
        prmRes = await tryPrm(d.prmUrl);
        if (!prmRes) {
            let wk;
            for (const c of prmCandidates(serverUrl))
                if (c !== d.prmUrl && (wk = await tryPrm(c)))
                    break;
            s2.checks.push({
                status: 'FAIL', title: 'The resource_metadata URL from the 401 does not return metadata',
                detail: tried,
                fix: wk ? `Metadata exists at ${short(wk.url)}; point resource_metadata there. Clients use the header URL and do not fall back.` : 'Serve the RFC 9728 JSON document at the URL in resource_metadata.',
                spec: `${S.v0618}+, RFC 9728 §3`,
            });
            if (wk) {
                prmRes = wk;
                d.prmUrl = wk.url;
            }
        }
    }
    else {
        for (const c of prmCandidates(serverUrl))
            if ((prmRes = await tryPrm(c))) {
                d.prmUrl = c;
                break;
            }
        if (prmRes && fallbackNeeded) {
            s2.checks.push({ status: 'PASS', title: `Found by well-known fallback at ${short(d.prmUrl)}`, detail: tried, spec: `${S.v1125}+ (well-known fallback), RFC 9728 §3.1` });
        }
    }
    if (!prmRes) {
        if (d.requiresAuth === false) {
            s2.checks.push({ status: 'INFO', title: 'No protected resource metadata found for this public probe', detail: [...tried, 'Other methods may require authentication; this probe does not establish their access rules.'] });
            skipRest(3, 'Skipped: the server does not require OAuth');
            return { steps, discovery: d, log };
        }
        if (d.requiresAuth === null) {
            s2.checks.push({ status: 'INFO', title: 'Authentication requirement remains unknown', detail: ['The initial response was not a valid MCP response and did not provide authentication evidence.'] });
            skipRest(3, 'Skipped: authentication requirement is unknown');
            return { steps, discovery: d, log };
        }
        if (!s2.checks.some(c => c.status === 'FAIL')) {
            s2.checks.push({
                status: 'FAIL', title: 'No protected resource metadata found', detail: tried,
                fix: `Serve {"resource": "${serverUrl}", "authorization_servers": ["https://<your auth server>"]} at ${prmCandidates(serverUrl)[0]} and reference it from the 401 challenge.`,
                spec: `${S.v0618}+ (MUST), RFC 9728`,
            });
        }
        skipRest(3, 'Skipped: no protected resource metadata');
        return { steps, discovery: d, log };
    }
    if (d.requiresAuth === false) {
        s2.checks.push({ status: 'WARN', title: 'The server publishes OAuth metadata but answered without a token', detail: ['Clients may sign in for nothing, or the server protects only some methods.'], fix: 'If the server needs auth, return 401 for unauthenticated requests.' });
    }
    const prm = prmRes.json;
    d.prm = prm;
    if (!isJsonContentType(prmRes.contentType)) {
        s2.checks.push({ status: 'WARN', title: `Served as "${prmRes.contentType || 'no content type'}" instead of application/json`, fix: 'Send Content-Type: application/json; strict clients reject other types.', spec: 'RFC 9728 §3.2' });
    }
    const resource = prm.resource;
    if (typeof resource !== 'string') {
        s2.checks.push({ status: 'FAIL', title: 'The metadata has no "resource" value', fix: `Add "resource": "${serverUrl}".`, spec: 'RFC 9728 §2 (REQUIRED)' });
    }
    else {
        const m = compareResource(resource, serverUrl);
        const spec = 'RFC 9728 §3.3, ' + S.v0618 + '+';
        if (m === 'identical')
            s2.checks.push({ status: 'PASS', title: `resource matches the server URL: ${short(resource)}`, spec });
        else if (m === 'different')
            s2.checks.push({ status: 'FAIL', title: `resource "${short(resource)}" is not this server (${short(serverUrl)})`, detail: ['Clients MUST NOT use metadata whose resource differs from the URL they connected to.'], fix: `Set "resource" to exactly "${serverUrl}" (one metadata document per MCP endpoint).`, spec });
        else {
            const what = m === 'trailing-slash' ? 'differs only by a trailing slash' : m === 'case' ? 'differs only in letter case or port form' : 'is a parent path of the server URL';
            s2.checks.push({ status: 'WARN', title: `resource "${short(resource)}" ${what}`, detail: ['RFC 9728 §3.3 requires an identical string. Some clients accept this, strict ones reject the metadata.'], fix: `Set "resource" to exactly "${serverUrl}", or configure clients with "${resource}".`, spec });
        }
    }
    const asList = prm.authorization_servers;
    if (!Array.isArray(asList) || asList.length === 0) {
        s2.checks.push({ status: 'FAIL', title: 'authorization_servers is missing or empty', fix: 'List at least one authorization server issuer URL in "authorization_servers".', spec: `${S.v0618}+ (MUST)` });
        skipRest(3, 'Skipped: no authorization server listed');
        return { steps, discovery: d, log };
    }
    const issuer = String(asList[0]);
    const issuerBad = sec('The authorization server URL', issuer, 'RFC 8414 §2');
    const iu = tryUrl(issuer);
    if (issuerBad)
        s2.checks.push(issuerBad);
    if (iu && (iu.search || iu.hash))
        s2.checks.push({ status: 'FAIL', title: `The issuer ${issuer} has a query or fragment`, fix: 'Issuer identifiers must not contain ? or #.', spec: 'RFC 8414 §2' });
    if (!issuerBad || issuerBad.status !== 'FAIL')
        s2.checks.push({ status: 'PASS', title: `authorization_servers lists ${short(issuer)}${asList.length > 1 ? ` (+${asList.length - 1} more; checking the first)` : ''}`, spec: `${S.v0618}+` });
    const prmScopes = prm.scopes_supported;
    if (prmScopes !== undefined && !strArr(prmScopes))
        s2.checks.push({ status: 'WARN', title: 'scopes_supported is not a list of strings', fix: 'Use a JSON array of scope strings.', spec: 'RFC 9728 §2' });
    if (strArr(prmScopes)?.includes('offline_access'))
        s2.checks.push({ status: 'WARN', title: 'scopes_supported includes offline_access', detail: ['Refresh tokens are not a resource requirement; clients add offline_access themselves when the authorization server offers it.'], fix: 'Remove offline_access from the resource metadata scopes_supported.', spec: `${S.v0728} (SHOULD NOT)` });
    const bm = strArr(prm.bearer_methods_supported);
    if (bm && !bm.includes('header'))
        s2.checks.push({ status: 'WARN', title: `bearer_methods_supported is [${bm.join(', ')}] without "header"`, fix: 'MCP clients send tokens only in the Authorization header; include "header".', spec: `${S.v0618}+ token usage` });
    if (issuerBad?.status === 'FAIL' || !iu) {
        skipRest(3, 'Skipped: unusable authorization server URL');
        return { steps, discovery: d, log };
    }
    d.issuer = issuer;
    // ---------------------------------------------------------------- 3. authorization server metadata
    const s3 = { n: 3, name: 'Authorization server metadata', checks: [] };
    steps.push(s3);
    const asTried = [];
    let asRes;
    let asKind = 'oauth';
    for (const c of asMetadataCandidates(issuer)) {
        const r = await get(c.url);
        asTried.push(`${short(c.url)}: ${fetchLine(r)}`);
        if (r.status === 200 && isObj(r.json)) {
            asRes = r;
            asKind = c.kind;
            break;
        }
    }
    if (!asRes) {
        const appended = appendedOauthMetadataUrl(issuer);
        let found;
        if (appended) {
            const r = await get(appended);
            asTried.push(`${short(appended)}: ${fetchLine(r)}`);
            if (r.status === 200 && isObj(r.json))
                found = r;
        }
        s3.checks.push(found
            ? { status: 'FAIL', title: `Metadata is at ${short(appended)}, where clients do not look`, detail: asTried, fix: `For an issuer with a path, RFC 8414 inserts the well-known part before the path: serve it at ${asMetadataCandidates(issuer)[0].url}.`, spec: `RFC 8414 §3.1, ${S.v1125}+ discovery order` }
            : { status: 'FAIL', title: 'No authorization server metadata found', detail: asTried, fix: `Serve RFC 8414 metadata at ${asMetadataCandidates(issuer)[0].url} (or OpenID discovery), with "issuer": "${issuer}".`, spec: `${S.v0618}+ (MUST)` });
        skipRest(4, 'Skipped: no authorization server metadata');
        return { steps, discovery: d, log };
    }
    const meta = asRes.json;
    d.asMeta = meta;
    d.asMetaUrl = asRes.url;
    s3.checks.push({ status: 'PASS', title: `Found ${asKind === 'oauth' ? 'OAuth metadata' : 'OpenID configuration'} at ${short(asRes.url)}`, detail: asTried.length > 1 ? asTried : undefined, spec: asKind === 'oauth' ? 'RFC 8414 §3' : `OpenID Connect Discovery, ${S.v1125}+` });
    if (asKind === 'oidc')
        s3.checks.push({ status: 'WARN', title: 'Only OpenID discovery is served, not /.well-known/oauth-authorization-server', detail: ['Clients that follow MCP 2025-06-18 look only for RFC 8414 metadata.'], fix: `Also serve the same JSON at ${asMetadataCandidates(issuer)[0].url}.`, spec: `${S.v0618} (RFC 8414 only), ${S.v1125}+ (both)` });
    if (asRes.redirects.length)
        s3.checks.push({ status: 'WARN', title: 'The metadata request was redirected', detail: asRes.redirects.map(x => `${x.status} ${short(x.from)} -> ${short(x.to)}`), fix: 'Serve metadata directly at the well-known URL; some clients do not follow redirects there.' });
    if (!isJsonContentType(asRes.contentType))
        s3.checks.push({ status: 'WARN', title: `Served as "${asRes.contentType || 'no content type'}" instead of application/json`, fix: 'Send Content-Type: application/json.', spec: 'RFC 8414 §3.2' });
    if (typeof meta.issuer !== 'string') {
        s3.checks.push({ status: 'FAIL', title: 'The metadata has no "issuer"', fix: `Add "issuer": "${issuer}".`, spec: 'RFC 8414 §2 (REQUIRED)' });
    }
    else if (meta.issuer !== issuer && issuersDifferOnlyByRootSlash(meta.issuer, issuer)) {
        s3.checks.push({
            status: 'PASS', title: 'issuer matches (differs only by the root slash)',
            detail: [`metadata says "${meta.issuer}", resource metadata says "${issuer}": they differ only by the root slash and are the same URL under RFC 3986 section 6.2.3.`],
            spec: 'RFC 8414 §3.3, RFC 3986 §6.2.3',
        });
    }
    else if (meta.issuer !== issuer) {
        const slash = meta.issuer.replace(/\/$/, '') === issuer.replace(/\/$/, '');
        s3.checks.push({
            status: 'FAIL', title: `issuer mismatch: metadata says "${meta.issuer}", resource metadata says "${issuer}"`,
            detail: ['Clients MUST NOT use authorization server metadata whose issuer differs from the URL they built it from (mix-up protection).'],
            fix: slash ? 'Make both strings identical, including the trailing slash.' : `Make "authorization_servers" in the resource metadata list exactly "${meta.issuer}", or fix the issuer.`,
            spec: `RFC 8414 §3.3, ${S.v1125}+ / ${S.v0728} discovery`,
        });
    }
    else {
        s3.checks.push({ status: 'PASS', title: 'issuer matches exactly', spec: 'RFC 8414 §3.3' });
    }
    for (const [key, label] of [['authorization_endpoint', 'authorization_endpoint'], ['token_endpoint', 'token_endpoint']]) {
        const v = meta[key];
        if (typeof v !== 'string') {
            s3.checks.push({ status: 'FAIL', title: `${label} is missing`, fix: `Add "${label}".`, spec: 'RFC 8414 §2' });
            continue;
        }
        const bad = sec(label, v, `${S.v0618}+ communication security`);
        if (bad)
            s3.checks.push(bad);
        if (bad?.status !== 'FAIL')
            s3.checks.push({ status: 'PASS', title: `${label}: ${short(v)}`, spec: schemeVerdict(v) === 'https' ? 'https' : undefined });
    }
    const rts = strArr(meta.response_types_supported);
    if (!rts)
        s3.checks.push({ status: 'WARN', title: 'response_types_supported is missing', fix: 'Add "response_types_supported": ["code"].', spec: 'RFC 8414 §2 (REQUIRED)' });
    else if (!rts.includes('code'))
        s3.checks.push({ status: 'FAIL', title: `response_types_supported is [${rts.join(', ')}] without "code"`, fix: 'MCP uses the authorization code flow: include "code".', spec: 'OAuth 2.1' });
    else
        s3.checks.push({ status: 'PASS', title: 'response type "code" supported' });
    const ccm = strArr(meta.code_challenge_methods_supported);
    if (!ccm) {
        s3.checks.push({ status: 'FAIL', title: 'code_challenge_methods_supported is missing', detail: ['MCP clients must treat this as "no PKCE" and refuse to sign in.'], fix: 'Add "code_challenge_methods_supported": ["S256"].', spec: `${S.v1125}+ (clients MUST refuse), OAuth 2.1 §7.5.2` });
    }
    else if (!ccm.includes('S256')) {
        s3.checks.push({ status: 'FAIL', title: `PKCE methods are [${ccm.join(', ')}] without S256`, fix: 'Support and advertise S256.', spec: `${S.v1125}+ (S256 MUST), OAuth 2.1 §4.1.1` });
    }
    else {
        s3.checks.push({ status: 'PASS', title: 'Metadata advertises PKCE S256 support (not exercised)', spec: `${S.v0618}+ PKCE` });
    }
    const gts = strArr(meta.grant_types_supported);
    if (!gts) {
        s3.checks.push({ status: 'WARN', title: 'grant_types_supported is missing (defaults to authorization_code and implicit, so refresh_token is not advertised)', fix: 'Add "grant_types_supported": ["authorization_code", "refresh_token"].', spec: 'RFC 8414 §2' });
    }
    else {
        if (!gts.includes('authorization_code'))
            s3.checks.push({ status: 'FAIL', title: `grant_types_supported is [${gts.join(', ')}] without authorization_code`, fix: 'Support the authorization_code grant.', spec: 'OAuth 2.1' });
        if (!gts.includes('refresh_token'))
            s3.checks.push({ status: 'WARN', title: 'refresh_token grant not advertised', detail: ['Without refresh tokens, users must sign in again in the browser each time the access token expires.'], fix: 'Issue refresh tokens to public clients (rotated) and add "refresh_token" to grant_types_supported.', spec: `${S.v0728} refresh tokens, OAuth 2.1 §4.3` });
        else
            s3.checks.push({ status: 'PASS', title: 'grant types include authorization_code and refresh_token' });
    }
    const cimd = meta.client_id_metadata_document_supported === true;
    const regEp = typeof meta.registration_endpoint === 'string' ? meta.registration_endpoint : undefined;
    if (cimd)
        s3.checks.push({ status: 'PASS', title: 'Client ID Metadata Documents supported', spec: `${S.v1125}+ (SHOULD)` });
    if (regEp) {
        const bad = sec('registration_endpoint', regEp, 'RFC 7591');
        if (bad)
            s3.checks.push(bad);
        if (bad?.status !== 'FAIL')
            s3.checks.push({ status: 'PASS', title: `Dynamic client registration at ${short(regEp)}`, spec: `RFC 7591; ${S.v0618} SHOULD, ${S.v1125} MAY, deprecated in ${S.v0728}` });
        if (!cimd)
            s3.checks.push({ status: 'INFO', title: 'No client_id_metadata_document_supported: newer clients prefer Client ID Metadata Documents', spec: `${S.v1125}+` });
    }
    if (!cimd && !regEp) {
        s3.checks.push({ status: 'WARN', title: 'No dynamic registration and no Client ID Metadata Documents', detail: ['Clients cannot get a client ID by themselves; users need a pre-registered one.'], fix: 'Offer client_id_metadata_document_supported or a registration_endpoint, or document the client ID and redirect URI users must configure (for example claude mcp add --client-id ... --callback-port ...).', spec: `${S.v1125}+ client registration` });
    }
    const teams = strArr(meta.token_endpoint_auth_methods_supported);
    if (teams && !teams.includes('none') && (cimd || regEp)) {
        s3.checks.push({ status: 'WARN', title: `token_endpoint_auth_methods_supported is [${teams.join(', ')}] without "none"`, detail: ['CLI and desktop MCP clients are public clients without a secret.'], fix: 'Allow "none" (PKCE public clients), or issue secrets at registration.', spec: 'OAuth 2.1 §2.1' });
    }
    if (meta.authorization_response_iss_parameter_supported === true)
        s3.checks.push({ status: 'PASS', title: 'Metadata advertises iss in authorization responses (not exercised)', spec: `RFC 9207, ${S.v0728}` });
    else
        s3.checks.push({ status: 'INFO', title: 'authorization_response_iss_parameter_supported not set', detail: ['MCP 2026-07-28 says authorization servers SHOULD return iss and advertise it.'], spec: `RFC 9207, ${S.v0728}` });
    // ---------------------------------------------------------------- 4. client registration (opt-in)
    const s4 = { n: 4, name: 'Client registration', checks: [] };
    steps.push(s4);
    if (!opts.register) {
        s4.checks.push({ status: 'SKIP', title: regEp ? 'Registration not tested; creating clients is deferred from the public diagnostic CLI' : 'No registration endpoint to test' });
    }
    else if (!regEp) {
        s4.checks.push({ status: 'SKIP', title: 'No registration_endpoint to test' });
    }
    else {
        const reg = await registerClient(regEp, ['http://127.0.0.1:33418/callback'], opts.timeoutMs, log);
        s4.checks.push(...reg.checks);
        if (reg.clientId)
            d.registration = { clientId: reg.clientId, clientSecret: reg.clientSecret, authMethod: reg.authMethod };
    }
    // ---------------------------------------------------------------- 5. scopes
    const s5 = { n: 5, name: 'Scopes', checks: [] };
    steps.push(s5);
    const asScopes = strArr(meta.scopes_supported);
    const prmScopeList = strArr(prmScopes);
    if (d.challengeScopes?.length) {
        d.requestedScopes = d.challengeScopes;
        d.scopeSource = 'the scope in the 401 challenge';
    }
    else if (prmScopeList?.length) {
        d.requestedScopes = prmScopeList;
        d.scopeSource = 'scopes_supported in the resource metadata';
    }
    if (d.requestedScopes) {
        s5.checks.push({ status: 'INFO', title: `Clients will request: ${d.requestedScopes.join(' ')}`, detail: [`From ${d.scopeSource} (rule ${d.scopeSource.includes('challenge') ? 1 : 2} of the scope selection strategy).`], spec: `${S.v1125}+ scope selection` });
    }
    else {
        s5.checks.push({ status: 'INFO', title: 'Clients will send no scope parameter', detail: ['Neither the 401 challenge nor the resource metadata names scopes. If the authorization server requires a scope, sign-in fails with invalid_scope.'], spec: `${S.v1125}+ scope selection` });
    }
    if (d.challengeScopes && prmScopeList && d.challengeScopes.join(' ') !== prmScopeList.join(' ')) {
        s5.checks.push({ status: 'INFO', title: `The challenge scope differs from resource scopes_supported (${prmScopeList.join(' ')})`, detail: ['Allowed by the spec, but clients that ignore the challenge scope will ask for the other set.'] });
    }
    if (asScopes && d.requestedScopes) {
        const missing = d.requestedScopes.filter(s => !asScopes.includes(s));
        if (missing.length) {
            s5.checks.push({ status: 'WARN', title: `Requested scope${missing.length > 1 ? 's' : ''} not in the authorization server's scopes_supported: ${missing.join(' ')}`, detail: [`The authorization server lists: ${asScopes.slice(0, 20).join(' ')}${asScopes.length > 20 ? ' ...' : ''}`, 'A scope mismatch is a common cause of invalid_scope errors at sign-in.'], fix: 'Make the scopes the MCP server asks for match scopes the authorization server issues.' });
        }
        else {
            s5.checks.push({ status: 'PASS', title: 'Requested scopes are all offered by the authorization server' });
        }
    }
    if (asScopes?.includes('offline_access'))
        s5.checks.push({ status: 'INFO', title: 'The authorization server offers offline_access; clients may add it to get a refresh token', spec: `${S.v0728} refresh tokens` });
    s5.checks.push({ status: 'INFO', title: 'In Claude Code, oauth.scopes in the server config replaces these scopes', detail: ['If the server later answers insufficient_scope, add that scope to oauth.scopes and authenticate again (code.claude.com/docs/en/mcp).'] });
    // ---------------------------------------------------------------- 6. CORS (opt-in)
    const s6 = { n: 6, name: 'CORS for browser-based clients', checks: [] };
    steps.push(s6);
    if (!opts.browserClient)
        s6.checks.push({ status: 'SKIP', title: 'Not checked. Add --browser-client if web apps (like the MCP Inspector in a browser) must sign in' });
    else
        s6.checks.push(...await corsChecks(serverUrl, d, opts, log));
    // ---------------------------------------------------------------- 8. token (opt-in); runs before the transport summary so its requests count
    let s8;
    if (opts.token) {
        s8 = { n: 8, name: 'Your access token', checks: await tokenChecks(serverUrl, d, opts, log) };
    }
    // ---------------------------------------------------------------- 7. transport summary
    const s7 = { n: 7, name: 'Transport: TLS, redirects, timeouts, content types', checks: [] };
    steps.push(s7);
    const errs = log.entries.filter(e => e.error);
    const slow = log.entries.filter(e => !e.error && e.ms > 3000);
    const redirected = log.entries.filter(e => e.redirects > 0);
    for (const e of errs)
        s7.checks.push({ status: e.error === 'TIMEOUT' ? 'FAIL' : 'WARN', title: `${e.method} ${short(e.url)}: ${e.error}` });
    if (slow.length)
        s7.checks.push({ status: 'WARN', title: `${slow.length} slow response(s) over 3 s`, detail: slow.map(e => `${e.method} ${short(e.url)}: ${e.ms} ms`), fix: 'Some clients time out sign-in steps after a few seconds.' });
    if (redirected.length)
        s7.checks.push({ status: 'INFO', title: `${redirected.length} request(s) were redirected`, detail: redirected.map(e => `${e.method} ${short(e.url)}`) });
    const hosts = new Set(log.entries.map(e => { try {
        return new URL(e.url).protocol;
    }
    catch {
        return '';
    } }));
    if (!errs.length && !slow.length)
        s7.checks.push({ status: 'PASS', title: `${log.entries.length} requests, no observed TLS errors or timeouts` });
    if (s8)
        steps.push(s8);
    return { steps, discovery: d, log };
}
// ---------------------------------------------------------------- registration
export async function registerClient(regEp, redirectUris, timeoutMs, log) {
    const body = {
        client_name: 'mcp-oauth-doctor test client',
        redirect_uris: redirectUris,
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
        application_type: 'native',
    };
    const r = await request(regEp, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body), timeoutMs }, log);
    const spec = `RFC 7591; application_type per ${S.v0728}`;
    if (r.error)
        return { checks: [{ status: 'FAIL', title: `Registration request failed: ${r.error.code}`, detail: [r.error.message], fix: r.error.fix, spec }] };
    const j = isObj(r.json) ? r.json : {};
    if ((r.status === 201 || r.status === 200) && typeof j.client_id === 'string') {
        const checks = [{ status: 'PASS', title: `Registered a public client: client_id ${j.client_id}`, detail: [`redirect_uris: ${redirectUris.join(', ')}`, 'This created a client on the server. Delete it there if you do not want to keep it.'], spec }];
        if (r.status === 200)
            checks.push({ status: 'INFO', title: 'Registration answered 200; RFC 7591 says 201 Created' });
        if (typeof j.client_secret === 'string')
            checks.push({ status: 'INFO', title: `The server issued a client secret (${fingerprint(j.client_secret)}) although token_endpoint_auth_method "none" was requested` });
        return { checks, clientId: j.client_id, clientSecret: typeof j.client_secret === 'string' ? j.client_secret : undefined, authMethod: typeof j.token_endpoint_auth_method === 'string' ? j.token_endpoint_auth_method : 'none' };
    }
    const err = typeof j.error === 'string' ? j.error : undefined;
    const desc = typeof j.error_description === 'string' ? j.error_description : '';
    const fixes = {
        invalid_redirect_uri: 'Accept loopback redirect URIs (http://127.0.0.1 and http://localhost on any port, RFC 8252 §7.3) for native clients.',
        invalid_client_metadata: 'Accept application_type "native" and token_endpoint_auth_method "none" (public clients with PKCE).',
    };
    return {
        checks: [{
                status: 'FAIL',
                title: `Registration refused: HTTP ${r.status}${err ? ` ${err}` : ''}${desc ? `: ${desc}` : ''}`,
                detail: r.isHtml ? ['The endpoint returned an HTML page.'] : undefined,
                fix: (err && fixes[err]) ?? (r.status === 401 || r.status === 403 ? 'The endpoint wants an initial access token. MCP clients register anonymously, so open registration (with rate limits) or offer Client ID Metadata Documents.' : 'Check the server logs for why the registration was rejected.'),
                spec,
            }],
    };
}
// ---------------------------------------------------------------- CORS
async function corsChecks(serverUrl, d, opts, log) {
    const out = [];
    const origin = opts.origin;
    const allows = (h) => { const a = h.get('access-control-allow-origin'); return a === '*' || a === origin; };
    const list = (h, name) => (h.get(name) ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    const preflight = (url, reqHeaders) => request(url, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': reqHeaders }, timeoutMs: opts.timeoutMs, followRedirects: false }, log);
    const need = ['authorization', 'content-type', 'mcp-protocol-version'];
    const pf = await preflight(serverUrl, need.join(','));
    if (pf.error || !allows(pf.headers)) {
        out.push({ status: 'FAIL', title: `Preflight to the MCP endpoint is not allowed for origin ${origin}`, detail: [fetchLine(pf), `Access-Control-Allow-Origin: ${pf.headers.get('access-control-allow-origin') ?? '(none)'}`], fix: 'Answer OPTIONS with Access-Control-Allow-Origin, -Allow-Methods: POST and -Allow-Headers.', spec: 'Fetch standard (CORS)' });
    }
    else {
        const ah = list(pf.headers, 'access-control-allow-headers');
        const missing = need.filter(h => !ah.includes(h) && !(ah.includes('*') && h !== 'authorization'));
        if (missing.length)
            out.push({ status: 'FAIL', title: `Preflight does not allow header(s): ${missing.join(', ')}`, detail: [`Access-Control-Allow-Headers: ${pf.headers.get('access-control-allow-headers') ?? '(none)'}`, ...(ah.includes('*') ? ['A "*" wildcard does not cover Authorization.'] : [])], fix: `List them explicitly in Access-Control-Allow-Headers: ${need.join(', ')}.` });
        else
            out.push({ status: 'PASS', title: 'Preflight to the MCP endpoint allows POST with Authorization and MCP headers' });
    }
    const { headers, body } = mcpProbe(opts.protocol);
    const post = await request(serverUrl, { method: 'POST', headers: { ...headers, origin }, body, timeoutMs: opts.timeoutMs, followRedirects: false }, log);
    if (!allows(post.headers))
        out.push({ status: 'FAIL', title: 'The 401 response has no matching Access-Control-Allow-Origin', fix: 'Add CORS headers to error responses too, not just successful ones.' });
    else {
        const exp = list(post.headers, 'access-control-expose-headers');
        if (!exp.includes('www-authenticate') && !exp.includes('*'))
            out.push({ status: 'FAIL', title: 'WWW-Authenticate is not exposed to browser scripts', detail: ['A web client cannot read resource_metadata from the 401.'], fix: 'Add Access-Control-Expose-Headers: WWW-Authenticate (and Mcp-Session-Id for 2025 protocol sessions).' });
        else
            out.push({ status: 'PASS', title: 'The 401 exposes WWW-Authenticate to browser scripts' });
    }
    const getWithOrigin = (url) => request(url, { method: 'GET', headers: { origin, accept: 'application/json' }, timeoutMs: opts.timeoutMs, followRedirects: false }, log);
    for (const [label, url] of [['Resource metadata', d.prmUrl], ['Authorization server metadata', d.asMetaUrl]]) {
        if (!url)
            continue;
        const r = await getWithOrigin(url);
        out.push(allows(r.headers) ? { status: 'PASS', title: `${label} allows cross-origin reads` } : { status: 'FAIL', title: `${label} has no Access-Control-Allow-Origin`, fix: 'Serve well-known metadata with Access-Control-Allow-Origin: *.' });
    }
    const tokenEp = typeof d.asMeta?.token_endpoint === 'string' ? d.asMeta.token_endpoint : undefined;
    const regEp = typeof d.asMeta?.registration_endpoint === 'string' ? d.asMeta.registration_endpoint : undefined;
    for (const [label, url] of [['token_endpoint', tokenEp], ['registration_endpoint', regEp]]) {
        if (!url)
            continue;
        const r = await preflight(url, 'content-type');
        out.push(!r.error && allows(r.headers) ? { status: 'PASS', title: `${label} allows cross-origin POST` } : { status: 'FAIL', title: `${label} preflight is not allowed for origin ${origin}`, detail: [fetchLine(r)], fix: `Answer OPTIONS on the ${label} with CORS headers.` });
    }
    return out;
}
// ---------------------------------------------------------------- token
async function tokenChecks(serverUrl, d, opts, log) {
    const out = [];
    const tok = opts.token;
    const now = (opts.now ?? Date.now()) / 1000;
    out.push({ status: 'INFO', title: `Token read from ${tok.source} (${fingerprint(tok.value)}); it is never printed` });
    const jwt = decodeJwt(tok.value);
    const resource = typeof d.prm?.resource === 'string' ? d.prm.resource : serverUrl;
    if (!jwt) {
        out.push({ status: 'INFO', title: 'Opaque (non-JWT) token: claims cannot be read locally; the server test below is what counts' });
    }
    else {
        const c = jwt.claims;
        out.push({ status: 'INFO', title: 'Decoded the JWT without verifying its signature', detail: [`alg ${String(jwt.header.alg ?? '?')}${c.client_id ? `, client_id ${String(c.client_id)}` : ''}`] });
        if (typeof c.exp === 'number') {
            const left = c.exp - now;
            if (left <= 0)
                out.push({ status: 'FAIL', title: `Expired ${formatDuration(-left)} ago (exp ${new Date(c.exp * 1000).toISOString()})`, fix: 'Get a fresh token. If this happens daily, the client is not refreshing: check that refresh tokens are issued (step 3) and that the client stores them.', spec: 'RFC 7519 exp' });
            else if (left < 300)
                out.push({ status: 'WARN', title: `Expires in ${formatDuration(left)}` });
            else
                out.push({ status: 'PASS', title: `Valid for another ${formatDuration(left)}` });
            if (typeof c.iat === 'number')
                out.push({ status: 'INFO', title: `Lifetime ${formatDuration(c.exp - c.iat)} from issue to expiry` });
        }
        else
            out.push({ status: 'INFO', title: 'No exp claim' });
        if (typeof c.nbf === 'number' && c.nbf > now + 60)
            out.push({ status: 'FAIL', title: `Not valid before ${new Date(c.nbf * 1000).toISOString()}`, fix: 'Check the clock on the authorization server or this machine.' });
        if (typeof c.iss === 'string' && d.issuer) {
            if (c.iss === d.issuer || c.iss.replace(/\/$/, '') === d.issuer.replace(/\/$/, ''))
                out.push({ status: 'PASS', title: `Issued by ${c.iss}` });
            else
                out.push({ status: 'FAIL', title: `Issued by ${c.iss}, but the server's authorization server is ${d.issuer}`, fix: 'Clients must only send tokens from the MCP server\'s own authorization server. Sign in again through this server.', spec: `${S.v0618}+ token handling` });
        }
        const auds = audiences(c);
        if (!auds.length)
            out.push({ status: 'WARN', title: 'No aud claim: the server cannot check the token was issued for it', spec: 'RFC 8707, RFC 9068' });
        else {
            const norm = (s) => s.replace(/\/$/, '').toLowerCase();
            const ok = auds.some(a => norm(a) === norm(resource) || norm(a) === norm(serverUrl));
            if (ok)
                out.push({ status: 'PASS', title: `Audience is this server (${auds.join(', ')})`, spec: 'RFC 8707' });
            else
                out.push({ status: 'FAIL', title: `Audience ${auds.join(', ')} is not this server (${resource})`, detail: ['The client probably did not send resource= in the authorization and token requests, or the authorization server ignores it.'], fix: `Clients must send resource=${resource}; the authorization server should put it in aud.`, spec: `RFC 8707, ${S.v0618}+ (MUST)` });
        }
        const have = tokenScopes(c);
        const want = d.requestedScopes;
        if (have && want) {
            const missing = want.filter(s => !have.includes(s));
            if (missing.length)
                out.push({ status: 'WARN', title: `Token lacks scope(s) the server asks for: ${missing.join(' ')}`, detail: [`Token scopes: ${have.join(' ') || '(none)'}`] });
            else
                out.push({ status: 'PASS', title: `Has the requested scopes (${want.join(' ')})` });
        }
    }
    const r = await mcpRequest(serverUrl, opts.protocol, opts.timeoutMs, log, { authorization: `Bearer ${tok.value}` });
    const ch = bearerChallenge(parseWwwAuthenticate(r.headers.get('www-authenticate')));
    if (r.error)
        out.push({ status: 'FAIL', title: `Authenticated request failed: ${r.error.code}`, fix: r.error.fix });
    else if (r.status >= 200 && r.status < 300 && !r.isHtml) {
        const info = serverInfo(r.json);
        out.push({ status: 'PASS', title: `The server accepted the token (HTTP ${r.status}${info ? `, ${info}` : ''})` });
    }
    else if (r.status === 401) {
        out.push({ status: 'FAIL', title: `The server rejected the token: 401${ch?.params.error ? ` ${ch.params.error}` : ''}${ch?.params.error_description ? `: ${ch.params.error_description}` : ''}`, fix: 'The token is expired, for another audience, or from another issuer (see above). Sign in again; if it keeps failing right after sign-in, the server and authorization server disagree about audience or issuer.', spec: `${S.v0618}+ (invalid tokens get 401)` });
    }
    else if (r.status === 403) {
        if (ch?.params.error === 'insufficient_scope') {
            out.push({ status: 'FAIL', title: `insufficient_scope: the server wants scope "${ch.params.scope ?? '?'}"`, detail: ch.params.error_description ? [ch.params.error_description] : undefined, fix: `Re-authorize with the scopes you have plus "${ch.params.scope ?? ''}" (step-up authorization). In Claude Code, add it to oauth.scopes if you pinned scopes, then authenticate again.`, spec: `${S.v1125}+ step-up, RFC 6750 §3.1` });
            if (!ch.params.resource_metadata)
                out.push({ status: 'INFO', title: 'The insufficient_scope challenge has no resource_metadata parameter', spec: `${S.v1125}+ (SHOULD include it)` });
        }
        else
            out.push({ status: 'FAIL', title: `403 Forbidden with a token${ch?.params.error ? ` (${ch.params.error})` : ''}`, detail: [jsonRpcError(r.json) ?? fetchLine(r)], fix: 'The account may lack access. If it is a scope problem, the server should send error="insufficient_scope" with the needed scope.' });
    }
    else {
        out.push({ status: r.status === 400 ? 'WARN' : 'FAIL', title: `HTTP ${r.status} with the token`, detail: [jsonRpcError(r.json) ?? fetchLine(r)], fix: r.status === 400 ? 'Authentication passed, but the server rejected the MCP request itself. Try --protocol with another version.' : 'Check the server logs.' });
    }
    return out;
}
