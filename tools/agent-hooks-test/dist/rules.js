import { posix, win32 } from 'node:path';
export const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
export const READ_TOOLS = new Set(['Read', 'Glob', 'Grep', 'LS', 'NotebookRead']);
const PRIMARY_FIELDS = new Set(['command', 'file_path', 'path', 'url', 'notebook_path']);
export function parseRule(rule, kind) {
    const m = /^([^()]+?)(?:\((.*)\))?$/s.exec(rule.trim());
    if (!m)
        return { tool: rule, ignored: 'not in Tool or Tool(specifier) form' };
    const tool = m[1].trim();
    const spec = m[2];
    if (tool.startsWith('mcp__') && spec !== undefined)
        return { tool, spec, ignored: 'MCP rules with parentheses are skipped; use mcp__server__tool' };
    if (tool.includes('*')) {
        if (kind === 'allow' && !/^mcp__[^*]+__/.test(tool))
            return { tool, spec, ignored: 'allow rules accept tool-name globs only after mcp__<server>__' };
    }
    if (spec !== undefined && tool !== 'Bash' && tool !== 'WebFetch' && !READ_TOOLS.has(tool) && !EDIT_TOOLS.has(tool)) {
        const pm = /^([A-Za-z_][A-Za-z0-9_]*):(.*)$/.exec(spec);
        if (pm) {
            if (kind === 'allow')
                return { tool, spec, ignored: 'parameter rules work only in deny and ask lists' };
            if (PRIMARY_FIELDS.has(pm[1]))
                return { tool, spec, ignored: `parameter rules can't use the primary field "${pm[1]}"` };
        }
    }
    if (spec !== undefined && (tool === 'Bash' || READ_TOOLS.has(tool) || EDIT_TOOLS.has(tool))) {
        const pm = /^([A-Za-z_][A-Za-z0-9_]*):(.*)$/.exec(spec);
        if (pm && PRIMARY_FIELDS.has(pm[1]))
            return { tool, spec, ignored: `parameter rules can't use the primary field "${pm[1]}"` };
    }
    if (spec !== undefined && (tool === 'Write' || tool === 'Glob' || tool === 'Grep')) {
        return { tool, spec, ignored: `${tool}(path) rules never match; use ${tool === 'Write' ? 'Edit' : 'Read'}(path)` };
    }
    return { tool, spec: spec === '*' && tool === 'Bash' ? undefined : spec };
}
// ---------- Bash ----------
export function bashSpecToRegex(spec) {
    let s = spec.trim().replace(/\s+/g, ' ');
    if (s.endsWith(':*'))
        s = s.slice(0, -2) + ' *';
    const stars = (s.match(/\*/g) ?? []).length;
    if (s.endsWith(' *') && stars === 1) {
        return new RegExp('^' + esc(s.slice(0, -2)) + '(?: .*)?$', 's');
    }
    return new RegExp('^' + s.split('*').map(esc).join('.*') + '$', 's');
}
export function matchBash(spec, sub) {
    if (spec === undefined)
        return true;
    return bashSpecToRegex(spec).test(sub.replace(/\s+/g, ' ').trim());
}
/** True when `*` comes before the first subcommand word, which Claude Code warns about. */
export function wildcardBeforeSubcommand(spec) {
    const s = spec.trim();
    const i = s.indexOf('*');
    if (i < 0)
        return false;
    const rest = s.slice(i + 1).trim();
    return i < s.length - 1 && /[A-Za-z]/.test(rest) && !s.endsWith(':*');
}
// ---------- Paths (gitignore-like) ----------
export function globToRegex(glob) {
    let out = '';
    for (let i = 0; i < glob.length; i++) {
        const c = glob[i];
        if (c === '*') {
            if (glob[i + 1] === '*') {
                i++;
                if (glob[i + 1] === '/') {
                    i++;
                    out += '(?:.*/)?';
                }
                else
                    out += '.*';
            }
            else
                out += '[^/]*';
        }
        else if (c === '?')
            out += '[^/]';
        else
            out += esc(c);
    }
    return out;
}
export function normalizePath(p) {
    return p.replace(/\\/g, '/').replace(/\/+/g, '/');
}
/**
 * Does a Read/Edit rule specifier match a file path?
 * Windows (measured on Claude Code 2.1.295 with live hook runs): "//c/Work/**" and "C:/Work/**" are absolute
 * paths, case is ignored ("//c/work/**" matched C:\Work\...), and a backslash in the pattern is not a
 * folder separator ("src\**" did not match src\a.txt). The file path itself may use either separator.
 */
