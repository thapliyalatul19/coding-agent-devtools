import { relative } from 'node:path';
import { words } from './bash.js';
import { Engine } from './decide.js';
import { normalizePath } from './rules.js';
import { analyzePowerShell } from './powershell.js';
const MULTI = new Set(['git', 'npm', 'pnpm', 'yarn', 'bun', 'cargo', 'go', 'docker', 'kubectl', 'gh', 'uv', 'pip', 'pip3',
    'poetry', 'terraform', 'aws', 'gcloud', 'az', 'dotnet', 'mvn', 'gradle', './gradlew', 'brew', 'apt', 'apt-get', 'npx',
    'bundle', 'rails', 'composer', 'deno', 'swift', 'flutter', 'dart', 'helm', 'make', 'just', 'nx', 'turbo', 'pnpx', 'bunx',
    'rustup', 'conda', 'mix', 'php', 'python', 'python3', 'node', 'ruby', 'rake', 'supabase', 'vercel', 'firebase', 'wrangler']);
const HIGH = [
    [/^(python(?:\d+(?:\.\d+)*)?|node|ruby|perl|php|deno|bun|npx|pnpx|bunx|uvx|pipx|cmd|powershell|pwsh|bash|sh|zsh|fish)(?:\s|$)/i, 'grants arbitrary code or package execution'],
    [/^(npm|pnpm|yarn|pip\d*|uv|poetry|cargo|go|gem|bundle|composer|make|cmake|gradle|mvn|just|rake|pytest|jest|vitest|eslint|tsc)(?:\s|$)/i, 'runs project or package code, including scripts that can change independently of this rule'],
    [/^(sed|find|xargs)(?:\s|$)/i, 'can execute commands or write files through arguments covered by a wildcard rule'],
    [/^(docker|podman|kubectl|terraform|ssh|scp|aws|gcloud|az)(?:\s|$)/i, 'grants container, infrastructure or remote-system access'],
    [/^(?:[A-Za-z_][A-Za-z0-9_]*=|\.|eval\b|exec\b|source\b)/, 'changes the execution environment or runs further code'],
    [/^(rm|rmdir|shred|dd|mkfs\S*|fdisk|diskutil|format)\b/, 'deletes or overwrites data'],
    [/^(sudo|su|doas|chmod|chown|chgrp|setfacl)\b/, 'changes privileges or file ownership'],
    [/^(curl|wget|nc|ncat|telnet|ssh|scp|sftp|rsync|ftp)\b/, 'reaches the network and can send your files anywhere'],
    [/^(eval|exec|source|\.|bash|sh|zsh|fish|pwsh|powershell)\b/, 'runs arbitrary shell code'],
    [/^(python3?|node|ruby|perl|php|deno run|bun run -e|osascript)( -[ce]\b|$)/, 'runs arbitrary code'],
    [/^git (push|reset --hard|clean|checkout -- |restore --source|rebase|filter-branch|update-ref)/, 'rewrites or publishes git history'],
    [/^(npm|pnpm|yarn|cargo|gem|twine|poetry|uv) publish\b/, 'publishes a package'],
    [/^(docker|podman) (run|rm|rmi|system prune|exec)\b/, 'runs or removes containers'],
    [/^kubectl (apply|delete|exec|edit|patch|scale|rollout)\b/, 'changes a cluster'],
    [/^terraform (apply|destroy|import|state)\b/, 'changes real infrastructure'],
    [/^(aws|gcloud|az|vercel|firebase|wrangler|supabase|heroku|fly)\b/, 'acts on a cloud account'],
    [/^gh (pr merge|release|repo delete|secret|api)\b/, 'acts on GitHub as you'],
    [/^(kill|pkill|killall|shutdown|reboot|launchctl|systemctl)\b/, 'stops processes or services'],
    [/^(crontab|at)\b/, 'schedules commands'],
];
const MEDIUM = [
    [/^(npm|pnpm|yarn|bun) (install|i|add|ci|remove|uninstall|update)\b/, 'installs packages, which can run install scripts'],
    [/^(pip3?|uv pip|poetry|cargo|go|gem|bundle|composer|brew|apt|apt-get) (install|add|get|update|upgrade)\b/, 'installs packages'],
    [/^(npx|pnpx|bunx|uvx)\b/, 'downloads and runs a package'],
    [/^git (add|commit|checkout|switch|merge|cherry-pick|stash|tag|branch -[dD]|am|apply|pull)\b/, 'changes your repository; hooks may execute code'],
    [/^(mv|cp|ln)\b/, 'moves or overwrites files'],
    [/^(make|just|rake)\b/, 'runs whatever the Makefile target does'],
    [/^docker (build|compose)\b/, 'builds or starts containers'],
];
export function bashRisk(cmd) {
    const c = cmd.replace(/\s+/g, ' ').trim();
    if (/[<>`]|\$\(/.test(c))
        return { risk: 'high', why: 'contains redirection or command substitution whose effects need separate review' };
    for (const [re, why] of HIGH)
        if (re.test(c))
            return { risk: 'high', why };
    for (const [re, why] of MEDIUM)
        if (re.test(c))
            return { risk: 'medium', why };
    if (/^(pwd|echo|ls|true|false)(?:\s|$)/.test(c))
        return { risk: 'low', why: 'prints output; review the complete call for redirections and substitutions' };
    if (/^(cat|head|tail|grep|rg|wc|git (status|log|diff|show))(?:\s|$)/.test(c))
        return { risk: 'medium', why: 'reads files in scope; Git configuration and helpers may execute code' };
    return { risk: 'high', why: 'has unknown executable behavior; frequency does not establish a bounded capability' };
}
/** A stable grouping key for a simple command, like "npm run" or "pytest". */
export function bashKey(cmd) {
    const w = words(cmd);
    if (!w.length)
        return '';
    const first = w[0];
    if (new Set(['for', 'if', 'then', 'do', 'done', 'fi', 'else', 'elif', 'case', 'esac', '[', '[[', ']', ']]', 'break', 'continue']).has(first))
        return '';
    if (MULTI.has(first)) {
        const rest = [];
        for (let i = 1; i < w.length; i++) {
            if (first === 'git' && (w[i] === '-c' || w[i] === '-C')) {
                i++;
                continue;
            }
            if (!w[i].startsWith('-'))
                rest.push(w[i]);
        }
        if (!rest.length)
            return first;
        if ((first === 'python' || first === 'python3') && w[1] === '-m' && w[2])
            return `${first} -m ${w[2]}`;
        if (['python', 'python3', 'node', 'ruby', 'php'].includes(first))
            return first;
        if ((first === 'npm' || first === 'pnpm' || first === 'yarn' || first === 'bun') && rest[0] === 'run' && rest[1])
            return `${first} run ${rest[1]}`;
        if (first === 'docker' && rest[0] === 'compose' && rest[1])
            return `docker compose ${rest[1]}`;
        return `${first} ${rest[0]}`;
    }
    return first;
}
/** The narrowest-useful allow rule for a group key. */
export function ruleForKey(key) {
    return `Bash(${key} *)`;
}
export function groupPrompts(engine, calls) {
    const decisions = new Map();
    const map = new Map();
    let prompting = 0;
    const replayEngines = new Map();
    for (const call of calls) {
        const mode = call.mode ?? engine.mode;
        const cwd = call.cwd ?? engine.env.cwd;
        const replayKey = mode + '\0' + cwd;
        let replay = replayEngines.get(replayKey);
        if (!replay) {
            replay = new Engine(engine.settings, { ...engine.env, cwd }, mode);
            replayEngines.set(replayKey, replay);
        }
        const d = call.cachedDecision ?? replay.decide(call);
        decisions.set(call, d);
        if (d.outcome !== 'prompt' && d.outcome !== 'ask' && !(call.name === 'PowerShell' && d.outcome === 'unknown'))
            continue;
        if (d.outcome === 'prompt' || d.outcome === 'ask')
            prompting++;
        const items = call.cachedItems ?? groupItems(replay, call, d);
        for (const it of items) {
            let g = map.get(it.key);
            if (!g) {
                g = { key: it.key, tool: call.name, count: 0, rejected: 0, examples: [], risk: it.risk, note: it.note, suggestion: it.suggestion };
                map.set(it.key, g);
            }
            g.count++;
            if (call.rejected)
                g.rejected++;
            if (g.examples.length < 3 && !g.examples.includes(it.example))
                g.examples.push(it.example);
        }
    }
    const groups = [...map.values()].sort((a, b) => b.count - a.count);
    for (const g of groups)
        if (g.rejected > 0 && g.rejected >= g.count / 2 && g.risk !== 'high') {
            g.note = (g.note ? g.note + '; ' : '') + 'you rejected it at least half the time, so keep the prompt';
            g.suggestion = undefined;
        }
    return { groups, total: calls.length, prompting, decisions };
}
/** Derived replay contribution only: no tool input, command example or raw transcript text. */
export function compactCall(engine, call) {
    if (call.cachedDecision)
        return call;
    if (!call.mode || call.mode === 'auto' || call.mode === 'bypassPermissions') {
        return { ...call, input: {}, cachedDecision: { outcome: 'unknown', reason: 'excluded from historical approval-request replay' }, cachedItems: [] };
    }
    const replay = new Engine(engine.settings, { ...engine.env, cwd: call.cwd ?? engine.env.cwd }, call.mode ?? engine.mode);
    const decision = replay.decide(call);
    const knownPrograms = new Set(['git', 'npm', 'pnpm', 'yarn', 'node', 'python', 'python3', 'bash', 'sh', 'pwsh', 'powershell', 'echo', 'pwd', 'ls', 'cat', 'head', 'tail', 'grep', 'rg', 'sed', 'find', 'xargs', 'rm', 'curl', 'wget']);
    const knownCmdlets = new Set(['Get-ChildItem', 'Get-Content', 'Remove-Item', 'New-Item', 'Copy-Item', 'Move-Item', 'Set-Location', 'Get-Location', 'Write-Output', 'Invoke-Expression', 'Invoke-WebRequest', 'Invoke-RestMethod', 'Start-Process']);
    const items = groupItems(replay, call, decision).map(item => {
        // Display labels can contain environment values, paths, script names or other arbitrary text.
        // Persist only a finite vocabulary of command families and numeric contributions.
        let key = call.name;
        if (call.name === 'Bash') {
            const families = item.key.split(' + ').map(part => part.replace(/^Bash: /, '').split(/\s/)[0]);
            key = 'Bash: ' + [...new Set(families.map(name => knownPrograms.has(name) ? name : 'other command'))].join(' + ');
        }
        else if (call.name === 'PowerShell') {
            const families = item.key.replace(/^PowerShell: /, '').split(' + ');
            key = 'PowerShell: ' + [...new Set(families.map(name => knownCmdlets.has(name) ? name : 'unanalysed expression'))].join(' + ');
        }
        return { key, example: '[command text not cached]', risk: item.risk, note: 'aggregate cache omits arguments, paths and proposed rules; rerun without --cache-dir for detail' };
    });
    return { ...call, input: {}, cachedDecision: { outcome: decision.outcome, reason: 'cached current-rule replay' }, cachedItems: items };
}
function groupItems(engine, call, d) {
    const name = call.name;
    if (name === 'PowerShell') {
        const original = String(call.input?.command ?? '');
        const parsed = analyzePowerShell(original);
        const names = [...new Set(parsed.commands.map(c => c.split(/\s/)[0]))];
        return [{ key: 'PowerShell: ' + (parsed.opaque ? 'expression not analysed' : names.join(' + ')),
                example: trim(original), risk: 'high', note: parsed.opaque ? 'script blocks and invocation are not analysed further' : 'one invocation; aliases normalised; no grant suggested without live conformance' }];
    }
    if (name === 'Bash') {
        const out = [];
        for (const sub of d.uncovered ?? [String(call.input?.command ?? '')]) {
            if (sub.startsWith('> ')) {
                out.push({ key: 'shell redirect to a file', example: sub, risk: 'medium', note: 'output redirects count as file edits; an Edit rule for the target covers them' });
                continue;
            }
            const key = bashKey(sub);
            if (!key)
                continue;
            // Grade the capability of the proposed wildcard rule, not only this observed invocation.
            const ruleRisk = bashRisk(key);
            const callRisk = bashRisk(sub);
            const { risk, why } = callRisk.risk === 'high' ? callRisk : ruleRisk;
            const ro = engine.readOnly(sub);
            const note = risk === 'high' ? `keep prompting: it ${why}` : risk === 'medium' ? `review first: it ${why}` : ro === 'reads outside the working directory' ? 'reads outside the working directory; consider additionalDirectories' : '';
            out.push({ key: `Bash: ${key}`, example: trim(sub), suggestion: risk === 'high' ? undefined : ruleForKey(key), risk, note });
        }
        if (out.length <= 1)
            return out;
        const unique = [...new Map(out.map(item => [item.key, item])).values()];
        const rank = { low: 0, medium: 1, high: 2 };
        const highest = unique.reduce((a, b) => rank[a.risk] >= rank[b.risk] ? a : b);
        return [{ key: unique.map(x => x.key).join(' + '), example: trim(String(call.input?.command ?? '')),
                risk: highest.risk, note: 'one compound invocation; review each constituent: ' + unique.map(x => x.note).filter(Boolean).join('; ') }];
    }
    if (name === 'Edit' || name === 'Write' || name === 'MultiEdit' || name === 'NotebookEdit') {
        const p = d.path ?? '';
        const normalized = normalizePath(p);
        if (/(?:^|\/)(?:onedrive(?: - [^/]+)?|dropbox|icloud|google drive|\.ssh|\.aws|\.gnupg|\.claude|\.codex)(?:\/|$)|(?:^|\/)\.env(?:\.|$)/i.test(normalized)) {
            return [{ key: 'Edit: protected or cloud-synced folder', example: p, risk: 'high', note: 'broad write grants can affect credentials, assistant settings or synced files' }];
        }
        const inside = engine.inWorkDirs(p);
        if (!inside) {
            const dir = normalizePath(p).split('/').slice(0, -1).join('/') || '/';
            return [{ key: `Edit outside project: ${dir}`, example: p, risk: 'high', note: 'outside the project; no broad directory write rule is suggested' }];
        }
        const rel = normalizePath(relative(engine.env.cwd, p));
        const top = rel.includes('/') ? rel.split('/')[0] : '';
        const secret = /(^|\/)(\.env[^/]*|.*\.(pem|key|p12)|id_rsa[^/]*|secrets?\/.*)$/i.test(rel);
        if (secret)
            return [{ key: 'Edit: secret-looking files', example: rel, risk: 'high', note: 'keep prompting: the file looks like it holds secrets' }];
        return [{ key: top ? `Edit: ${top}/` : 'Edit: project root files', example: rel, risk: 'low', note: 'or switch to acceptEdits mode (Shift+Tab) for the session',
                suggestion: top ? `Edit(/${top}/**)` : undefined }];
    }
    if (name === 'Read' || name === 'Glob' || name === 'Grep') {
        const p = d.path ?? '';
        const dir = normalizePath(p).split('/').slice(0, -1).join('/') || '/';
        return [{ key: `Read outside project: ${dir}`, example: p, risk: 'medium', note: 'review first: outside the project; add the folder to additionalDirectories if Claude should read there', suggestion: `Read(${absRule(dir, engine.env.home)})` }];
    }
    if (name === 'WebFetch') {
        let host = '';
        try {
            host = new URL(String(call.input?.url ?? '')).hostname;
        }
        catch { /* ignore */ }
        return [{ key: `WebFetch: ${host || 'unknown host'}`, example: String(call.input?.url ?? ''), risk: 'low', note: '', suggestion: host ? `WebFetch(domain:${host})` : undefined }];
    }
    if (name.startsWith('mcp__')) {
        const tool = name.split('__').slice(2).join('__');
        const readish = /^(get|list|search|read|fetch|find|query|describe|show|view|lookup|count|browse)/i.test(tool) || /_(get|list|search|read)$/i.test(tool);
        return [{ key: name, example: name, risk: readish ? 'low' : 'medium', note: readish ? '' : 'review first: this MCP tool may change data', suggestion: name }];
    }
    return [{ key: name, example: name, risk: 'medium', note: '', suggestion: name }];
}
/** `//abs/dir/**`, the rule form for an absolute directory. */
export function absRule(dir, home) {
    const d = normalizePath(dir).replace(/\/+$/, '');
    const h = home ? normalizePath(home).replace(/\/+$/, '') : '';
    if (h && (d === h || d.startsWith(h + '/')))
        return '~' + d.slice(h.length) + '/**';
    return '//' + d.replace(/^\/+/, '') + '/**';
}
function trim(s, n = 90) {
    const t = s.replace(/\s+/g, ' ');
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
}
/** A settings.local.json snippet for the chosen suggestions. */
export function settingsSnippet(rules, dirs = []) {
    const perms = { allow: rules };
    if (dirs.length)
        perms.additionalDirectories = dirs;
    return JSON.stringify({ permissions: perms }, null, 2);
}
