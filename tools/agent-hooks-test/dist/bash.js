// Adapted from permission-doctor (same author).
// Splits a Bash command the way Claude Code's permission check does (approximately):
// compound commands are split on && || ; | |& & and newlines, $( ) and backtick
// substitutions are checked too, and harmless wrappers like `timeout 30` are stripped.
const SAFE_ENV = new Set([
    'NODE_ENV', 'CI', 'DEBUG', 'NO_COLOR', 'FORCE_COLOR', 'TZ', 'LANG', 'LC_ALL', 'TERM',
    'RUST_LOG', 'RUST_BACKTRACE', 'PYTHONUNBUFFERED', 'PYTHONDONTWRITEBYTECODE', 'GOOS', 'GOARCH',
    'CGO_ENABLED', 'PORT', 'HOST', 'VERBOSE', 'LOG_LEVEL', 'NODE_OPTIONS_DISABLED',
]);
/** Split a full command line into top-level segments, keeping quotes intact. */
export function splitTopLevel(cmd) {
    const segments = [];
    const nested = [];
    let cur = '';
    let quote = null;
    let unparseable = false;
    const lines = stripHeredocs(cmd);
    const s = lines;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        const next = s[i + 1];
        if (quote) {
            if (c === '\\' && quote === '"' && i + 1 < s.length) {
                cur += c + next;
                i++;
                continue;
            }
            if (quote === '"' && c === '$' && next === '(') {
                const end = findClose(s, i + 1);
                if (end < 0) {
                    unparseable = true;
                    cur += s.slice(i);
                    break;
                }
                nested.push(s.slice(i + 2, end));
                cur += s.slice(i, end + 1);
                i = end;
                continue;
            }
            if (quote === '"' && c === '`') {
                const end = s.indexOf('`', i + 1);
                if (end < 0) {
                    unparseable = true;
                    break;
                }
                nested.push(s.slice(i + 1, end));
                cur += s.slice(i, end + 1);
                i = end;
                continue;
            }
            if (c === quote)
                quote = null;
            cur += c;
            continue;
        }
        if (c === '\\' && i + 1 < s.length) {
            if (next === '\n') {
                i++;
                cur += ' ';
                continue;
            }
            cur += c + next;
            i++;
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
            cur += c;
            continue;
        }
        if (c === '#' && (cur === '' || /\s$/.test(cur))) {
            // comment to end of line
            const nl = s.indexOf('\n', i);
            if (nl < 0)
                break;
            i = nl - 1;
            continue;
        }
        if (c === '$' && next === '(') {
            if (s[i + 2] === '(') { // arithmetic $(( ))
                const end = s.indexOf('))', i + 3);
                if (end < 0) {
                    unparseable = true;
                    break;
                }
                cur += s.slice(i, end + 2);
                i = end + 1;
                continue;
            }
            const end = findClose(s, i + 1);
            if (end < 0) {
                unparseable = true;
                cur += s.slice(i);
                break;
            }
            nested.push(s.slice(i + 2, end));
            cur += s.slice(i, end + 1);
            i = end;
            continue;
        }
        if (c === '`') {
            const end = s.indexOf('`', i + 1);
            if (end < 0) {
                unparseable = true;
                break;
            }
            nested.push(s.slice(i + 1, end));
            cur += s.slice(i, end + 1);
            i = end;
            continue;
        }
        if (c === '(' && cur.trim() === '') {
            const end = findClose(s, i);
            if (end < 0) {
                unparseable = true;
                break;
            }
            nested.push(s.slice(i + 1, end));
            i = end;
            continue;
        }
        const two = c + (next ?? '');
        if (two === '&&' || two === '||' || two === '|&') {
            push();
            i++;
            continue;
        }
        if (c === ';' || c === '\n') {
            push();
            continue;
        }
        if (c === '|') {
            push();
            continue;
        }
        if (c === '&') {
            const prev = s[i - 1];
            if (prev === '>' || prev === '<' || next === '>') {
                cur += c;
                continue;
            } // 2>&1, &>
            push();
            continue;
        }
        cur += c;
    }
    if (quote)
        unparseable = true;
    if (/(&&|\|\||\|)\s*$/.test(cmd.trim()))
        unparseable = true;
    push();
    return { segments, nested, unparseable };
    function push() {
        const t = cur.trim();
        if (t)
            segments.push(t);
        cur = '';
    }
}
function findClose(s, openIdx) {
    let depth = 0;
    let quote = null;
    for (let i = openIdx; i < s.length; i++) {
        const c = s[i];
        if (quote) {
            if (c === '\\') {
                i++;
                continue;
            }
            if (c === quote)
                quote = null;
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
            continue;
        }
        if (c === '(')
            depth++;
        else if (c === ')') {
            depth--;
            if (depth === 0)
                return i;
        }
    }
    return -1;
}
function stripHeredocs(cmd) {
    if (!cmd.includes('<<'))
        return cmd;
    const lines = cmd.split('\n');
    const out = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        out.push(line);
        const m = /<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/.exec(line);
        if (m) {
            const delim = m[2];
            while (i + 1 < lines.length && lines[i + 1].trim() !== delim)
                i++;
            i++; // skip delimiter line
        }
    }
    return out.join('\n');
}
const KEYWORDS = new Set(['then', 'do', 'else', 'elif', 'if', 'while', 'until', '!', '{', 'time']);
const ENDERS = new Set(['fi', 'done', 'esac', '}', 'then', 'do', 'else']);
/** Remove leading wrappers and env assignments. `forAllow` keeps unknown env vars (so allow rules don't match). */
export function stripWrappers(seg, forAllow) {
    let t = seg.trim();
    for (let guard = 0; guard < 20; guard++) {
        const before = t;
        const words = t.split(/\s+/);
        const w = words[0];
        if (ENDERS.has(t))
            return '';
        if (KEYWORDS.has(w)) {
            t = words.slice(1).join(' ');
            continue;
        }
        if (w === 'for' || w === 'case' || w === 'select')
            return ''; // loop header, body is checked separately
        if (t.endsWith('}') && !t.includes('{'))
            t = t.slice(0, -1).trim();
        const env = /^([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|\S*)\s+(.*)$/.exec(t);
        if (env) {
            if (forAllow && !SAFE_ENV.has(env[1]))
                return t; // unknown var: allow rules won't match past it
            t = env[3];
            continue;
        }
        if (w === 'timeout') {
            t = dropOpts(words.slice(1), /^\d+(\.\d+)?[smhd]?$/);
            continue;
        }
        if (w === 'nice') {
            t = dropNice(words.slice(1));
            continue;
        }
        if (w === 'nohup' || w === 'command' || w === 'builtin' || w === 'noglob') {
            t = words.slice(1).join(' ');
            continue;
        }
        if (w === 'stdbuf') {
            t = words.slice(1).filter((x, i, a) => !(x.startsWith('-') && a.slice(0, i).every(y => y.startsWith('-')))).join(' ');
            continue;
        }
        if (w === 'xargs' && words[1] && !words[1].startsWith('-')) {
            t = words.slice(1).join(' ');
            continue;
        }
        if (t === before)
            break;
    }
    return t;
}
function dropOpts(words, dur) {
    let i = 0;
    while (i < words.length && words[i].startsWith('-')) {
        if (/^-(s|k|-signal|-kill-after)$/.test(words[i]))
            i += 2;
        else
            i++;
    }
    if (i < words.length && dur.test(words[i]))
        i++;
    return words.slice(i).join(' ');
}
function dropNice(words) {
    let i = 0;
    if (words[i] === '-n')
        i += 2;
    else if (/^-n?-?\d+$/.test(words[i] ?? '') || /^--adjustment=/.test(words[i] ?? ''))
        i++;
    return words.slice(i).join(' ');
}
/** Remove redirections from a segment and return the written files. */
export function stripRedirects(seg) {
    const writes = [];
    let text = seg.replace(/\s*\d*>&\d+/g, '')
        .replace(/\s*&>>?\s*("[^"]*"|'[^']*'|\S+)/g, (_m, f) => { writes.push(unq(f)); return ''; })
        .replace(/\s*\d*>>?\s*("[^"]*"|'[^']*'|\S+)/g, (_m, f) => { writes.push(unq(f)); return ''; })
        .replace(/\s*<(?!<)\s*("[^"]*"|'[^']*'|\S+)/g, '');
    text = text.replace(/\s+/g, ' ').trim();
    return { text, writes: writes.filter(f => f !== '/dev/null' && f !== '/dev/stderr' && f !== '/dev/stdout') };
}
function unq(s) {
    return s.replace(/^["']|["']$/g, '');
}
/** All subcommands of a command, for matching. */
export function subcommands(cmd, forAllow) {
    const out = [];
    let unparseable = false;
    const walk = (c, nestedFlag, depth) => {
        if (depth > 6)
            return;
        const r = splitTopLevel(c);
        if (r.unparseable)
            unparseable = true;
        for (const seg of r.segments) {
            const red = stripRedirects(seg);
            const text = stripWrappers(red.text, forAllow);
            if (text)
                out.push({ text, nested: nestedFlag, writes: red.writes });
            else if (red.writes.length)
                out.push({ text: '', nested: nestedFlag, writes: red.writes });
        }
        for (const n of r.nested)
            walk(n, true, depth + 1);
    };
    walk(cmd, false, 0);
    return { subs: out, unparseable };
}
/** Tokenize a simple command (respects quotes). */
export function words(cmd) {
    const out = [];
    const re = /"((?:\\.|[^"\\])*)"|'([^']*)'|(\S+)/g;
    let m;
    while ((m = re.exec(cmd)))
        out.push(m[1] ?? m[2] ?? m[3]);
    return out;
}
