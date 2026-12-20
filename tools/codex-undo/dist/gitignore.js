// A small .gitignore matcher: comments, escapes, negation, dir/ rules, *, ?, [..], ** and anchored patterns.
// Paths are POSIX-style and relative to the project root.
function escapeRe(c) {
    return /[\\^$.*+?()[\]{}|\/-]/.test(c) ? '\\' + c : c;
}
/** Turns one glob (no leading '!', no trailing '/') into a regex body. */
export function globToRegex(glob) {
    let out = '';
    for (let i = 0; i < glob.length; i++) {
        const c = glob[i];
        if (c === '*') {
            if (glob[i + 1] === '*') {
                const before = i === 0 || glob[i - 1] === '/';
                const after = i + 2 === glob.length || glob[i + 2] === '/';
                if (before && after) {
                    if (i + 2 === glob.length)
                        out += '.*'; // "a/**" or "**"
                    else {
                        out += '(?:.*/)?';
                        i++;
                    } // "**/" anywhere: zero or more folders
                    i++;
                    continue;
                }
                out += '[^/]*';
                i++;
                continue;
            }
            out += '[^/]*';
        }
        else if (c === '?') {
            out += '[^/]';
        }
        else if (c === '[') {
            const end = glob.indexOf(']', i + 2);
            if (end === -1) {
                out += '\\[';
                continue;
            }
            let body = glob.slice(i + 1, end);
            let neg = false;
            if (body[0] === '!' || body[0] === '^') {
                neg = true;
                body = body.slice(1);
            }
            body = body.replace(/\\/g, '\\\\').replace(/\]/g, '\\]');
            out += `[${neg ? '^' : ''}${body}]`;
            i = end;
        }
        else if (c === '\\' && i + 1 < glob.length) {
            out += escapeRe(glob[++i]);
        }
        else {
            out += escapeRe(c);
        }
    }
    return out;
}
/** Parses the text of one ignore file. `base` is its folder relative to the root. */
export function parseIgnore(text, base = '') {
    const rules = [];
    for (let raw of text.split(/\r?\n/)) {
        // Trailing spaces are dropped unless escaped with a backslash.
        raw = raw.replace(/(?<!\\)\s+$/, '');
        if (!raw || raw.startsWith('#'))
            continue;
        let line = raw;
        let negate = false;
        if (line.startsWith('!')) {
            negate = true;
            line = line.slice(1);
        }
        else if (line.startsWith('\\!') || line.startsWith('\\#'))
            line = line.slice(1);
        let dirOnly = false;
        if (line.endsWith('/') && !line.endsWith('\\/')) {
            dirOnly = true;
            line = line.replace(/\/+$/, '');
        }
        if (!line)
            continue;
        const anchored = line.includes('/');
        if (line.startsWith('/'))
            line = line.slice(1);
        if (!line)
            continue;
        const body = globToRegex(line);
        const re = new RegExp(anchored ? `^${body}$` : `^(?:.*/)?${body}$`);
        rules.push({ re, negate, dirOnly, base: base.replace(/^\/+|\/+$/g, ''), pattern: raw });
    }
    return rules;
}
/** Last matching rule wins. Returns true (ignored), false (re-included) or undefined (no rule matched). */
export function matchRules(rules, path, isDir) {
    let result;
    for (const r of rules) {
        if (r.dirOnly && !isDir)
            continue;
        let sub = path;
        if (r.base) {
            if (!path.startsWith(r.base + '/'))
                continue;
            sub = path.slice(r.base.length + 1);
        }
        if (r.re.test(sub))
            result = !r.negate;
    }
    return result;
}
export class Ignorer {
    /** Rules from .gitignore files, in order from the root down. */
    gitRules = [];
    /** Rules from .codex-undo-ignore at the root; they win over .gitignore. */
    extraRules = [];
    addGit(rules) { this.gitRules.push(...rules); }
    addExtra(rules) { this.extraRules.push(...rules); }
    /** Does this one path match (without looking at its parent folders)? */
    matchesSelf(path, isDir) {
        const extra = matchRules(this.extraRules, path, isDir);
        if (extra !== undefined)
            return extra;
        return matchRules(this.gitRules, path, isDir) ?? false;
    }
    /** Is the path ignored, counting ignored parent folders (which, as in git, cannot be re-included)? */
    ignores(path, isDir = false) {
        const parts = path.split('/');
        for (let i = 1; i < parts.length; i++) {
            if (this.matchesSelf(parts.slice(0, i).join('/'), true))
                return true;
        }
        return this.matchesSelf(path, isDir);
    }
}
