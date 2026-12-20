import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, relative } from 'node:path';
import { inventory, makeContext } from './inventory.js';
import { setHashProgress } from './hash.js';
import { CONFIG_NAME, effectivePolicy, entryFromItem, globalDir, LOCK_NAME, newLockfile, readLockfile, writeLockfile } from './lockfile.js';
import { compare, runCheck, versionText, fmtDays } from './check.js';
import { diffItem, safeLine } from './diff.js';
import { defaultCacheDir, saveSnapshots } from './snapshot.js';
import { lookupAge } from './registry.js';
import { toSarif } from './sarif.js';
import { daysBetween, makeColors, matchesAny, toPosix, truncate, VERSION } from './util.js';
const HELP = `agent-lockfile ${VERSION}
Use review for a first inventory or only the changes since the reviewed lock.
A lockfile for agent extensions: Claude Code skills, commands, agents, hooks, plugins and
marketplaces, and MCP servers for Claude Code, Codex and Cursor.

Installed plugin: /agent-lockfile:lock-check

Usage: agent-lockfile [command] [options]

Commands:
  list              Show extensions, versions and pin status (default; read-only)
  lock              Write agent-lock.json with a hash of everything found (writes)
  check             Compare with the lockfile; exit 1 on new, changed, removed, unpinned or too-new
                    items, per the policy (read-only; for CI)
  diff [id...]      Show what changed in each new or changed item, flagging risky additions
  accept <id...>    Accept the current state of items into the lockfile (writes). Alias: update.
                    Ids may use * (e.g. 'claude:plugin:*'). --all accepts every change.

Options:
  --global, -g      Home-level extensions (~/.claude, ~/.claude.json, ~/.codex, ~/.agents,
                    ~/.cursor) and a lockfile in ~/.config/agent-lockfile/. Default: the project
                    in --cwd (its .claude/, .mcp.json, .codex/, .agents/, .cursor/) and ./agent-lock.json
  --cwd <dir>       Project folder (default: current folder)
  --lockfile <path> Lockfile path
  --include-local   Include unattributed home skills, commands and agents in a new global lock
                    or list. Project inventories always include local files. Saved locks retain scope.
  --json            Machine-readable output
  --no-color        No colours (NO_COLOR is respected too)
  --force           lock: overwrite an existing lockfile
  --no-snapshot     lock/accept: do not keep text copies in the local cache (diff then shows
                    which files changed, not the lines)
  --cache-dir <dir> Where text copies are kept (selected folder shown below)
  --all             accept: accept every change
  --verbose         list/diff: show more detail
  --home <dir>      Home folder to read (default: your home)
  -h, --help        This help
  -v, --version     Version

Exit codes: 0 ok, 1 check failed (or nothing to accept), 2 usage error or no lockfile.
Global default: installed plugins, marketplaces, synced/manifest-backed skills, hooks and MCP.
Online registry checks and SARIF are deferred; this CLI performs no network requests.
Docs: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile`;
export function parseArgs(argv) {
    const o = {
        command: '', positional: [], global: false, includeLocal: false, online: false, registry: 'https://registry.npmjs.org', pypi: 'https://pypi.org',
        json: false, sarif: false, force: false, snapshot: true, hook: false, all: false, verbose: false, help: false, version: false,
    };
    const need = (i, name) => {
        if (i >= argv.length || argv[i].startsWith('--'))
            throw new UsageError(`${name} needs a value`);
        return argv[i];
    };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        switch (a) {
            case '--global':
            case '-g':
                o.global = true;
                break;
            case '--include-local':
                o.includeLocal = true;
                break;
            case '--cwd':
                o.cwd = need(++i, a);
                break;
            case '--home':
                o.home = need(++i, a);
                break;
            case '--lockfile':
                o.lockfile = need(++i, a);
                break;
            case '--online':
            case '--registry':
            case '--pypi':
            case '--sarif': throw new UsageError(`${a} is deferred; this release checks local inventory only`);
            case '--json':
                o.json = true;
                break;
            case '--no-color':
                o.color = false;
                break;
            case '--color':
                o.color = true;
                break;
            case '--force':
                o.force = true;
                break;
            case '--no-snapshot':
                o.snapshot = false;
                break;
            case '--cache-dir':
                o.cacheDir = need(++i, a);
                break;
            case '--hook':
                o.hook = true;
                break;
            case '--all':
                o.all = true;
                break;
            case '--verbose':
                o.verbose = true;
                break;
            case '-h':
            case '--help':
                o.help = true;
                break;
            case '-v':
            case '--version':
                o.version = true;
                break;
            default:
                if (a.startsWith('-'))
                    throw new UsageError(`unknown option ${a}`);
                if (!o.command)
                    o.command = a;
                else
                    o.positional.push(a);
        }
    }
    if (o.command === 'update')
        o.command = 'accept';
    if (!o.command)
        o.command = o.hook ? 'check' : 'list';
    if (!['list', 'lock', 'check', 'diff', 'accept', 'review', 'help'].includes(o.command))
        throw new UsageError(`unknown command "${o.command}"`);
    return o;
}
class UsageError extends Error {
}
function setup(o, io, mode, cwdOverride) {
    const home = resolve(o.home ?? io.env.HOME ?? io.env.USERPROFILE ?? homedir());
    const cwd = resolve(cwdOverride ?? o.cwd ?? process.cwd());
    const m = mode ?? (o.global ? 'global' : 'project');
    const gdir = globalDir(home, io.env, o.home !== undefined);
    const lockPath = o.lockfile && !mode ? resolve(o.lockfile) : m === 'global' ? join(gdir, LOCK_NAME) : join(cwd, LOCK_NAME);
    const configPath = join(m === 'global' ? gdir : resolve(lockPath, '..'), CONFIG_NAME);
    const read = readLockfile(lockPath);
    if (read === 'invalid')
        return `${lockPath} is not a valid agent-lock.json`;
    const includeLocal = m === 'project' || o.includeLocal || (read && o.command !== 'lock' ? read.inventory?.includeLocal ?? true : false);
    const ctx = makeContext({ mode: m, home, cwd, env: o.home === undefined ? io.env : {}, includeLocal });
    const { policy } = effectivePolicy(read, configPath);
    const colorOn = o.color ?? (!io.env.NO_COLOR && !o.json && !!io.isTTY);
    if (io.isTTY && !o.json && !o.sarif && !o.hook)
        io.err('agent-lockfile: reading configuration and hashing extension files...');
    // Piped runs get no TTY progress. If hashing is still going after ~1.5 s, write ONE line to stderr (never stdout).
    let items;
    if (!io.isTTY && !o.hook) {
        const clock = io.clock ?? Date.now;
        const started = clock();
        let said = false;
        setHashProgress(() => {
            if (!said && clock() - started >= 1500) {
                said = true;
                io.err('agent-lockfile: hashing files...');
            }
        });
        try {
            items = inventory(ctx);
        }
        finally {
            setHashProgress(undefined);
        }
    }
    else {
        items = inventory(ctx);
    }
    return {
        ctx, lockPath, configPath,
        cacheDir: o.cacheDir ? resolve(o.cacheDir) : defaultCacheDir(home, io.env, o.home !== undefined),
        lock: read, policy, items, c: makeColors(colorOn), now: io.now ?? new Date(),
    };
}
function shownPath(s, abs) {
    const rel = relative(s.ctx.cwd, abs);
    if (!rel.startsWith('..'))
        return toPosix(rel);
    const h = relative(s.ctx.home, abs);
    return h.startsWith('..') ? toPosix(abs) : '~/' + toPosix(h);
}
const AGENT_LABEL = { claude: 'Claude Code', codex: 'Codex', cursor: 'Cursor' };
function pinText(item, c) {
    const p = item.pin;
    if (!p)
        return '';
    switch (p.status) {
        case 'pinned': return c.green(`pinned${p.version ? ' ' + truncate(p.version, 16) : ''}`);
        case 'tag': return c.yellow(`tag ${p.version} (not a digest)`);
        case 'unpinned': return c.red(`UNPINNED: ${p.reason}`);
        case 'remote': return c.dim('remote (version not pinnable)');
        case 'disabled': return c.dim('disabled');
        default: return c.dim(p.status);
    }
}
function itemDetail(item, c) {
    const parts = [];
    if (item.kind === 'mcp') {
        parts.push(truncate(item.launch?.display ?? '', 60), pinText(item, c));
    }
    else {
        const v = versionText(item.version, item.ref);
        if (v)
            parts.push(v);
        if (item.files && item.kind !== 'plugin-ref' && item.kind !== 'marketplace-ref') {
            const n = Object.keys(item.files).length;
            parts.push(`${n} file${n === 1 ? '' : 's'}`);
        }
        if (item.source && item.kind !== 'plugin')
            parts.push(c.dim(truncate(item.source, 50)));
        if (item.kind === 'marketplace' && item.autoUpdate)
            parts.push(c.yellow('auto-update on'));
        if (item.kind === 'marketplace-ref')
            parts.push(pinText(item, c));
        if (item.capabilities.hooks.length)
            parts.push(`${item.capabilities.hooks.length} hook${item.capabilities.hooks.length > 1 ? 's' : ''}`);
        if (item.capabilities.mcpServers.length)
            parts.push(`${item.capabilities.mcpServers.length} MCP server${item.capabilities.mcpServers.length > 1 ? 's' : ''}`);
        const high = (item.findings ?? []).filter(f => f.severity === 'high');
        if (high.length)
            parts.push(c.red(`${high.length} high-risk pattern${high.length > 1 ? 's' : ''}: ${[...new Set(high.map(f => f.rule))].join(', ')}`));
    }
    if (item.hash === 'missing')
        parts.push(c.red('folder missing'));
    else
        parts.push(c.dim(item.hash.replace('sha256-', 'sha256:').slice(0, 15)));
    return parts.filter(Boolean).join('  ');
}
function header(s, verb) {
    const where = s.ctx.mode === 'global' ? 'global (home folder)' : `project ${shownPath(s, s.ctx.cwd) || '.'}`;
    const lock = s.lock ? `${shownPath(s, s.lockPath)} (${Object.keys(s.lock.items).length} locked)` : `no lockfile at ${shownPath(s, s.lockPath)}`;
    return `${s.c.bold('agent-lockfile')} ${verb} · ${where} · ${lock}`;
}
function cmdList(s, o, io) {
    const changes = new Map(compare(s.items, s.lock).map(c => [c.id, c]));
    if (o.json) {
        io.out(JSON.stringify({
            mode: s.ctx.mode, includeLocal: s.ctx.includeLocal !== false, lockfile: s.lock ? s.lockPath : null,
            items: s.items.map(i => ({
                id: i.id, agent: i.agent, kind: i.kind, scope: i.scope, name: i.name, path: i.path, version: i.version, ref: i.ref, source: i.source,
                hash: i.hash, pin: i.pin, launch: i.launch, autoUpdate: i.autoUpdate, capabilities: i.capabilities,
                risks: (i.findings ?? []).map(f => ({ rule: f.rule, severity: f.severity, file: f.file, line: f.line })),
                status: s.lock ? changes.get(i.id)?.status : undefined,
            })),
            removed: s.lock ? [...changes.values()].filter(c => c.status === 'removed').map(c => c.id) : [],
        }, null, 2));
        return 0;
    }
    const { c } = s;
    io.out(header(s, 'list'));
    if (!s.items.length) {
        io.out('');
        io.out(s.ctx.mode === 'project'
            ? 'No agent extensions found in this project (.claude/, .mcp.json, .codex/config.toml, .agents/skills, .cursor/). Try --global for your home folder.'
            : 'No agent extensions found in your home folder.');
        return 0;
    }
    for (const agent of ['claude', 'codex', 'cursor']) {
        const rows = s.items.filter(i => i.agent === agent);
        if (!rows.length)
            continue;
        io.out('');
        io.out(c.bold(`${AGENT_LABEL[agent]} (${rows.length})`));
        for (const i of rows) {
            const st = s.lock ? changes.get(i.id)?.status : undefined;
            const tag = st === 'unchanged' ? c.green('locked ') : st === 'new' ? c.yellow('NEW    ') : st === 'changed' ? c.red('CHANGED') : c.dim('-      ');
            const name = i.id.split(':').slice(3).join(':') || i.name;
            io.out(`  ${tag} ${i.kind.padEnd(15)} ${i.scope.padEnd(7)} ${truncate(name, 34).padEnd(34)} ${itemDetail(i, c)}`);
        }
    }
    const removed = [...changes.values()].filter(x => x.status === 'removed');
    if (removed.length) {
        io.out('');
        io.out(c.bold(`In the lockfile but not found (${removed.length})`));
        for (const r of removed)
            io.out(`  ${c.red('REMOVED')} ${r.id}`);
    }
    const unpinned = s.items.filter(i => i.kind === 'mcp' && i.pin?.status === 'unpinned' && !i.disabled).length;
    io.out('');
    io.out(`${s.items.length} item${s.items.length === 1 ? '' : 's'}${unpinned ? `, ${c.red(`${unpinned} unpinned MCP server${unpinned > 1 ? 's' : ''}`)}` : ''}. ` +
        (s.lock ? 'Run `agent-lockfile check` to compare with the lockfile.' : `Run \`agent-lockfile lock${s.ctx.mode === 'global' ? ' --global' : ''}\` to write ${s.ctx.mode === 'global' ? 'a lockfile' : 'agent-lock.json'}.`));
    return 0;
}
function cmdLock(s, o, io) {
    if (s.lock && !o.force) {
        io.err(`${shownPath(s, s.lockPath)} already exists. Use \`agent-lockfile accept <id>\` to accept changes, or \`lock --force\` to re-lock everything.`);
        return 1;
    }
    const lock = s.lock ? { ...s.lock, items: {} } : newLockfile(s.ctx.mode);
    lock.inventory = { includeLocal: s.ctx.includeLocal !== false };
    for (const i of s.items)
        lock.items[i.id] = entryFromItem(i, s.lock?.items[i.id], s.now);
    writeLockfile(s.lockPath, lock);
    const saved = o.snapshot ? s.items.reduce((n, i) => n + saveSnapshots(i, s.cacheDir), 0) : 0;
    if (o.json) {
        io.out(JSON.stringify({ written: s.lockPath, items: s.items.length, snapshotsSaved: saved, cacheDir: o.snapshot ? s.cacheDir : null }, null, 2));
        return 0;
    }
    io.out(`Wrote ${shownPath(s, s.lockPath)} with ${s.items.length} item${s.items.length === 1 ? '' : 's'}.`);
    if (o.snapshot)
        io.out(s.c.dim(`Saved ${saved} text cop${saved === 1 ? 'y' : 'ies'} to ${shownPath(s, s.cacheDir)} so \`diff\` can show changed lines (--no-snapshot to skip).`));
    const unpinned = s.items.filter(i => i.kind === 'mcp' && i.pin?.status === 'unpinned' && !i.disabled);
    if (unpinned.length)
        io.out(s.c.yellow(`${unpinned.length} MCP server${unpinned.length > 1 ? 's are' : ' is'} unpinned; \`check\` will fail until ${unpinned.length > 1 ? 'they are' : 'it is'} pinned (or the policy allows it).`));
    return 0;
}
async function ages(s, o, io) {
    if (!o.online)
        return undefined;
    const fetcher = io.fetch ?? globalThis.fetch;
    const out = new Map();
    await Promise.all(s.items.filter(i => i.kind === 'mcp' && i.pin && !i.disabled).map(async (i) => {
        const r = await lookupAge(i.pin, { fetch: fetcher, registry: o.registry, pypi: o.pypi });
        if (r)
            out.set(i.id, r);
    }));
    return out;
}
function printFindings(s, r, io, verbose) {
    const { c } = s;
    for (const f of r.findings) {
        if (f.level === 'info' && !verbose && f.code !== 'age-not-checked')
            continue;
        const mark = f.level === 'error' ? c.red('✗') : f.level === 'warn' ? c.yellow('!') : c.dim('i');
        const label = f.level === 'error' ? c.red(f.code.padEnd(12)) : f.level === 'warn' ? c.yellow(f.code.padEnd(12)) : c.dim(f.code.padEnd(12));
        if (f.id === '*') {
            io.out(`${mark} ${c.dim(f.message)}`);
            continue;
        }
        io.out(`${mark} ${label} ${c.bold(f.id)}${f.path ? c.dim(`  (${f.path})`) : ''}`);
        for (const line of wrap(f.message, 92))
            io.out(`    ${line}`);
    }
}
function wrap(text, width) {
    const out = [];
    let cur = '';
    for (const word of text.split(' ')) {
        if (cur && cur.length + 1 + word.length > width) {
            out.push(cur);
            cur = '  ' + word;
        }
        else
            cur = cur ? `${cur} ${word}` : word;
    }
    if (cur)
        out.push(cur);
    return out;
}
async function cmdCheck(s, o, io) {
    if (!s.lock) {
        const msg = `No lockfile at ${shownPath(s, s.lockPath)}. Run \`agent-lockfile lock${s.ctx.mode === 'global' ? ' --global' : ''}\` first.`;
        if (o.json)
            io.out(JSON.stringify({ ok: false, error: msg }, null, 2));
        else
            io.err(msg);
        return 2;
    }
    const r = runCheck(s.items, s.lock, s.policy, { now: s.now, ages: await ages(s, o, io), online: o.online });
    if (o.sarif) {
        io.out(JSON.stringify(toSarif(r.findings, shownPath(s, s.lockPath)), null, 2));
        return r.errors ? 1 : 0;
    }
    if (o.json) {
        io.out(JSON.stringify({ ok: r.errors === 0, errors: r.errors, warnings: r.warnings, counts: r.counts, policy: s.policy, findings: r.findings }, null, 2));
        return r.errors ? 1 : 0;
    }
    const { c } = s;
    io.out(header(s, 'check'));
    io.out(c.dim(`policy: minAgeDays ${s.policy.minAgeDays} (${s.policy.minAgeAppliesTo.join(', ')}), pinned MCP ${s.policy.requirePinnedMcp ? 'required' : 'not required'}${s.policy.ignore.length ? `, ${s.policy.ignore.length} ignore pattern${s.policy.ignore.length > 1 ? 's' : ''}` : ''}`));
    io.out('');
    printFindings(s, r, io, o.verbose);
    const { counts } = r;
    io.out('');
    const tally = `${counts.unchanged} unchanged, ${counts.changed} changed, ${counts.new} new, ${counts.removed} removed${counts.ignored ? `, ${counts.ignored} ignored` : ''}`;
    if (r.errors) {
        io.out(`${c.red(c.bold(`FAIL`))} ${r.errors} error${r.errors > 1 ? 's' : ''}, ${r.warnings} warning${r.warnings === 1 ? '' : 's'} (${tally}).`);
        io.out(`Review with \`agent-lockfile diff${s.ctx.mode === 'global' ? ' --global' : ''}\`, then \`agent-lockfile accept <id>\` the changes you trust.`);
    }
    else {
        io.out(`${c.green(c.bold('OK'))} ${tally}${r.warnings ? `; ${r.warnings} warning${r.warnings > 1 ? 's' : ''}` : ''}.`);
    }
    return r.errors ? 1 : 0;
}
function printDiff(s, d, io, verbose) {
    const { c } = s;
    const mark = d.status === 'new' ? c.yellow('+ new    ') : d.status === 'removed' ? c.red('- removed') : c.cyan('~ changed');
    io.out(`${mark} ${c.bold(d.id)}${d.path ? c.dim(`  (${d.path})`) : ''}`);
    if (d.version)
        io.out(d.status === 'new' ? `    version: ${d.version.to}` : `    version: ${d.version.from ?? '(none)'} -> ${d.version.to ?? '(none)'}`);
    if (d.launch && d.status !== 'removed')
        io.out(`    launch: ${d.launch.from ? `${d.launch.from} -> ` : ''}${d.launch.to ?? '(none)'}`);
    if (d.status === 'removed')
        return;
    const f = d.files;
    const fileBits = [...f.changed.map(x => `~ ${x}`), ...f.added.map(x => `+ ${x}`), ...f.removed.map(x => `- ${x}`)];
    if (fileBits.length && d.status === 'changed') {
        const show = verbose ? fileBits : fileBits.slice(0, 12);
        io.out(`    files: ${show.join('  ')}${fileBits.length > show.length ? `  … ${fileBits.length - show.length} more` : ''}`);
    }
    else if (d.status === 'new' && f.added.length && d.kind !== 'mcp') {
        io.out(`    ${f.added.length} file${f.added.length > 1 ? 's' : ''}`);
    }
    for (const r of d.risks.slice(0, verbose ? 100 : 12)) {
        const sev = r.severity === 'high' ? c.red('HIGH  ') : r.severity === 'medium' ? c.yellow('MEDIUM') : c.dim('LOW   ');
        io.out(`    ${sev} ${r.rule.padEnd(21)} ${r.file}:${r.line}  ${c.dim(safeLine(r.text))}`);
    }
    if (d.risks.length > 12 && !verbose)
        io.out(c.dim(`    … ${d.risks.length - 12} more (use --verbose)`));
    for (const h of d.hosts)
        io.out(`    ${c.yellow('new host')}  ${h}`);
    for (const h of d.hooks.added)
        io.out(`    ${c.yellow('+ hook')}    ${safeLine(h)}`);
    for (const h of d.hooks.removed)
        io.out(`    - hook    ${h}`);
    for (const t of d.allowedTools.added)
        io.out(`    ${c.yellow('+ allowed tool')} ${t}`);
    for (const t of d.allowedTools.removed)
        io.out(`    - allowed tool ${t}`);
    for (const m of d.mcpServers.added)
        io.out(`    ${c.yellow('+ MCP server')} ${safeLine(m)}`);
    for (const m of d.mcpServers.removed)
        io.out(`    - MCP server ${m}`);
    for (const t of d.textDiffs) {
        if (!t.lines) {
            io.out(c.dim(`    ${t.file}: ${t.note}`));
            continue;
        }
        io.out(`    ${c.bold(`--- ${t.file}`)}`);
        for (const line of t.lines) {
            const txt = safeLine(line);
            io.out('    ' + (line.startsWith('+') ? c.green(txt) : line.startsWith('-') ? c.red(txt) : line.startsWith('@@') ? c.cyan(txt) : c.dim(txt)));
        }
    }
}
function cmdDiff(s, o, io) {
    if (!s.lock) {
        io.err(`No lockfile at ${shownPath(s, s.lockPath)}. Run \`agent-lockfile lock\` first; until then everything is new.`);
        return 2;
    }
    let changes = compare(s.items, s.lock).filter(c => c.status !== 'unchanged' && !matchesAny(c.id, s.policy.ignore));
    if (o.positional.length)
        changes = changes.filter(c => matchesAny(c.id, o.positional));
    const diffs = changes.map(c => diffItem(c, s.cacheDir));
    if (o.json) {
        io.out(JSON.stringify({ changes: diffs.map(d => ({ ...d, risks: d.risks.map(r => ({ ...r, text: safeLine(r.text) })), textDiffs: d.textDiffs.map(t => ({ ...t, lines: t.lines?.map(safeLine) ?? null })) })) }, null, 2));
        return 0;
    }
    io.out(header(s, 'diff'));
    if (!diffs.length) {
        io.out('');
        io.out('No changes since the lockfile.');
        return 0;
    }
    for (const d of diffs) {
        io.out('');
        printDiff(s, d, io, o.verbose);
    }
    io.out('');
    io.out(`Accept with \`agent-lockfile accept <id>\`${s.ctx.mode === 'global' ? ' --global' : ''} (or --all).`);
    return 0;
}
function cmdAccept(s, o, io) {
    if (!s.lock) {
        io.err(`No lockfile at ${shownPath(s, s.lockPath)}. Run \`agent-lockfile lock\` first.`);
        return 2;
    }
    if (!o.all && !o.positional.length)
        throw new UsageError('accept needs item ids (globs allowed) or --all');
    const pending = compare(s.items, s.lock).filter(c => c.status !== 'unchanged');
    const chosen = o.all ? pending : pending.filter(c => matchesAny(c.id, o.positional));
    if (!chosen.length) {
        const msg = pending.length ? `No pending change matches ${o.positional.join(' ')}. Pending: ${pending.map(p => p.id).join(', ')}` : 'Nothing to accept: everything matches the lockfile.';
        if (o.json)
            io.out(JSON.stringify({ accepted: [], message: msg }, null, 2));
        else
            io.err(msg);
        return pending.length ? 1 : 0;
    }
    const lock = { ...s.lock, items: { ...s.lock.items } };
    lock.inventory = { includeLocal: s.ctx.includeLocal !== false };
    let saved = 0;
    const young = [];
    for (const ch of chosen) {
        if (ch.status === 'removed') {
            delete lock.items[ch.id];
            continue;
        }
        const e = entryFromItem(ch.item, ch.entry, s.now);
        lock.items[ch.id] = e;
        if (o.snapshot)
            saved += saveSnapshots(ch.item, s.cacheDir);
        const days = daysBetween(new Date(e.firstSeen), s.now);
        if (s.policy.minAgeDays > 0 && s.policy.minAgeAppliesTo.includes(e.kind) && e.kind !== 'mcp' && days < s.policy.minAgeDays && !matchesAny(ch.id, s.policy.minAgeExempt)) {
            young.push(`${ch.id} (first seen ${fmtDays(days)} ago)`);
        }
    }
    writeLockfile(s.lockPath, lock);
    if (o.json) {
        io.out(JSON.stringify({ written: s.lockPath, accepted: chosen.map(c => ({ id: c.id, status: c.status })), tooNew: young }, null, 2));
        return 0;
    }
    for (const ch of chosen)
        io.out(`${ch.status === 'removed' ? s.c.red('dropped ') : s.c.green('accepted')} ${ch.id} ${s.c.dim(`(${ch.status})`)}`);
    io.out(`Wrote ${shownPath(s, s.lockPath)}.`);
    io.out(`Commit ${shownPath(s, s.lockPath)} after reviewing this update.`);
    io.out(o.snapshot ? `Saved ${saved} text copies to ${shownPath(s, s.cacheDir)}; keep this local cache private, outside commits.` : `No new text copies saved (--no-snapshot). Cache location: ${shownPath(s, s.cacheDir)}. Diff can compare hashes but cannot show new saved lines.`);
    if (young.length)
        io.out(s.c.yellow(`Under the ${s.policy.minAgeDays}-day minimum age, \`check\` keeps failing for: ${young.join('; ')}.`));
    return 0;
}
/** SessionStart hook: quiet when all is well; one warning line (systemMessage) when a lockfile no longer matches. Never blocks. */
function cmdHook(o, io) {
    try {
        let cwd = o.cwd;
        if (!cwd && io.stdin) {
            try {
                const input = JSON.parse(io.stdin() || '{}');
                if (typeof input.cwd === 'string')
                    cwd = input.cwd;
            }
            catch { /* no input */ }
        }
        const problems = [];
        for (const mode of ['project', 'global']) {
            const s = setupIfLocked(o, io, mode, cwd);
            if (!s)
                continue;
            const r = runCheck(s.items, s.lock, s.policy, { now: s.now, online: false });
            // Only drift from the lockfile; pinning and age findings are for `check` in CI, not every session.
            const errs = r.findings.filter(f => f.level === 'error' && (f.code === 'new' || f.code === 'changed' || f.code === 'removed'));
            if (!errs.length)
                continue;
            const ids = [...new Set(errs.map(f => `${f.id} (${f.code})`))];
            if (!ids.length)
                continue;
            problems.push(`${mode === 'global' ? 'home' : 'project'}: ${ids.slice(0, 3).join(', ')}${ids.length > 3 ? ` and ${ids.length - 3} more` : ''}`);
        }
        if (problems.length) {
            io.out(JSON.stringify({ systemMessage: `agent-lockfile: agent extensions no longer match the lockfile. ${problems.join('; ')}. Run /agent-lockfile:lock-check to review before you rely on them.` }));
        }
    }
    catch { /* a hook must never break the session */ }
    return 0;
}
function setupIfLocked(o, io, mode, cwd) {
    // Cheap test first: no lockfile, no work.
    const home = resolve(o.home ?? io.env.HOME ?? io.env.USERPROFILE ?? homedir());
    const path = mode === 'global' ? join(globalDir(home, io.env, o.home !== undefined), LOCK_NAME) : join(resolve(cwd ?? process.cwd()), LOCK_NAME);
    const r = readLockfile(path);
    if (!r || r === 'invalid')
        return undefined;
    const s = setup({ ...o, lockfile: undefined }, io, mode, cwd);
    return typeof s === 'string' ? undefined : s;
}
export async function run(argv, io) {
    let o;
    try {
        o = parseArgs(argv);
    }
    catch (e) {
        if (e instanceof UsageError) {
            io.err(`agent-lockfile: ${e.message}. See --help.`);
            return 2;
        }
        throw e;
    }
    if (o.version) {
        io.out(VERSION);
        return 0;
    }
    if (o.help || o.command === 'help') {
        const home = resolve(o.home ?? io.env.HOME ?? io.env.USERPROFILE ?? homedir());
        const cache = o.cacheDir ? resolve(o.cacheDir) : defaultCacheDir(home, io.env, o.home !== undefined);
        io.out(`${HELP}\nSnapshot folder for this run: ${cache}\nSnapshots can hold extension text; keep them private.`);
        return 0;
    }
    if (o.hook)
        return cmdHook(o, io);
    const s = setup(o, io);
    if (typeof s === 'string') {
        io.err(`agent-lockfile: ${s}`);
        return 2;
    }
    try {
        switch (o.command) {
            case 'review': {
                if (!s.lock) {
                    const result = cmdList(s, o, io);
                    if (!o.json)
                        io.out(`Save reviewed list? This would write ${shownPath(s, s.lockPath)}. Cancel leaves it absent. Use the plugin choices or explicitly run agent-lockfile lock.`);
                    return result;
                }
                return cmdDiff(s, o, io);
            }
            case 'list': return cmdList(s, o, io);
            case 'lock': return cmdLock(s, o, io);
            case 'check': return await cmdCheck(s, o, io);
            case 'diff': return cmdDiff(s, o, io);
            case 'accept': return cmdAccept(s, o, io);
        }
    }
    catch (e) {
        if (e instanceof UsageError) {
            io.err(`agent-lockfile: ${e.message}. See --help.`);
            return 2;
        }
        throw e;
    }
    return 0;
}
export function processIO() {
    return {
        env: process.env,
        out: s => process.stdout.write(s + '\n'),
        err: s => process.stderr.write(s + '\n'),
        stdin: () => (process.stdin.isTTY ? '' : readFileSync(0, 'utf8')),
        isTTY: !!process.stdout.isTTY,
        // Fixed clock for reproducible demos and tests.
        now: process.env.AGENT_LOCKFILE_NOW ? new Date(process.env.AGENT_LOCKFILE_NOW) : undefined,
    };
}
