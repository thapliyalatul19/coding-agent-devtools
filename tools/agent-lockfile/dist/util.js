import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { sep } from 'node:path';
export const VERSION = '0.1.0';
export function sha256(data) {
    return createHash('sha256').update(data).digest('hex');
}
export function readText(path) {
    try {
        return readFileSync(path, 'utf8');
    }
    catch {
        return undefined;
    }
}
/** Reads JSON, tolerating a BOM, comments and trailing commas. Returns undefined when it cannot. */
export function readJson(path) {
    const text = readText(path);
    if (text === undefined)
        return undefined;
    return parseJsonLoose(text);
}
export function parseJsonLoose(text) {
    const t = text.replace(/^\uFEFF/, '');
    try {
        return JSON.parse(t);
    }
    catch {
        try {
            return JSON.parse(stripJsonComments(t).replace(/,(\s*[}\]])/g, '$1'));
        }
        catch {
            return undefined;
        }
    }
}
function stripJsonComments(s) {
    let out = '';
    let inStr = false;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (inStr) {
            out += c;
            if (c === '\\') {
                out += s[++i] ?? '';
                continue;
            }
            if (c === '"')
                inStr = false;
            continue;
        }
        if (c === '"') {
            inStr = true;
            out += c;
            continue;
        }
        if (c === '/' && s[i + 1] === '/') {
            while (i < s.length && s[i] !== '\n')
                i++;
            out += '\n';
            continue;
        }
        if (c === '/' && s[i + 1] === '*') {
            i += 2;
            while (i < s.length && !(s[i] === '*' && s[i + 1] === '/'))
                i++;
            i++;
            continue;
        }
        out += c;
    }
    return out;
}
export function isDir(p) {
    try {
        return statSync(p).isDirectory();
    }
    catch {
        return false;
    }
}
export function isFile(p) {
    try {
        return statSync(p).isFile();
    }
    catch {
        return false;
    }
}
export function isObject(v) {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}
export function toPosix(p) {
    return sep === '\\' ? p.split('\\').join('/') : p;
}
/** Stable JSON: object keys sorted at every level. */
export function stableStringify(v) {
    if (Array.isArray(v))
        return '[' + v.map(stableStringify).join(',') + ']';
    if (isObject(v)) {
        return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
    }
    return JSON.stringify(v ?? null);
}
/** Deep-sorts object keys so JSON.stringify output is stable. */
export function sortKeys(v) {
    if (Array.isArray(v))
        return v.map(sortKeys);
    if (isObject(v)) {
        const out = {};
        for (const k of Object.keys(v).sort())
            if (v[k] !== undefined)
                out[k] = sortKeys(v[k]);
        return out;
    }
    return v;
}
/** Glob for item ids: `*` matches anything (including `:`), `?` one character. */
export function globToRegExp(glob) {
    const re = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    return new RegExp('^' + re + '$');
}
export function matchesAny(id, globs) {
    return !!globs && globs.some(g => globToRegExp(g).test(id));
}
const SECRET_NAME = /(TOKEN|SECRET|PASSW(OR)?D|PASSWD|API[_-]?KEY|ACCESS[_-]?KEY|PRIVATE[_-]?KEY|CREDENTIAL|AUTH|SESSION|COOKIE|BEARER|PAT\b)/i;
export function isSecretName(name) {
    return SECRET_NAME.test(name);
}
/** Masks values that look like secrets in a free-text line. Never returns a full secret. */
export function redact(text) {
    return text
        // key=value / key: value with a secret-looking key
        .replace(/([A-Za-z0-9_.-]*(?:token|secret|passw(?:or)?d|api[_-]?key|access[_-]?key|auth|bearer)[A-Za-z0-9_.-]*["']?\s*[:=]\s*["']?)([^\s"'&,;]{4,})/gi, (_m, k) => k + '***')
        // Authorization: Bearer xxx
        .replace(/(bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1***')
        // URL query values
        .replace(/([?&][A-Za-z0-9_.-]+=)[^&\s"'#]+/g, '$1***')
        // URL userinfo
        .replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+(:[^\s/@]*)?@/gi, '$1***@')
        // long high-entropy tokens
        .replace(/\b(?=[A-Za-z0-9_\-]*\d)(?=[A-Za-z0-9_\-]*[A-Za-z])[A-Za-z0-9_\-]{32,}\b/g, m => m.slice(0, 4) + '***');
}
export function truncate(s, n) {
    return s.length <= n ? s : s.slice(0, n - 1) + '…';
}
export function makeColors(on) {
    const w = (code) => (s) => (on ? `\x1b[${code}m${s}\x1b[0m` : s);
    return { red: w('31'), green: w('32'), yellow: w('33'), cyan: w('36'), magenta: w('35'), dim: w('2'), bold: w('1') };
}
export function daysBetween(a, b) {
    return (b.getTime() - a.getTime()) / 86_400_000;
}
