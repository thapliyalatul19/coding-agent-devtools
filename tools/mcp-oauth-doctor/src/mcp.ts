// Builds the MCP request used to probe a server: a legacy `initialize` (protocol 2025-06-18 /
// 2025-11-25, which most servers speak today) or a 2026-07-28 per-request `tools/list`.
import { request, type HttpResult, type TransportLog } from './http.js';
import { VERSION } from './version.js';
export const PROTOCOLS = ['2025-06-18', '2025-11-25', '2026-07-28'] as const;
export type Protocol = (typeof PROTOCOLS)[number];
function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function mcpProbe(protocol: Protocol): {
    headers: Record<string, string>;
    body: string;
} {
    const clientInfo = { name: 'mcp-oauth-doctor', version: VERSION };
    const headers: Record<string, string> = {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        'mcp-protocol-version': protocol,
    };
    if (protocol === '2026-07-28') {
        headers['mcp-method'] = 'tools/list';
        return {
            headers,
            body: JSON.stringify({
                jsonrpc: '2.0', id: 1, method: 'tools/list',
                params: { _meta: { 'io.modelcontextprotocol/protocolVersion': protocol, 'io.modelcontextprotocol/clientInfo': clientInfo, 'io.modelcontextprotocol/clientCapabilities': {} } },
            }),
        };
    }
    return {
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: protocol, capabilities: {}, clientInfo } }),
    };
}
export function mcpRequest(url: string, protocol: Protocol, timeoutMs: number, log?: TransportLog, extraHeaders: Record<string, string> = {}): Promise<HttpResult> {
    const { headers, body } = mcpProbe(protocol);
    return request(url, { method: 'POST', headers: { ...headers, ...extraHeaders }, body, timeoutMs, sseResponseId: 1 }, log);
}
export type McpResponseValidation = { ok: true; result: Record<string, unknown> } | { ok: false; detail: string };
/** Validates the response shape for the exact JSON-RPC method sent by mcpRequest. */
export function validateMcpResponse(json: unknown, protocol: Protocol, expectedId: string | number = 1): McpResponseValidation {
    if (!json || typeof json !== 'object' || Array.isArray(json))
        return { ok: false, detail: 'The response is not a JSON object.' };
    const message = json as Record<string, unknown>;
    if (message.jsonrpc !== '2.0')
        return { ok: false, detail: `The response is not JSON-RPC 2.0 (jsonrpc=${String(message.jsonrpc ?? 'missing')}).` };
    if (message.id !== expectedId)
        return { ok: false, detail: `The JSON-RPC response id ${String(message.id ?? 'missing')} does not match request id ${String(expectedId)}.` };
    if ('error' in message)
        return { ok: false, detail: jsonRpcError(message) ?? 'The JSON-RPC response contains an error.' };
    if (!message.result || typeof message.result !== 'object' || Array.isArray(message.result))
        return { ok: false, detail: 'The JSON-RPC response has no object result.' };
    const result = message.result as Record<string, unknown>;
    if (protocol === '2026-07-28') {
        if (typeof result.protocolVersion === 'string' && !PROTOCOLS.includes(result.protocolVersion as Protocol))
            return { ok: false, detail: `The response protocolVersion ${result.protocolVersion} is not a supported MCP protocol version.` };
        if (!Array.isArray(result.tools))
            return { ok: false, detail: 'The tools/list result has no tools array.' };
        if (!result.tools.every(tool => isRecord(tool) && typeof tool.name === 'string' && tool.name.length > 0 && isRecord(tool.inputSchema)))
            return { ok: false, detail: 'The tools/list result contains an invalid tool definition.' };
        return { ok: true, result };
    }
    if (typeof result.protocolVersion !== 'string')
        return { ok: false, detail: 'The initialize result has no protocolVersion.' };
    if (!PROTOCOLS.includes(result.protocolVersion as Protocol))
        return { ok: false, detail: `The initialize result protocolVersion ${result.protocolVersion} is not a supported MCP protocol version.` };
    if (!result.capabilities || typeof result.capabilities !== 'object' || Array.isArray(result.capabilities))
        return { ok: false, detail: 'The initialize result has no capabilities object.' };
    if (!result.serverInfo || typeof result.serverInfo !== 'object' || Array.isArray(result.serverInfo))
        return { ok: false, detail: 'The initialize result has no serverInfo object.' };
    const info = result.serverInfo as Record<string, unknown>;
    if (typeof info.name !== 'string' || !info.name || typeof info.version !== 'string' || !info.version)
        return { ok: false, detail: 'The initialize result serverInfo needs non-empty name and version strings.' };
    return { ok: true, result };
}
/** Server name and protocol from an initialize result, if the response is one. */
export function serverInfo(json: unknown): string | undefined {
    const r = (json as {
        result?: {
            serverInfo?: {
                name?: string;
                version?: string;
            };
            protocolVersion?: string;
        };
    })?.result;
    if (!r?.serverInfo?.name)
        return undefined;
    return `${r.serverInfo.name}${r.serverInfo.version ? ' ' + r.serverInfo.version : ''}${r.protocolVersion ? `, protocol ${r.protocolVersion}` : ''}`;
}
export function jsonRpcError(json: unknown): string | undefined {
    const e = (json as {
        error?: {
            code?: number;
            message?: string;
        };
    })?.error;
    return e ? `JSON-RPC error ${e.code ?? '?'}: ${e.message ?? ''}`.trim() : undefined;
}
