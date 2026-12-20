// A small TOML reader, enough for Codex's config.toml ([hooks] tables and `notify`).
// Supports tables, arrays of tables, dotted and quoted keys, strings (basic, literal,
// multi-line), numbers, booleans, arrays and inline tables. Dates are kept as strings.
export class TomlError extends Error {
}
export function parseToml(src) {
    const root = {};
    let cur = root;
    let i = 0;
    let line = 1;
    const s = src.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    const fail = (msg) => { throw new TomlError(`line ${line}: ${msg}`); };
    const ws = () => { while (i < s.length && (s[i] === ' ' || s[i] === '\t'))
        i++; };
    const wsNl = () => {
        for (;;) {
            ws();
            if (s[i] === '#') {
                while (i < s.length && s[i] !== '\n')
                    i++;
            }
            if (s[i] === '\n') {
                i++;
                line++;
                continue;
            }
            break;
        }
    };
    const endOfLine = () => {
        ws();
        if (s[i] === '#')
            while (i < s.length && s[i] !== '\n')
                i++;
        if (i < s.length && s[i] !== '\n')
            fail(`unexpected "${s[i]}"`);
    };
    const basicString = () => {
        let out = '';
        i++;
        while (i < s.length && s[i] !== '"') {
            if (s[i] === '\n')
                fail('newline in string');
            if (s[i] === '\\') {
                out += escape();
                continue;
            }
            out += s[i++];
        }
        if (s[i] !== '"')
            fail('unterminated string');
        i++;
        return out;
    };
    const escape = () => {
        const c = s[i + 1];
        i += 2;
        const map = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\', e: '\x1b' };
        if (c in map)
            return map[c];
        if (c === 'u' || c === 'U') {
            const len = c === 'u' ? 4 : 8;
            const hex = s.slice(i, i + len);
            i += len;
            return String.fromCodePoint(parseInt(hex, 16));
        }
        return fail(`bad escape \\${c}`);
    };
    const key = () => {
        const parts = [];
        for (;;) {
            ws();
            if (s[i] === '"')
                parts.push(basicString());
            else if (s[i] === "'") {
                const j = s.indexOf("'", i + 1);
                if (j < 0)
                    fail('unterminated key');
                parts.push(s.slice(i + 1, j));
                i = j + 1;
            }
            else {
                const m = /^[A-Za-z0-9_-]+/.exec(s.slice(i));
                if (!m)
                    fail('expected a key');
                parts.push(m[0]);
                i += m[0].length;
            }
            ws();
            if (s[i] === '.') {
                i++;
                continue;
            }
            return parts;
        }
    };
    const value = () => {
        ws();
        if (s.startsWith('"""', i)) {
            i += 3;
            if (s[i] === '\n') {
                i++;
                line++;
            }
            let out = '';
            while (i < s.length && !s.startsWith('"""', i)) {
                if (s[i] === '\\') {
                    if (/^\\[ \t]*\n/.test(s.slice(i))) {
                        i++;
                        while (/[\s]/.test(s[i])) {
                            if (s[i] === '\n')
                                line++;
                            i++;
                        }
                        continue;
                    }
                    out += escape();
                    continue;
                }
                if (s[i] === '\n')
                    line++;
                out += s[i++];
            }
            i += 3;
            return out;
        }
        if (s.startsWith("'''", i)) {
            i += 3;
            if (s[i] === '\n') {
                i++;
                line++;
            }
            const j = s.indexOf("'''", i);
            if (j < 0)
                fail('unterminated string');
            const out = s.slice(i, j);
            line += (out.match(/\n/g) ?? []).length;
            i = j + 3;
            return out;
        }
        if (s[i] === '"')
            return basicString();
        if (s[i] === "'") {
            const j = s.indexOf("'", i + 1);
            if (j < 0)
                fail('unterminated string');
            const out = s.slice(i + 1, j);
            i = j + 1;
            return out;
        }
        if (s[i] === '[') {
            i++;
            const arr = [];
            for (;;) {
                wsNl();
                if (s[i] === ']') {
                    i++;
                    return arr;
                }
                arr.push(value());
                wsNl();
                if (s[i] === ',') {
                    i++;
                    continue;
                }
                if (s[i] === ']') {
                    i++;
                    return arr;
                }
                fail('expected , or ] in array');
            }
        }
        if (s[i] === '{') {
            i++;
            const obj = {};
            ws();
            if (s[i] === '}') {
                i++;
                return obj;
            }
            for (;;) {
                const k = key();
                if (s[i] !== '=')
                    fail('expected =');
                i++;
                setPath(obj, k, value());
                ws();
                if (s[i] === ',') {
                    i++;
                    continue;
                }
                if (s[i] === '}') {
                    i++;
                    return obj;
                }
                fail('expected , or } in inline table');
            }
        }
        const m = /^[^\s,\]}#]+/.exec(s.slice(i));
        if (!m)
            fail('expected a value');
        const raw = m[0];
        i += raw.length;
        if (raw === 'true')
            return true;
        if (raw === 'false')
            return false;
        const num = raw.replace(/_/g, '');
        if (/^[+-]?(\d+|0x[0-9a-fA-F]+|0o[0-7]+|0b[01]+)$/.test(num))
            return Number(num.replace(/^\+/, ''));
        if (/^[+-]?(\d+(\.\d+)?([eE][+-]?\d+)?|inf|nan)$/.test(num))
            return num.endsWith('inf') ? (num.startsWith('-') ? -Infinity : Infinity) : Number(num);
        return raw; // dates and anything else: keep the text
    };
    const setPath = (obj, path, v) => {
        let o = obj;
        for (const p of path.slice(0, -1)) {
            if (o[p] === undefined)
                o[p] = {};
            o = Array.isArray(o[p]) ? o[p][o[p].length - 1] : o[p];
            if (typeof o !== 'object' || o === null)
                fail(`key ${path.join('.')} conflicts with a value`);
        }
        o[path[path.length - 1]] = v;
    };
    for (;;) {
        wsNl();
        if (i >= s.length)
            break;
        if (s[i] === '[') {
            const isArray = s[i + 1] === '[';
            i += isArray ? 2 : 1;
            const path = key();
            if (s[i] !== ']' || (isArray && s[i + 1] !== ']'))
                fail('expected ] after table name');
            i += isArray ? 2 : 1;
            endOfLine();
            let o = root;
            for (const p of path.slice(0, -1)) {
                if (o[p] === undefined)
                    o[p] = {};
                o = Array.isArray(o[p]) ? o[p][o[p].length - 1] : o[p];
            }
            const last = path[path.length - 1];
            if (isArray) {
                if (o[last] === undefined)
                    o[last] = [];
                if (!Array.isArray(o[last]))
                    fail(`${path.join('.')} is not an array of tables`);
                const t = {};
                o[last].push(t);
                cur = t;
            }
            else {
                if (o[last] === undefined)
                    o[last] = {};
                cur = o[last];
            }
            continue;
        }
        const k = key();
        if (s[i] !== '=')
            fail('expected =');
        i++;
        setPath(cur, k, value());
        endOfLine();
    }
    return root;
}
