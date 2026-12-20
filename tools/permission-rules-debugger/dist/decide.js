import { subcommands, words } from './bash.js';
import { EDIT_TOOLS, READ_TOOLS, matchBash, matchPath, matchToolName, matchWebFetch, normalizePath, parseRule, resolveRecordedPath } from './rules.js';
import { analyzePowerShell, normalizePowerShell } from './powershell.js';
const NO_PROMPT_TOOLS = new Set([
    'TodoWrite', 'TodoRead', 'Task', 'Agent', 'ExitPlanMode', 'EnterPlanMode', 'ToolSearch', 'AskUserQuestion',
    'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'TaskOutput', 'TaskStop', 'BashOutput', 'KillShell', 'KillBash',
    'Skill', 'SlashCommand', 'ListMcpResourcesTool', 'ReadMcpResourceTool',
]);
const READ_ONLY_CMDS = new Set(['ls', 'cat', 'echo', 'pwd', 'head', 'tail', 'grep', 'find', 'wc', 'which', 'diff', 'stat', 'du', 'cd', 'true', 'false', 'printf']);
const GIT_READ_ONLY = new Set(['status', 'log', 'diff', 'show', 'rev-parse', 'ls-files', 'blame', 'describe', 'shortlog', 'reflog', 'grep', 'ls-tree', 'cat-file', 'merge-base', 'remote', 'branch', 'tag', 'config']);
export class Engine {
    settings;
    env;
    mode;
    compiled;
    workDirs;
    constructor(settings, env, mode = settings.defaultMode) {
        this.settings = settings;
        this.env = env;
        this.mode = mode;
        this.compiled = settings.rules.map(entry => ({ entry, parsed: parseRule(entry.rule, entry.kind) }));
        this.workDirs = [env.cwd, ...settings.additionalDirectories.map(d => expandHome(d, env.home, env.cwd))].map(d => normalizePath(resolveRecordedPath(env.cwd, d)));
    }
    rulesOf(kind) {
        return this.compiled.filter(c => c.entry.kind === kind && !c.parsed.ignored);
    }
    decide(call) {
        const decision = this.decideRaw(call);
        if ((decision.outcome === 'ask' || decision.outcome === 'prompt') && (this.mode === 'dontAsk' || this.settings.denyInsteadOfPrompting)) {
            return { ...decision, outcome: 'deny', reason: decision.reason + '; unattended mode refuses without requesting approval' };
        }
        return decision;
    }
    decideRaw(call) {
        const name = call.name;
        const input = call.input ?? {};
        const removed = this.firstMatch('deny', c => matchToolName(c.parsed.tool, name) && c.parsed.spec === undefined);
        if (removed)
            return { outcome: 'unavailable', rule: removed.entry, reason: 'whole-tool deny removes this tool from the available tool list' };
        if (this.mode === 'auto') {
            const ruleOnly = new Engine(this.settings, this.env, 'default').decide(call);
            if (ruleOnly.outcome === 'deny' && ruleOnly.rule?.kind === 'deny')
                return ruleOnly;
            return { outcome: 'unknown', rule: ruleOnly.rule, reason: 'auto classifier outcomes are recorded, never predicted' };
        }
        if (name === 'Bash')
            return this.decideBash(String(input.command ?? ''));
        if (name === 'PowerShell')
            return this.decidePowerShell(String(input.command ?? ''));
        if (EDIT_TOOLS.has(name) || READ_TOOLS.has(name))
            return this.decideFile(name, input);
        if (name === 'WebFetch')
            return this.decideSimple(name, c => c.parsed.spec === undefined || matchWebFetch(c.parsed.spec, String(input.url ?? '')), 'WebFetch prompts for each new domain');
        if (name === 'Task' || name === 'Agent') {
            const deny = this.firstMatch('deny', c => matchToolName(c.parsed.tool, name) && (c.parsed.spec === undefined || c.parsed.spec === input.subagent_type));
            if (deny)
                return { outcome: 'deny', rule: deny.entry, reason: 'blocked by a deny rule' };
            return { outcome: 'auto', reason: 'subagents start without a prompt' };
        }
        if (NO_PROMPT_TOOLS.has(name)) {
            const deny = this.firstMatch('deny', c => matchToolName(c.parsed.tool, name) && c.parsed.spec === undefined);
            if (deny)
                return { outcome: 'deny', rule: deny.entry, reason: 'blocked by a deny rule' };
            return { outcome: 'auto', reason: `${name} needs no permission` };
        }
        const why = name.startsWith('mcp__') ? 'MCP tools prompt until an allow rule covers them' : `${name} prompts by default`;
        return this.decideSimple(name, c => c.parsed.spec === undefined || paramMatch(c.parsed.spec, input), why);
    }
    firstMatch(kind, pred) {
        return this.rulesOf(kind).find(pred);
    }
    decideSimple(name, specOk, defaultReason) {
        for (const kind of ['deny', 'ask', 'allow']) {
            const hit = this.firstMatch(kind, c => matchToolName(c.parsed.tool, name) && (kind === 'allow' ? (c.parsed.spec === undefined || specOk(c)) : specOk(c)));
            if (hit)
                return { outcome: kind, rule: hit.entry, reason: `matched ${kind} rule` };
        }
        if (this.mode === 'bypassPermissions')
            return { outcome: 'allow', reason: 'bypassPermissions mode' };
        return this.promptOrDeny(defaultReason);
    }
    promptOrDeny(reason, extra = {}) {
        if (this.mode === 'auto')
            return { outcome: 'unknown', reason: 'auto classifier decisions are not predicted; ' + reason, ...extra };
        if (this.mode === 'dontAsk' || this.settings.denyInsteadOfPrompting)
            return { outcome: 'deny', reason: `${reason}; ${this.mode === 'dontAsk' ? 'dontAsk mode' : 'denyInsteadOfPrompting'} turns prompts into denials`, ...extra };
        return { outcome: 'prompt', reason, ...extra };
    }
    decidePowerShell(command) {
        const parsed = analyzePowerShell(command);
        for (const kind of ['deny', 'ask']) {
            const hit = this.firstMatch(kind, c => c.parsed.tool === 'PowerShell' && (c.parsed.spec === undefined || parsed.commands.some(part => matchBash(normalizePowerShell(c.parsed.spec).toLowerCase(), part.toLowerCase()))));
            if (hit)
                return { outcome: kind, rule: hit.entry, reason: `PowerShell constituent matched ${kind} rule` };
        }
        if (parsed.opaque || !parsed.commands.length)
            return { outcome: 'unknown', reason: 'PowerShell script block, invocation, expansion or incomplete expression: not analysed further' };
        if (this.mode === 'bypassPermissions')
            return { outcome: 'allow', reason: 'bypassPermissions mode; simple PowerShell command' };
        const uncovered = [];
        let rule;
        for (const part of parsed.commands) {
            const hit = this.firstMatch('allow', c => c.parsed.tool === 'PowerShell' && matchBash(c.parsed.spec === undefined ? undefined : normalizePowerShell(c.parsed.spec).toLowerCase(), part.toLowerCase()));
            if (hit)
                rule = hit.entry;
            else
                uncovered.push(part);
        }
        if (!uncovered.length)
            return { outcome: 'allow', rule, reason: 'each PowerShell constituent has an explicit allow rule (aliases normalised)' };
        if (this.mode === 'dontAsk' || this.settings.denyInsteadOfPrompting)
            return this.promptOrDeny('PowerShell constituents lack allow rules', { uncovered });
        return { outcome: 'unknown', reason: 'PowerShell default classification has not been established by live conformance', uncovered };
    }
    decideBash(command) {
        const forDeny = subcommands(command, false);
        for (const kind of ['deny', 'ask']) {
            for (const sub of forDeny.subs) {
                if (!sub.text)
                    continue;
                const hit = this.firstMatch(kind, c => c.parsed.tool === 'Bash' && matchBash(c.parsed.spec, sub.text));
                if (hit)
                    return { outcome: kind, rule: hit.entry, reason: `"${short(sub.text)}" matched ${kind} rule` };
            }
            // redirect targets are checked like file edits
            for (const sub of forDeny.subs)
                for (const w of sub.writes) {
                    const d = this.decideFile('Write', { file_path: w });
                    if (d.outcome === kind)
                        return { ...d, reason: `writing to ${w}: ${d.reason}` };
                }
        }
        if (this.mode === 'bypassPermissions')
            return { outcome: 'allow', reason: 'bypassPermissions mode' };
        if (command.length > 10000)
            return this.promptOrDeny('commands over 10,000 characters always prompt');
        const forAllow = subcommands(command, true);
        if (forAllow.unparseable)
            return this.promptOrDeny('the command could not be parsed (unclosed quote, trailing && or |), so no allow rule can match');
        const uncovered = [];
        let lastRule;
        let allAuto = true;
        for (const sub of forAllow.subs) {
            for (const w of sub.writes) {
                const d = this.decideFile('Write', { file_path: w });
                if (d.outcome !== 'allow' && d.outcome !== 'auto') {
                    uncovered.push(`> ${w}`);
                }
            }
            if (!sub.text)
                continue;
            const hit = this.firstMatch('allow', c => c.parsed.tool === 'Bash' && matchBash(c.parsed.spec, sub.text));
            if (hit) {
                lastRule = hit.entry;
                allAuto = false;
                continue;
            }
            const ro = this.readOnly(sub.text);
            if (ro === true)
                continue;
            allAuto = false;
            uncovered.push(sub.text);
        }
        const cdElsewhere = forAllow.subs.some(x => /^cd\s+(?!\.\/?$)\S/.test(x.text));
        if (cdElsewhere && forAllow.subs.some(x => /^git\b/.test(x.text) && !this.compiled.some(c => c.entry.kind === 'allow' && !c.parsed.ignored && c.parsed.tool === 'Bash' && matchBash(c.parsed.spec, x.text)))) {
            return this.promptOrDeny('cd into another directory combined with git always prompts', { uncovered: forAllow.subs.filter(x => /^(cd|git)\b/.test(x.text)).map(x => x.text) });
        }
        if (uncovered.length === 0) {
            if (allAuto)
                return { outcome: 'auto', reason: 'read-only command inside the working directory' };
            return { outcome: 'allow', rule: lastRule, reason: forAllow.subs.length > 1 ? 'every part of the command is allowed' : 'matched allow rule' };
        }
        const parts = forAllow.subs.filter(s => s.text).length;
        const reason = parts > 1
            ? `${uncovered.length} of ${parts} parts of this compound command have no allow rule`
            : 'no allow rule matches this command';
        return this.promptOrDeny(reason, { uncovered });
    }
    /** Is a simple command one Claude Code runs without asking? Returns true, or a reason it isn't. */
    readOnly(text) {
        const w = words(text.replace(/\$\((?:[^()]|\([^()]*\))*\)|`[^`]*`/g, '""'));
        const cmd = w[0] ?? '';
        if (cmd === 'git') {
            const sub = w.find((x, i) => i > 0 && !x.startsWith('-'));
            if (!sub || !GIT_READ_ONLY.has(sub))
                return 'not read-only';
            if (sub === 'branch' && w.some(x => /^-(d|D|m|M|c|C)$|^--(delete|move|copy|set-upstream)/.test(x)))
                return 'changes branches';
            if (sub === 'tag' && w.length > 2 && !w.includes('-l') && !w.includes('--list'))
                return 'creates tags';
            if (sub === 'config' && !w.some(x => /^--(get|list|get-all)$|^-l$/.test(x)))
                return 'writes config';
            if (sub === 'remote' && w.length > 2 && !['-v', 'show', 'get-url'].includes(w[2]))
                return 'changes remotes';
            if (w.includes('-C'))
                return 'git -C points at another directory';
        }
        else if (!READ_ONLY_CMDS.has(cmd))
            return 'not read-only';
        if (cmd === 'find' && w.some(x => /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls|files0-from)$/.test(x)))
            return 'find with -exec/-delete always prompts';
        for (const arg of w.slice(1)) {
            if (arg.startsWith('-'))
                continue;
            if (arg.startsWith('/') || arg.startsWith('~') || /^[A-Za-z]:[\\/]/.test(arg) || arg.startsWith('..')) {
                const abs = normalizePath(resolveRecordedPath(this.env.cwd, expandHome(arg, this.env.home, this.env.cwd)));
                if (!this.inWorkDirs(abs))
                    return 'reads outside the working directory';
            }
        }
        return true;
    }
    inWorkDirs(abs) {
        const windows = /^[A-Za-z]:[\\/]|^\\\\|^\/\//.test(this.env.cwd);
        const key = (value) => windows ? normalizePath(value).toLowerCase() : normalizePath(value);
        const p = key(abs);
        return this.workDirs.some(dir => { const d = key(dir); return p === d || p.startsWith(d.endsWith('/') ? d : d + '/'); });
    }
    decideFile(name, input) {
        const raw = input.file_path ?? input.notebook_path ?? input.path ?? this.env.cwd;
        const abs = normalizePath(resolveRecordedPath(this.env.cwd, expandHome(String(raw), this.env.home, this.env.cwd)));
        const isEdit = EDIT_TOOLS.has(name);
        const family = isEdit ? 'Edit' : 'Read';
        const fileMatch = (kind, fam) => (c) => (c.parsed.tool === fam || (fam === 'Edit' && EDIT_TOOLS.has(c.parsed.tool) && c.parsed.tool !== 'Write')) &&
            (c.parsed.spec === undefined || (matchPath(c.parsed.spec, abs, { cwd: this.env.cwd, home: this.env.home, base: c.entry.base, kind }) && !this.negated(c, abs)));
        for (const kind of ['deny', 'ask']) {
            const hit = this.firstMatch(kind, fileMatch(kind, family)) ?? (isEdit && kind === 'deny' ? this.firstMatch('deny', fileMatch('deny', 'Read')) : undefined);
            if (hit)
                return { outcome: kind, rule: hit.entry, reason: `matched ${kind} rule`, path: abs };
        }
        if (isEdit && this.mode === 'plan')
            return { outcome: 'deny', reason: 'plan mode does not edit ordinary project files (documented, not measured)', path: abs };
        const allow = this.firstMatch('allow', fileMatch('allow', family));
        if (allow)
            return { outcome: 'allow', rule: allow.entry, reason: 'matched allow rule', path: abs };
        if (this.mode === 'bypassPermissions')
            return { outcome: 'allow', reason: 'bypassPermissions mode', path: abs };
        const inside = this.inWorkDirs(abs);
        if (!isEdit)
            return inside ? { outcome: 'auto', reason: 'reads inside the working directory need no prompt', path: abs }
                : this.promptOrDeny('reads outside the working directory prompt', { path: abs });
        if (this.mode === 'plan')
            return { outcome: 'deny', reason: 'plan mode does not edit files', path: abs };
        if (this.mode === 'acceptEdits' && inside)
            return { outcome: 'auto', reason: 'acceptEdits mode allows edits in the working directory', path: abs };
        return this.promptOrDeny(inside ? 'file edits prompt in default mode' : 'edits outside the working directory prompt', { path: abs });
    }
    negated(c, abs) {
        if (c.entry.kind === 'allow')
            return false;
        return this.compiled.some(o => o.entry.kind === c.entry.kind && o.entry.file === c.entry.file && o.parsed.tool === c.parsed.tool &&
            o.parsed.spec?.startsWith('!') && matchPath(o.parsed.spec.slice(1), abs, { cwd: this.env.cwd, home: this.env.home, base: o.entry.base, kind: o.entry.kind }));
    }
}
export function prediction(decision, mode, denyInsteadOfPrompting = false) {
    if (decision.outcome === 'unknown')
        return 'UNKNOWN';
    if (decision.outcome === 'unavailable')
        return 'UNAVAILABLE';
    if (decision.outcome === 'deny')
        return decision.rule?.kind === 'deny' ? 'DENY' : 'AUTO_DENY';
    if (decision.outcome === 'ask' || decision.outcome === 'prompt')
        return mode === 'dontAsk' || denyInsteadOfPrompting ? 'AUTO_DENY' : 'REQ';
    return 'ALLOW';
}
function paramMatch(spec, input) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*):(.*)$/s.exec(spec);
    if (!m)
        return false;
    const v = input?.[m[1]];
    if (v === undefined)
        return false;
    const re = new RegExp('^' + m[2].split('*').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 's');
    return re.test(typeof v === 'string' ? v : JSON.stringify(v));
}
export function expandHome(p, home, cwd) {
    if (p === '~')
        return home;
    if (p.startsWith('~/') || p.startsWith('~\\'))
        return resolveRecordedPath(home, p.slice(2));
    return resolveRecordedPath(cwd, p);
}
function short(s, n = 60) {
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
