import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { runCheck } from './doctor.js';
import { PROTOCOLS, type Protocol } from './mcp.js';
import { finish, renderHuman, renderShareable, SPEC_VERSIONS, type Report } from './report.js';
import { tryUrl, redactUrl, redactUrlText, credentialQuery } from './urls.js';
import { VERSION } from './version.js';
const HELP = `mcp-oauth-doctor ${VERSION}
Inspect public MCP OAuth discovery and metadata, and name the failing step.

Installed plugin: /mcp-oauth-doctor:mcp-auth-check

Usage
  mcp-oauth-doctor check <server-url>  Read-only diagnostic (default command)

Options
  --protocol <version>     Probe protocol (default 2025-11-25)
  --browser-client         Also inspect CORS for browser clients
  --origin <url>           Origin for CORS checks (default https://client.example)
  --timeout <sec>          Positive per-request timeout (default: 15 seconds)
  --json                   Machine-readable report
  --share                  Copyable sanitized report: failed steps and differing paths, no query values
  --strict                 Exit 2 for warnings without failures
  --no-color, --color      Human output color
  --help, --version

Exit 0: no observed failure; exit 1: diagnostic failure; exit 2: strict warnings;
exit 3: invalid usage or internal error. Metadata declarations do not prove sign-in.
Supported spec references: ${SPEC_VERSIONS.join(', ')}.
Login, registration, cached-client inspection and credential/token input are deferred.
Requests use only the supplied URL and metadata endpoints it names; no account access.`;
interface Opts {
    cmd: 'check';
    url: string;
    json: boolean;
    share?: boolean;
    color: boolean;
    timeoutMs: number;
    strict: boolean;
    browserClient: boolean;
    origin: string;
    protocol: Protocol;
}
class UsageError extends Error {
}
export function parseArgs(argv: string[], env: NodeJS.ProcessEnv = process.env): Opts | 'help' | 'version' {
    const o: Opts = { cmd: 'check', url: '', json: false, color: !env.NO_COLOR && !!process.stdout.isTTY, timeoutMs: 15000, strict: false, browserClient: false, origin: 'https://client.example', protocol: '2025-11-25' };
    const positional: string[] = [];
    const value = (i: number, name: string) => { const v = argv[i]; if (v === undefined || v.startsWith('--'))
        throw new UsageError(`${name} needs a value`); return v; };
    const deferred = new Set(['--register', '--token', '--open', '--test-refresh', '--login-timeout', '--port', '--client-id', '--client-secret-env', '--client-metadata-url', '--scope', '--save', '--cwd', '--home', '--redirect-host']);
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (deferred.has(a))
            throw new UsageError(`${a} is deferred; this release checks public discovery without credentials`);
        switch (a) {
            case '-h':
            case '--help': return 'help';
            case '-v':
            case '--version': return 'version';
            case '--json':
                o.json = true;
                break;
            case '--share': o.share = true; break;
            case '--no-color':
                o.color = false;
                break;
            case '--color':
                o.color = true;
                break;
            case '--strict':
                o.strict = true;
                break;
            case '--browser-client':
                o.browserClient = true;
                break;
            case '--origin':
                o.origin = value(++i, a);
                break;
            case '--timeout': {
                const n = Number(value(++i, a));
                if (!Number.isFinite(n) || n <= 0 || n * 1000 > 2147483647)
                    throw new UsageError('--timeout must be a positive number of seconds within timer limits');
                o.timeoutMs = Math.ceil(n * 1000);
                break;
            }
            case '--protocol': {
                const p = value(++i, a);
                if (!(PROTOCOLS as readonly string[]).includes(p))
                    throw new UsageError(`--protocol must be one of ${PROTOCOLS.join(', ')}`);
                o.protocol = p as Protocol;
                break;
            }
            case '--client-secret': throw new UsageError('Secrets are not taken on the command line. Credential operations are deferred.');
            default:
                if (a.startsWith('-'))
                    throw new UsageError(`Unknown option ${a}`);
                positional.push(a);
        }
    }
    if (positional[0] === 'login' || positional[0] === 'clients')
        throw new UsageError(`${positional[0]} is deferred; use check <server-url>`);
    if (positional[0] === 'check')
        positional.shift();
    o.url = positional.shift() ?? '';
    if (positional.length)
        throw new UsageError(`Unexpected argument ${positional[0]}`);
    if (!o.url)
        throw new UsageError('check needs a server URL');
    if (o.share && o.json) throw new UsageError('Choose --share for sanitized text or --json for the full machine-readable report, not both');
    const u = tryUrl(o.url);
    if (!u)
        throw new UsageError('Not an http(s) URL. Use the public server address, for example https://mcp.example.com/mcp.');
    if (u.username || u.password)
        throw new UsageError('Server URLs must not contain embedded credentials');
    if (credentialQuery(u)) throw new UsageError('URL query or fragment appears to contain a credential; no request sent. Get the public server address from its connection documentation. Example: https://mcp.example.com/mcp');
    return o;
}
/** Reads a token from a file or an environment variable. Refuses things that look like a token itself. */
export function readToken(spec: string, env: NodeJS.ProcessEnv, cwd: string): {
    value: string;
    source: string;
} {
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(spec) && env[spec])
        return { value: env[spec]!.trim(), source: `environment variable ${spec}` };
    const path = resolve(cwd, spec);
    if (existsSync(path) && statSync(path).isFile()) {
        const text = readFileSync(path, 'utf8').trim();
        if (text.startsWith('{')) {
            try {
                const j = JSON.parse(text) as Record<string, unknown>;
                const t = j.access_token ?? j.accessToken;
                if (typeof t === 'string' && t)
                    return { value: t, source: `file ${spec} (access_token)` };
            }
            catch { /* fall through: use the raw text */ }
            throw new UsageError(`${spec} is JSON without an access_token field`);
        }
        if (!text)
            throw new UsageError(`${spec} is empty`);
        return { value: text.split(/\r?\n/)[0].replace(/^Bearer\s+/i, ''), source: `file ${spec}` };
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(spec))
        throw new UsageError(`Environment variable ${spec} is not set, and there is no file named ${spec}`);
    throw new UsageError('--token takes a file path or an environment variable name, not the token itself (command lines end up in shell history and process lists)');
}
function emit(report: Report, o: Opts, heading: string[]): void {
    // Sanitize every string at the output boundary, preserving JSON keys and result codes.
    report = JSON.parse(JSON.stringify(report, (_key, value) => typeof value === 'string' ? redactUrlText(value) : value));
    if (o.json)
        process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    else if (o.share) process.stdout.write(renderShareable(report));
    else
        process.stdout.write(renderHuman(report, o.color, heading));
}
export async function main(argv: string[]): Promise<number> {
    let o: Opts;
    try {
        const p = parseArgs(argv);
        if (p === 'help') {
            process.stdout.write(HELP + '\n');
            return 0;
        }
        if (p === 'version') {
            process.stdout.write(VERSION + '\n');
            return 0;
        }
        o = p;
    }
    catch (e) {
        if (e instanceof UsageError) {
            process.stderr.write(`mcp-oauth-doctor: ${redactUrlText(e.message)}\nRun with --help for usage.\n`);
            return 3;
        }
        throw e;
    }
    const heading = [`MCP OAuth Doctor ${VERSION}: check ${redactUrl(o.url)}`, `Public discovery only; probe protocol ${o.protocol}; references ${SPEC_VERSIONS.join(', ')}`];
    if (!o.json && process.stderr.isTTY)
        process.stderr.write(`${heading.join('\n')}\nChecking public metadata...\n`);
    try {
        const r = await runCheck(o.url, { timeoutMs: o.timeoutMs, protocol: o.protocol, register: false, browserClient: o.browserClient, origin: o.origin });
        const report = finish('check', redactUrl(o.url), VERSION, r.steps, o.strict, { probeProtocol: o.protocol, discovered: { resourceMetadata: r.discovery.prmUrl, issuer: r.discovery.issuer, authorizationServerMetadata: r.discovery.asMetaUrl, requestedScopes: r.discovery.requestedScopes, requiresAuth: r.discovery.requiresAuth }, requests: r.log.entries.length });
        emit(report, o, heading);
        return report.exitCode;
    }
    catch (e) {
        process.stderr.write(`mcp-oauth-doctor: ${redactUrlText((e as Error).message)}\n`);
        return 3;
    }
}
