/**
 * A small, tolerant TOML reader: enough for Codex config.toml (tables, dotted keys, strings, numbers,
 * booleans, arrays, inline tables, arrays of tables). Lines it cannot parse are skipped, not fatal.
 */
export function parseToml(text) {
    const root = {};
    let current = root;
    const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    let i = 0;
    const skipWs = () => { while (i < src.length && (src[i] === ' ' || src[i] === '\t'))
        i++; };
    const skipWsNl = () => {
        for (;;) {
            while (i < src.length && /[ \t\n]/.test(src[i]))
                i++;
            if (src[i] === '#') {
                while (i < src.length && src[i] !== '\n')
                    i++;
                continue;
            }
            break;
        }
    };
    const toEol = () => { while (i < src.length && src[i] !== '\n')
        i++; };
    const parseKeyPart = () => {
        skipWs();
        if (src[i] === '"' || src[i] === "'")
            return parseString();
        const m = /^[A-Za-z0-9_-]+/.exec(src.slice(i));
        if (!m)
            throw new Error('bad key');
        i += m[0].length;
        return m[0];
    };
    const parseKey = () => {
        const parts = [parseKeyPart()];
        skipWs();
        while (src[i] === '.') {
            i++;
            parts.push(parseKeyPart());
            skipWs();
        }
        return parts;
    };
    function parseString() {
        const q = src[i];
        const triple = src.startsWith(q.repeat(3), i);
        if (triple) {
            i += 3;
            if (src[i] === '\n')
                i++;
            let out = '';
            while (i < src.length && !src.startsWith(q.repeat(3), i)) {
                if (q === '"' && src[i] === '\\') {
                    out += unescape();
                    continue;
                }
                out += src[i++];
            }
            i += 3;
            return out;
        }
        i++;
        let out = '';
        while (i < src.length && src[i] !== q) {
            if (src[i] === '\n')
                throw new Error('unterminated string');
            if (q === '"' && src[i] === '\\') {
                out += unescape();
                continue;
            }
            out += src[i++];
        }
        i++;
        return out;
    }
    function unescape() {
        const c = src[i + 1];
        i += 2;
        const map = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', b: '\b', f: '\f' };
        if (c in map)
            return map[c];
        if (c === 'u' || c === 'U') {
            const len = c === 'u' ? 4 : 8;
            const hex = src.slice(i, i + len);
            i += len;
            return String.fromCodePoint(parseInt(hex, 16) || 0xfffd);
        }
        if (c === '\n') {
            while (/[ \t\n]/.test(src[i] ?? ''))
                i++;
            return '';
        }
        return c ?? '';
    }
    function parseValue() {
        skipWs();
        const c = src[i];
        if (c === '"' || c === "'")
            return parseString();
        if (c === '[') {
            i++;
            const arr = [];
            for (;;) {
                skipWsNl();
                if (src[i] === ']') {
                    i++;
                    return arr;
                }
                arr.push(parseValue());
                skipWsNl();
                if (src[i] === ',') {
                    i++;
                    continue;
                }
                if (src[i] === ']') {
                    i++;
                    return arr;
                }
                throw new Error('bad array');
            }
        }
        if (c === '{') {
            i++;
            const obj = {};
            skipWs();
            if (src[i] === '}') {
                i++;
                return obj;
            }
            for (;;) {
                const key = parseKey();
                skipWs();
                if (src[i] !== '=')
                    throw new Error('bad inline table');
                i++;
                setPath(obj, key, parseValue());
                skipWs();
                if (src[i] === ',') {
                    i++;
                    skipWs();
                    continue;
                }
                if (src[i] === '}') {
                    i++;
                    return obj;
                }
                throw new Error('bad inline table');
            }
        }
        const m = /^[^\s,\]}#]+/.exec(src.slice(i));
        if (!m)
            throw new Error('bad value');
        i += m[0].length;
        const raw = m[0];
        if (raw === 'true')
            return true;
        if (raw === 'false')
            return false;
        const num = raw.replace(/_/g, '');
        if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(num))
            return Number(num);
        if (/^0x[0-9a-fA-F]+$/.test(num))
            return parseInt(num, 16);
        return raw; // dates and anything else stay as text
    }
    function setPath(obj, path, value) {
        let o = obj;
        for (const p of path.slice(0, -1)) {
            if (typeof o[p] !== 'object' || o[p] === null || Array.isArray(o[p]))
                o[p] = {};
            o = o[p];
        }
        o[path[path.length - 1]] = value;
    }
    function tableAt(path, arrayTable) {
        let o = root;
        path.forEach((p, idx) => {
            const last = idx === path.length - 1;
            if (last && arrayTable) {
                if (!Array.isArray(o[p]))
                    o[p] = [];
                const t = {};
                o[p].push(t);
                o = t;
                return;
            }
            if (Array.isArray(o[p])) {
                o = o[p][o[p].length - 1];
                return;
            }
            if (typeof o[p] !== 'object' || o[p] === null)
                o[p] = {};
            o = o[p];
        });
        return o;
    }
    while (i < src.length) {
        skipWsNl();
        if (i >= src.length)
            break;
        const lineStart = i;
        try {
            if (src[i] === '[') {
                const arrayTable = src[i + 1] === '[';
                i += arrayTable ? 2 : 1;
                const key = parseKey();
                skipWs();
                if (src[i] !== ']')
                    throw new Error('bad table');
                i += arrayTable ? 2 : 1;
                current = tableAt(key, arrayTable);
            }
            else {
                const key = parseKey();
                skipWs();
                if (src[i] !== '=')
                    throw new Error('bad pair');
                i++;
                setPath(current, key, parseValue());
            }
            skipWs();
            if (src[i] === '#')
                toEol();
            else if (i < src.length && src[i] !== '\n')
                toEol();
        }
        catch {
            i = lineStart;
            toEol();
        }
    }
    return root;
}
