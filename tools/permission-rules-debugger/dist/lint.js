import { matchBash, parseRule, wildcardBeforeSubcommand } from './rules.js';
import { bashRisk } from './suggest.js';
const BROAD_BASH = [
    [/^(python3?|node|ruby|perl|php|deno|bun)$/, 'runs any script or one-liner (-c / -e)'],
    [/^(bash|sh|zsh|eval|exec|source|env|xargs)$/, 'runs any shell command'],
    [/^(npx|pnpx|bunx|uvx|pipx run|uv run)$/, 'downloads and runs any package'],
    [/^(git|docker|kubectl|gh|aws|gcloud|az|terraform)$/, 'covers destructive subcommands too (push --force, rm, delete, apply)'],
    [/^(curl|wget)$/, 'can upload your files anywhere'],
    [/^(rm|sudo|chmod|chown|dd)$/, 'deletes data or changes privileges'],
    [/^(npm|pnpm|yarn)$/, 'covers publish, and install scripts'],
];
export function lint(settings, cwd, home) {
    const out = [];
    const seen = new Map();
    for (const f of settings.files) {
        if (f.error)
            out.push({ severity: 'high', file: f.file, scope: f.scope, message: `settings file is not valid JSON, so Claude Code ignores all of it: ${f.error}` });
    }
    for (const r of settings.rules) {
        const p = parseRule(r.rule, r.kind);
        const at = { rule: r.rule, file: r.file, scope: r.scope };
        const dupKey = `${r.kind}:${r.rule}`;
        if (seen.has(dupKey))
            out.push({ severity: 'info', ...at, message: `duplicate of the same ${r.kind} rule in ${seen.get(dupKey).scope} settings` });
        else
            seen.set(dupKey, r);
        if (p.ignored) {
            out.push({ severity: 'warn', ...at, message: `never takes effect: ${p.ignored}`, fix: fixFor(r.rule, p.ignored) });
            continue;
        }
        if (r.kind === 'deny' && p.spec === undefined)
            out.push({ severity: 'info', ...at, message: 'whole-tool deny removes the tool from the available tool list; this is different from a path-scoped refusal' });
        if (r.kind !== 'allow')
            continue;
        if (p.tool === 'Bash') {
            const spec = p.spec;
            if (spec === undefined) {
                out.push({ severity: 'high', ...at, message: 'allows every shell command without asking (rm -rf, curl uploads, git push --force)', fix: 'replace with specific rules such as Bash(npm test) or Bash(npm run *)' });
                continue;
            }
            if (/&&|\|\||;|\|/.test(spec))
                out.push({ severity: 'warn', ...at, message: 'never matches: compound commands are split and each part is checked on its own', fix: `allow each part, e.g. ${spec.split(/\s*(?:&&|\|\||;|\|)\s*/).filter(Boolean).map(x => `Bash(${x.trim()})`).join(', ')}` });
            if (/.:\*./.test(spec))
                out.push({ severity: 'warn', ...at, message: '`:*` in the middle of a rule is a literal colon, not a wildcard', fix: `Bash(${spec.replace(/:\*/g, ' *')})` });
            if (wildcardBeforeSubcommand(spec))
                out.push({ severity: 'warn', ...at, message: '`*` before the subcommand can match far more than intended (Claude Code warns about this at startup)' });
            const head = spec.replace(/:\*$/, '').replace(/ \*$/, '').trim();
            if (/^\*/.test(spec))
                out.push({ severity: 'high', ...at, message: 'starts with a wildcard, so it matches almost any command' });
            else if (head !== spec.trim() || spec.trim().endsWith('*')) {
                for (const [re, why] of BROAD_BASH)
                    if (re.test(head))
                        out.push({ severity: 'high', ...at, message: `"${head} anything" ${why}`, fix: `allow specific subcommands, e.g. Bash(${head === 'git' ? 'git status' : head === 'npm' ? 'npm run *' : head + ' <specific args>'})` });
                const { risk, why } = bashRisk(head);
                if (risk === 'high' && !BROAD_BASH.some(([re]) => re.test(head)))
                    out.push({ severity: 'high', ...at, message: `allows a command that ${why}` });
            }
            else {
                const { risk, why } = bashRisk(spec);
                if (risk === 'high')
                    out.push({ severity: 'warn', ...at, message: `allows a command that ${why}` });
            }
            for (const deny of settings.rules.filter(x => x.kind !== 'allow')) {
                const dp = parseRule(deny.rule, deny.kind);
                if (dp.tool === 'Bash' && !dp.ignored && dp.spec !== undefined && /^[^*]+$/.test(spec) && matchBash(dp.spec, spec)) {
                    out.push({ severity: 'info', ...at, message: `has no effect for "${spec}": ${deny.kind} rule "${deny.rule}" (${deny.scope}) wins, because deny and ask are checked before allow` });
                    break;
                }
            }
            continue;
        }
        if ((p.tool === 'Edit' || p.tool === 'Read') && p.spec !== undefined) {
            const s = p.spec.trim();
            if (s === '//**' || s === '~/**')
                out.push({ severity: p.tool === 'Edit' ? 'high' : 'warn', ...at, message: `${p.tool === 'Edit' ? 'lets Claude edit' : 'lets Claude read'} files anywhere in your ${s === '~/**' ? 'home folder' : 'disk'} without asking` });
            if (p.tool === 'Edit' && /(^|\/)\.(env|ssh|aws|gnupg)\b|\.claude\/settings/.test(s))
                out.push({ severity: 'high', ...at, message: 'lets Claude edit secrets or its own permission settings without asking' });
        }
        if (p.tool === 'Edit' && p.spec === undefined)
            out.push({ severity: 'info', ...at, message: 'allows every file edit, including outside the project; acceptEdits mode (Shift+Tab) limits this to the working directory' });
        if (p.tool === 'WebFetch' && p.spec === undefined)
            out.push({ severity: 'warn', ...at, message: 'allows fetching any URL, which a prompt injection can use to send data out', fix: 'use WebFetch(domain:example.com) per site' });
        if (p.tool.startsWith('mcp__') && p.tool.endsWith('__*'))
            out.push({ severity: 'info', ...at, message: 'allows every tool of this MCP server, including ones that write or delete' });
    }
    if (settings.defaultMode === 'bypassPermissions')
        out.push({ severity: 'high', file: settings.defaultModeSource, message: 'defaultMode is bypassPermissions: nothing prompts. Use it only in a sandbox or container.' });
    for (const d of settings.additionalDirectories) {
        const t = d.replace(/[\\/]+$/, '');
        if (t === '' || t === '/' || t === '~' || t === home || /^[A-Za-z]:$/.test(t))
            out.push({ severity: 'high', message: `additionalDirectories includes "${d}", which opens your whole ${t === '' || t === '/' || /:$/.test(t) ? 'disk' : 'home folder'} to read-only commands and acceptEdits` });
    }
    const committedBroad = out.filter(f => f.scope === 'project' && f.severity === 'high');
    if (committedBroad.length)
        out.push({ severity: 'warn', message: `${committedBroad.length === 1 ? 'The risky rule above is' : 'The ' + committedBroad.length + ' risky rules above are'} in .claude/settings.json, which is usually committed, so ${committedBroad.length === 1 ? 'it applies' : 'they apply'} to everyone who clones the repo; personal rules belong in .claude/settings.local.json` });
    const denyRead = settings.rules.filter(r => r.kind === 'deny' && /^Read\(/.test(r.rule));
    if (!denyRead.some(r => /\.env/.test(r.rule)))
        out.push({ severity: 'info', message: 'no deny rule keeps Claude from reading .env files', fix: 'add "Read(./.env)", "Read(./.env.*)" and "Read(./secrets/**)" to permissions.deny' });
    const order = { high: 0, warn: 1, info: 2 };
    void cwd;
    return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
function fixFor(rule, reason) {
    const m = /^(Write|Glob|Grep)\((.*)\)$/.exec(rule);
    if (m)
        return `${m[1] === 'Write' ? 'Edit' : 'Read'}(${m[2]})`;
    const mc = /^(mcp__[^()]+)\((.*)\)$/.exec(rule);
    if (mc)
        return /^[A-Za-z0-9_-]+$/.test(mc[2]) && !mc[1].slice(5).includes('__') ? `${mc[1]}__${mc[2]}` : mc[1];
    if (/tool-name globs/.test(reason))
        return 'name the MCP server, e.g. mcp__github__*';
    return undefined;
}