export function matchPath(spec, filePath, ctx) {
    const win = (ctx.platform ?? process.platform) === 'win32';
    const P = win ? win32 : posix;
    const pattern = spec.trim();
    if (pattern.startsWith('!'))
        return false;
    const target = normalizePath(P.resolve(ctx.cwd, filePath));
    // resolve() the folders too, so a POSIX-style cwd such as /p gets the same drive letter as the target on Windows
    const under = (dir, rest) => normalizePath(P.resolve(dir)).replace(/\/$/, '') + '/' + rest;
    let anchored;
    let anyDepth = false;
    if (pattern.startsWith('//')) {
        anchored = pattern.slice(1);
        if (win)
            anchored = anchored.replace(/^\/([A-Za-z])(?=\/|$)/, '$1:');
    }
    else if (win && /^[A-Za-z]:\//.test(pattern))
        anchored = pattern;
    else if (pattern.startsWith('~/'))
        anchored = under(ctx.home, pattern.slice(2));
    else if (pattern === '~')
        anchored = normalizePath(P.resolve(ctx.home));
    else if (pattern.startsWith('/'))
        anchored = under(ctx.base, pattern.slice(1));
    else if (pattern.startsWith('./'))
        anchored = under(ctx.cwd, pattern.slice(2));
    else if (!pattern.replace(/\/$/, '').includes('/')) {
        anchored = pattern;
        anyDepth = true;
    }
    else {
        anchored = under(ctx.cwd, pattern);
        if (ctx.kind !== 'allow')
            anyDepth = true;
    }
    anchored = anchored.replace(/\/+/g, '/');
    const dirOnly = anchored.endsWith('/');
    if (dirOnly)
        anchored = anchored.slice(0, -1);
    let re;
    if (anyDepth && !P.isAbsolute(anchored) && !/^[A-Za-z]:/.test(anchored))
        re = '(?:^|.*/)' + globToRegex(anchored);
    else if (anyDepth) {
        // relative pattern with a slash in deny/ask: match at cwd or at any depth below it
        const rel = pattern.replace(/^\.\//, '').replace(/\/+/g, '/');
        re = '(?:^' + globToRegex(anchored) + '|.*/' + globToRegex(rel.replace(/\/$/, '')) + ')';
    }
    else
        re = '^' + globToRegex(anchored);
    // a pattern that names a directory also covers everything inside it
    return new RegExp(re + '(?:/.*)?$', win ? 'si' : 's').test(target);
}
// ---------- WebFetch ----------
export function matchWebFetch(spec, url) {
    const m = /^domain:(.+)$/.exec(spec.trim());
    if (!m)
        return false;
    let host;
    try {
        host = new URL(url).hostname.toLowerCase();
    }
    catch {
        return false;
    }
    const d = m[1].toLowerCase();
    if (d.startsWith('*.'))
        return host.endsWith(d.slice(1));
    return host === d;
}
// ---------- MCP ----------
export function matchToolName(ruleTool, toolName) {
    if (ruleTool === toolName)
        return true;
    if (ruleTool.includes('*'))
        return new RegExp('^' + ruleTool.split('*').map(esc).join('.*') + '$').test(toolName);
    // `mcp__server` matches every tool of that server
    if (ruleTool.startsWith('mcp__') && !ruleTool.slice(5).includes('__'))
        return toolName.startsWith(ruleTool + '__');
    if (ruleTool === 'Agent' && toolName === 'Task')
        return true;
    if (ruleTool === 'Task' && toolName === 'Agent')
        return true;
    return false;
}
export function esc(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
