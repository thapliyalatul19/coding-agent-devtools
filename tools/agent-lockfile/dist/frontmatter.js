/** Reads simple YAML frontmatter (`---` block at the top of a Markdown file). Tolerant: unknown shapes are kept as text. */
export function frontmatter(text) {
    const m = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(text);
    if (!m)
        return {};
    const out = {};
    const lines = m[1].split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        const kv = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(lines[i]);
        if (!kv)
            continue;
        const key = kv[1];
        let value = kv[2].trim();
        if (value === '' || value === '|' || value === '>') {
            const list = [];
            const block = [];
            while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) {
                const next = lines[++i];
                const item = /^\s*-\s+(.*)$/.exec(next);
                if (item)
                    list.push(unquote(item[1].trim()));
                else
                    block.push(next.trim());
            }
            out[key] = list.length ? list : block.join(' ');
            continue;
        }
        if (value.startsWith('[') && value.endsWith(']')) {
            out[key] = splitTools(value.slice(1, -1)).map(unquote);
            continue;
        }
        out[key] = unquote(value);
    }
    return out;
}
function unquote(s) {
    return /^(["']).*\1$/.test(s) ? s.slice(1, -1) : s;
}
/** Splits "Bash(git add:*), Read, Edit" on commas or spaces outside parentheses. */
export function splitTools(s) {
    const out = [];
    let depth = 0;
    let cur = '';
    for (const c of s) {
        if (c === '(')
            depth++;
        if (c === ')')
            depth = Math.max(0, depth - 1);
        if (depth === 0 && (c === ',' || c === ' ')) {
            if (cur.trim())
                out.push(cur.trim());
            cur = '';
            continue;
        }
        cur += c;
    }
    if (cur.trim())
        out.push(cur.trim());
    return out;
}
/** The tools a skill, command or agent file grants or lists (allowed-tools, tools). */
export function toolsOf(text) {
    const fm = frontmatter(text);
    const tools = [];
    for (const key of ['allowed-tools', 'allowed_tools', 'allowedTools', 'tools']) {
        const v = fm[key];
        if (Array.isArray(v))
            tools.push(...v.flatMap(x => splitTools(x)));
        else if (typeof v === 'string')
            tools.push(...splitTools(v.replace(/^\[|\]$/g, '')).map(unquote));
    }
    return [...new Set(tools.filter(Boolean))].sort();
}
