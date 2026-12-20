// Small fetch wrapper: timeouts, manual redirects (so every hop is visible), content-type checks
// and plain-language network errors. Uses Node's built-in fetch (Node 22+).
export interface HttpResult {
    url: string; // final URL after redirects
    status: number; // 0 when the request failed
    headers: Headers;
    contentType: string;
    text: string;
    json?: unknown;
    jsonError?: string;
    isHtml: boolean;
    redirects: {
        from: string;
        to: string;
        status: number;
    }[];
    ms: number;
    error?: NetError;
}
export interface NetError {
    code: string;
    message: string;
    fix: string;
}
export interface HttpOptions {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    timeoutMs: number;
    followRedirects?: boolean; // default true (max 5 hops)
    sseResponseId?: string | number;
}
export interface TransportLog {
    entries: {
        method: string;
        url: string;
        status: number;
        ms: number;
        redirects: number;
        contentType: string;
        error?: string;
    }[];
}
export function newLog(): TransportLog {
    return { entries: [] };
}
const UA = 'mcp-oauth-doctor (+https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/mcp-oauth-doctor)';
export async function request(url: string, opts: HttpOptions, log?: TransportLog): Promise<HttpResult> {
    const start = Date.now();
    const redirects: HttpResult['redirects'] = [];
    let current = url;
    let method = opts.method ?? 'GET';
    let body = opts.body;
    const follow = opts.followRedirects !== false;
    for (let hop = 0; hop < 6; hop++) {
        let res: Response;
        try {
            res = await fetch(current, {
                method,
                headers: { 'user-agent': UA, ...(opts.headers ?? {}) },
                body: method === 'GET' || method === 'HEAD' ? undefined : body,
                redirect: 'manual',
                signal: AbortSignal.timeout(opts.timeoutMs),
            });
        }
        catch (e) {
            const error = describeNetError(e, opts.timeoutMs);
            const r: HttpResult = { url: current, status: 0, headers: new Headers(), contentType: '', text: '', isHtml: false, redirects, ms: Date.now() - start, error };
            log?.entries.push({ method, url: current, status: 0, ms: r.ms, redirects: redirects.length, contentType: '', error: error.code });
            return r;
        }
        const location = res.headers.get('location');
        if (follow && res.status >= 300 && res.status < 400 && location) {
            await res.body?.cancel().catch(() => undefined);
            if (hop === 5)
                break;
            const next = new URL(location, current).href;
            redirects.push({ from: current, to: next, status: res.status });
            if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
                method = 'GET';
                body = undefined;
            }
            current = next;
            continue;
        }
        let text = '';
        try {
            text = await readCapped(res, 1000000, opts.sseResponseId);
        }
        catch (e) {
            const error = describeNetError(e, opts.timeoutMs);
            const r: HttpResult = { url: current, status: res.status, headers: res.headers, contentType: res.headers.get('content-type') ?? '', text: '', isHtml: false, redirects, ms: Date.now() - start, error };
            log?.entries.push({ method, url: current, status: res.status, ms: r.ms, redirects: redirects.length, contentType: r.contentType, error: error.code });
            return r;
        }
        const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
        const r: HttpResult = {
            url: current,
            status: res.status,
            headers: res.headers,
            contentType,
            text,
            isHtml: contentType.includes('text/html') || /^\s*(<!doctype html|<html)/i.test(text),
            redirects,
            ms: Date.now() - start,
        };
        const trimmed = text.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
                r.json = JSON.parse(trimmed);
            }
            catch (e) {
                r.jsonError = (e as Error).message;
            }
        }
        else if (contentType.includes('text/event-stream')) {
            const data = sseJson(text, opts.sseResponseId);
            if (data !== undefined)
                r.json = data;
        }
        log?.entries.push({ method, url: current, status: r.status, ms: r.ms, redirects: redirects.length, contentType });
        return r;
    }
    const error: NetError = { code: 'TOO_MANY_REDIRECTS', message: 'More than 5 redirects', fix: 'Fix the redirect loop; clients give up long before this.' };
    const r = { url: current, status: 0, headers: new Headers(), contentType: '', text: '', isHtml: false, redirects, ms: Date.now() - start, error };
    log?.entries.push({ method, url: current, status: 0, ms: r.ms, redirects: redirects.length, contentType: '', error: error.code });
    return r;
}
async function readCapped(res: Response, max: number, responseId?: string | number): Promise<string> {
    if (!res.body)
        return '';
    const reader = res.body.getReader(), decoder = new TextDecoder();
    const streaming = (res.headers.get('content-type') ?? '').toLowerCase().includes('text/event-stream');
    let bytes = 0, text = '';
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done)
                return text + decoder.decode();
            bytes += value.byteLength;
            if (bytes > max)
                throw new Error(`Response exceeds the ${max}-byte diagnostic limit`, { cause: { code: 'RESPONSE_TOO_LARGE' } });
            text += decoder.decode(value, { stream: true });
            if (streaming) {
                // Only complete events can satisfy the request. Notifications and other IDs
                // must not end an MCP probe before its matching JSON-RPC response arrives.
                const blocks = text.split(/\r?\n\r?\n/);
                blocks.pop();
                if (sseJson(blocks.join('\n\n'), responseId) !== undefined)
                    return text;
            }
        }
    }
    finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
    }
}
/** First JSON-RPC message in an SSE body (data: lines of the first event that parses). */
export function sseJson(text: string, responseId?: string | number): unknown {
    for (const block of text.split(/\r?\n\r?\n/)) {
        const data = block.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
        if (!data)
            continue;
        try {
            const parsed = JSON.parse(data);
            if (responseId !== undefined && (!parsed || parsed.id !== responseId || (!('result' in parsed) && !('error' in parsed))))
                continue;
            return parsed;
        }
        catch { /* keep looking */ }
    }
    return undefined;
}
export function isJsonContentType(ct: string): boolean {
    return /application\/([a-z0-9.+-]*\+)?json/.test(ct);
}
export function describeNetError(e: unknown, timeoutMs: number): NetError {
    const err = e as {
        name?: string;
        message?: string;
        cause?: {
            code?: string;
            message?: string;
        };
    };
    const code = err?.cause?.code ?? (err?.name === 'TimeoutError' || err?.name === 'AbortError' ? 'TIMEOUT' : err?.name ?? 'ERROR');
    const message = err?.cause?.message ?? err?.message ?? String(e);
    const fixes: Record<string, string> = {
        TIMEOUT: `No answer within ${timeoutMs / 1000}s. Check the URL and that the server is up; raise --timeout for slow servers.`,
        RESPONSE_TOO_LARGE: 'The response exceeded the 1 MB diagnostic limit. Check the endpoint and response size; no truncated JSON was treated as metadata.',
        ENOTFOUND: 'The host name does not resolve. Check for a typo in the URL, or VPN/DNS if it is an internal host.',
        EAI_AGAIN: 'DNS lookup failed temporarily. Check your network or VPN.',
        ECONNREFUSED: 'Nothing is listening on that host and port. Check the port and that the server is running.',
        ECONNRESET: 'The connection was cut. A proxy or firewall may be blocking it.',
        CERT_HAS_EXPIRED: 'The TLS certificate has expired. Renew it; every client will refuse this server.',
        DEPTH_ZERO_SELF_SIGNED_CERT: 'Self-signed TLS certificate. Use a certificate from a public CA; MCP clients will not trust this one.',
        SELF_SIGNED_CERT_IN_CHAIN: 'The certificate chain contains a self-signed certificate (often a corporate proxy). Clients that do not trust that CA will fail; set NODE_EXTRA_CA_CERTS for Node-based clients.',
        UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'The server does not send its intermediate certificates. Serve the full chain.',
        UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'The certificate issuer is not trusted here (missing intermediate or private CA). Serve the full chain or set NODE_EXTRA_CA_CERTS.',
        ERR_TLS_CERT_ALTNAME_INVALID: 'The certificate does not cover this host name. Use a certificate for the exact host in the URL.',
        UND_ERR_HEADERS_TIMEOUT: 'The server accepted the connection but sent no headers in time.',
        UND_ERR_SOCKET: 'The socket closed unexpectedly. A proxy may be interfering.',
    };
    return { code, message, fix: fixes[code] ?? 'Check the URL, your network and any proxy between you and the server.' };
}
