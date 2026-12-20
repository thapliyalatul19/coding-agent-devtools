// Parses an HTTP WWW-Authenticate header (RFC 9110 section 11.6.1) into challenges.
// Tolerant: unknown schemes, token68 values and stray commas are kept or skipped, never thrown.
export function parseWwwAuthenticate(header) {
    if (!header)
        return [];
    const s = header;
    const out = [];
    let i = 0;
    let current;
    const ws = () => { while (i < s.length && /[\s,]/.test(s[i]))
        i++; };
    const token = () => {
        const start = i;
        while (i < s.length && /[!#$%&'*+\-.^_`|~0-9A-Za-z/]/.test(s[i]))
            i++;
        return s.slice(start, i);
    };
    while (i < s.length) {
        ws();
        if (i >= s.length)
            break;
        const name = token();
        if (!name) {
            i++;
            continue;
        }
        let j = i;
        while (j < s.length && s[j] === ' ')
            j++;
        if (s[j] === '=' && current) {
            // auth-param name=value (but "token68=" with trailing = only is a token68)
            i = j + 1;
            while (i < s.length && s[i] === ' ')
                i++;
            let value = '';
            if (s[i] === '"') {
                i++;
                while (i < s.length && s[i] !== '"') {
                    if (s[i] === '\\' && i + 1 < s.length)
                        i++;
                    value += s[i++];
                }
                i++;
            }
            else {
                const start = i;
                while (i < s.length && s[i] !== ',' && !/\s/.test(s[i]))
                    i++;
                value = s.slice(start, i);
            }
            current.params[name.toLowerCase()] = value;
            continue;
        }
        // A new challenge starts with a scheme token.
        current = { scheme: name, params: {} };
        out.push(current);
        // Optional token68 directly after the scheme.
        const comma = s.indexOf(',', i);
        const segment = s.slice(i, comma < 0 ? s.length : comma).trim();
        if (segment && /^[A-Za-z0-9\-._~+/]+=*$/.test(segment) && /=$/.test(segment)) {
            current.token68 = segment;
            i = comma < 0 ? s.length : comma;
        }
    }
    return out;
}
export function bearerChallenge(challenges) {
    return challenges.find(c => c.scheme.toLowerCase() === 'bearer');
}
