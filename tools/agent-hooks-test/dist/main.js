import { existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { DEAD_CLAUDE_TOOLS, eventInfo, eventsFor, OLD_CLAUDE_TOOL_NAMES } from './events.js';
import { exercise, prepareEvent, prepareRawEvent, readEventFile } from './exercise.js';
import { lint } from './lint.js';
import { matchHooks } from './match.js';
import { gatherEvidence } from './evidence.js';
import { testMatcher } from './matcher.js';
import { redact, redactDeep, snippet } from './redact.js';
import { buildEvent, findSample, SAMPLES } from './samples.js';
import { loadHooks, sourceLabel, CLAUDE_SOURCES, CODEX_SOURCES } from './sources.js';
import { DEFAULT_SPEC_SOURCES, junit, prepareSpecEvent, runSpec, starterSpec, validateSpec } from './spec.js';
import { VERSION } from './version.js';
const HELP = `agent-hooks-test ${VERSION}
Check that your Claude Code and Codex hooks fire, match the right tools, and decide what you expect.

Installed plugin: /agent-hooks-test:test-hooks

Usage: agent-hooks-test [command] [options]

Read-only commands (default: check):
  check                         list hooks and lint them
  list                          every hook: source file, event, matcher, command, timeout
  match <event> [tool|value]    which hooks would fire; --why also shows each hook that does not, and why
        [--input JSON] [--sample NAME] [--why]
  lint                          matchers that never match, unknown events, missing scripts and
        [--codex-compat]        programs, bad timeouts, the Edit-without-Bash guard gap
        [--strict]              (exit 1 on errors; --strict also on warnings)
  samples [NAME]                list the built-in sample events, or print one as JSON

Commands that run your hook commands (opt-in):
  run [SAMPLE...]               feed sample events to the matching hooks and report exit code,
        [--event E --tool T --input JSON] [--event-file FILE]   time, decision, stderr, bad JSON;
        [--dry-run]                   it prints the commands first; --dry-run prints them and runs nothing
  test [SPEC]                   CI mode: check hooks.test.json expectations, exit 1 on mismatch

Options:
  --cwd DIR          project folder (default: current folder)
  --home DIR         home folder (default: your home)
  --claude-dir DIR   Claude Code config folder (default: $CLAUDE_CONFIG_DIR or ~/.claude)
  --codex-home DIR   Codex folder (default: $CODEX_HOME or ~/.codex)
  --managed-dir DIR  managed settings folder, or "none"
  --file FILE        only read this hooks.json / settings.json / config.toml (repeatable)
  --plugin-root DIR  CLAUDE_PLUGIN_ROOT for --file
  --agent A          claude, codex or all (default all; test uses the spec's "agent", default claude)
  --sources LIST     comma list: managed,user,project,local,plugin,plugin-dev,codex-user,...
  --mode MODE        permission_mode in sample events (default "default")
  --max-timeout SEC  cap each hook's timeout when running (default 60)
  --evidence         count tool names in recent Claude transcripts (default 14 days; writes a local cache)
  --days N           evidence window in days; implies --evidence
  --all-projects     include every Claude transcript project folder; implies --evidence
  --verbose          with --evidence, list tools used that no PreToolUse hook covers
  --no-cache         with --evidence, skip the local evidence cache write
  --json             machine-readable output
  --no-color         plain output (NO_COLOR is respected)
  -h, --help         this help
  -v, --version      version

Extras (opt-in):
  init [FILE] [--force]         write a starter hooks.test.json
  --junit FILE|-                write JUnit XML for test (FILE is written only with this flag)

Docs: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-hooks-test`;
class UsageError extends Error {
}
const COMMANDS = new Set(['check', 'list', 'match', 'lint', 'run', 'test', 'init', 'samples', 'help']);
function parseArgs(argv) {
    const home = homedir();
    const o = {
        cmd: 'check', pos: [], json: false, color: !process.env.NO_COLOR && !!process.stdout.isTTY,
        env: {
            home, cwd: process.cwd(), platform: process.platform,
            claudeDir: process.env.CLAUDE_CONFIG_DIR || join(home, '.claude'),
            codexHome: process.env.CODEX_HOME || join(home, '.codex'),
        },
        force: false, strict: false, codexCompat: false, agentGiven: false, sourcesGiven: false,
        evidence: false, days: 14, allProjects: false, verbose: false, cache: true, why: false, dryRun: false,
    };
    let claudeDirSet = false;
    let codexHomeSet = false;
    const files = [];
    const need = (i, flag) => {
        const v = argv[i + 1];
        if (v === undefined)
            throw new UsageError(`${flag} needs a value`);
        return v;
    };
    let cmdSet = false;
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        const [flag, inline] = a.startsWith('--') && a.includes('=') ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a, undefined];
        const val = () => (inline !== undefined ? inline : need(i++, flag));
        switch (flag) {
            case '-h':
            case '--help':
                o.cmd = 'help';
                cmdSet = true;
                break;
            case '-v':
            case '--version':
                o.cmd = 'version';
                cmdSet = true;
                break;
            case '--json':
                o.json = true;
                break;
            case '--no-color':
                o.color = false;
                break;
            case '--color':
                o.color = true;
                break;
            case '--cwd':
            case '--project':
                o.env.cwd = resolve(val());
                break;
            case '--home':
                o.env.home = resolve(val());
                break;
            case '--claude-dir':
                o.env.claudeDir = resolve(val());
                claudeDirSet = true;
                break;
            case '--codex-home':
                o.env.codexHome = resolve(val());
                codexHomeSet = true;
                break;
            case '--managed-dir': {
                const v = val();
                o.env.managedDir = v === 'none' ? null : resolve(v);
                break;
            }
            case '--codex-system-dir': {
                const v = val();
                o.env.codexSystemDir = v === 'none' ? null : resolve(v);
                break;
            }
            case '--file':
                files.push(val());
                break;
            case '--plugin-root':
                o.env.pluginRoot = val();
                break;
            case '--agent': {
                const v = val();
                if (v === 'all')
                    o.env.agents = ['claude', 'codex'];
                else if (v === 'claude' || v === 'codex')
                    o.env.agents = [v];
                else
                    throw new UsageError('--agent must be claude, codex or all');
                o.agentGiven = true;
                break;
            }
            case '--sources': {
                const list = val().split(',').map(s => s.trim()).filter(Boolean);
                const known = [...CLAUDE_SOURCES, ...CODEX_SOURCES];
                for (const s of list)
                    if (!known.includes(s))
                        throw new UsageError(`unknown source "${s}" (${known.join(', ')})`);
                o.env.sources = list;
                o.sourcesGiven = true;
                break;
            }
            case '--input':
                o.input = val();
                break;
            case '--sample':
                o.sample = val();
                break;
            case '--event':
                o.event = val();
                break;
            case '--tool':
                o.tool = val();
                break;
            case '--event-file':
                o.eventFile = val();
                break;
            case '--junit':
                o.junit = val();
                break;
            case '--force':
                o.force = true;
                break;
            case '--strict':
                o.strict = true;
                break;
            case '--codex-compat':
                o.codexCompat = true;
                break;
            case '--evidence':
                o.evidence = true;
                break;
            case '--days': {
                const n = Number(val());
                if (!(n > 0))
                    throw new UsageError('--days must be a positive number');
                o.days = n;
                o.evidence = true;
                break;
            }
            case '--all-projects':
                o.allProjects = true;
                o.evidence = true;
                break;
            case '--no-cache':
                o.cache = false;
                break;
            case '--verbose':
                o.verbose = true;
                break;
            case '--why':
                o.why = true;
                break;
            case '--dry-run':
                o.dryRun = true;
                break;
            case '--mode':
                o.mode = val();
                break;
            case '--max-timeout': {
                const n = Number(val());
                if (!(n > 0))
                    throw new UsageError('--max-timeout must be a positive number of seconds');
                o.maxTimeout = n;
                break;
            }
            default:
                if (a.startsWith('-') && a !== '-')
                    throw new UsageError(`unknown option ${a}`);
                if (!cmdSet && COMMANDS.has(a)) {
                    o.cmd = a;
                    cmdSet = true;
                }
                else
                    o.pos.push(a);
        }
    }
    if (!claudeDirSet && o.env.home !== homedir())
        o.env.claudeDir = join(o.env.home, '.claude');
    if (!codexHomeSet && o.env.home !== homedir())
        o.env.codexHome = join(o.env.home, '.codex');
    if (files.length)
        o.env.files = files;
    return o;
}
// ---------- output helpers ----------
let C = { red: '', green: '', yellow: '', cyan: '', magenta: '', dim: '', bold: '', reset: '' };
function setColor(on) {
    C = on
        ? { red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', cyan: '\x1b[36m', magenta: '\x1b[35m', dim: '\x1b[2m', bold: '\x1b[1m', reset: '\x1b[0m' }
        : { red: '', green: '', yellow: '', cyan: '', magenta: '', dim: '', bold: '', reset: '' };
}
let ENV;
function shortPath(p) {
    if (!p)
        return p;
    const cwd = ENV.cwd;
    if (p === cwd)
        return '.';
    if (p.startsWith(cwd + sep))
        return relative(cwd, p);
    if (p.startsWith(ENV.home + sep))
        return '~' + p.slice(ENV.home.length).replace(/\\/g, '/');
    return p;
}
function out(s = '') { process.stdout.write(s + '\n'); }
function matcherText(h) {
    return h.matcher === undefined ? '(all)' : JSON.stringify(h.matcher);
}
function handlerText(h) {
    const hd = h.handler;
    if (hd.type === 'command')
        return redact([hd.command ?? '', ...(hd.args ?? []).map(a => (/\s/.test(a) ? JSON.stringify(a) : a))].join(' '));
    if (hd.type === 'http')
        return `POST ${redact(String(hd.raw.url ?? ''))}`;
    if (hd.type === 'mcp_tool')
        return `mcp_tool ${hd.raw.server ?? '?'} / ${hd.raw.tool ?? '?'}`;
    if (hd.type === 'prompt' || hd.type === 'agent')
        return `${hd.type}: ${snippet(String(hd.raw.prompt ?? ''), 70)}`;
    return `(${hd.type || 'no type'})`;
}
function hookJson(h) {
    return {
        id: h.id, agent: h.agent, source: h.source, alsoLoadedAs: h.alsoLoadedAs, plugin: h.plugin, file: h.file, where: h.where, event: h.event,
        matcher: h.matcher ?? null, type: h.handler.type,
        command: h.handler.command !== undefined ? redact(h.handler.command) : undefined,
        args: h.handler.args?.map(redact), timeout: h.handler.timeout ?? null, async: h.handler.async || undefined,
        if: h.handler.if, onFailure: h.handler.onFailure, inactive: h.inactive,
    };
}
function header(loaded) {
    const claude = loaded.hooks.filter(h => h.agent === 'claude').length;
    const codex = loaded.hooks.filter(h => h.agent === 'codex').length;
    const files = loaded.files.filter(f => f.hooks > 0).length;
    out(`${C.bold}${loaded.hooks.length} hook${loaded.hooks.length === 1 ? '' : 's'}${C.reset} from ${files} file${files === 1 ? '' : 's'}` +
        `${C.dim} (Claude Code: ${claude}, Codex: ${codex})${C.reset}`);
    for (const n of loaded.notices)
        out(`${C.yellow}note${C.reset} ${n.split(ENV.home).join('~')}`);
}
function printList(loaded) {
    header(loaded);
    const byEvent = new Map();
    for (const h of loaded.hooks) {
        const k = `${h.agent === 'codex' ? 'Codex ' : ''}${h.event}`;
        if (!byEvent.has(k))
            byEvent.set(k, []);
        byEvent.get(k).push(h);
    }
    for (const [ev, hooks] of byEvent) {
        out();
        out(`${C.bold}${ev}${C.reset}${C.dim} (${hooks.length})${C.reset}`);
        for (const h of hooks) {
            const t = h.handler.timeout !== undefined ? `timeout ${h.handler.timeout}s` : `timeout ${eventInfo(h.agent, h.event)?.defaultTimeout ?? 600}s default`;
            const flags = [h.handler.async ? 'async' : '', h.handler.if ? `if ${h.handler.if}` : '', h.handler.onFailure ? `onFailure ${h.handler.onFailure}` : ''].filter(Boolean).join(', ');
            out(`  ${C.cyan}#${h.id}${C.reset}  matcher ${matcherText(h)}  ${C.dim}${sourceLabel(h)}  ${shortPath(h.file)}${C.reset}`);
            out(`       ${handlerText(h)}  ${C.dim}${t}${flags ? `, ${flags}` : ''}${C.reset}`);
            if (h.inactive)
                out(`       ${C.yellow}does not run: ${h.inactive.split(ENV.home).join('~')}${C.reset}`);
        }
    }
    for (const n of loaded.notify) {
        out();
        out(`${C.bold}Codex notify${C.reset}${C.dim} (${shortPath(n.file)})${C.reset}`);
        out(`       ${redact(n.argv.join(' '))}  ${C.dim}runs after each turn with a JSON argument; not a hook, not run by this tool${C.reset}`);
    }
    out();
    out(`${C.bold}Files read${C.reset}`);
    for (const f of loaded.files) {
        const state = f.error ? `${C.red}parse error${C.reset}` : !f.exists ? `${C.dim}not found${C.reset}` : `${f.hooks} hook${f.hooks === 1 ? '' : 's'}`;
        out(`  ${sourceLabel(f).padEnd(16)} ${shortPath(f.file)}  ${state}`);
    }
}
function printFindings(findings, loaded) {
    const order = { error: 0, warn: 1, info: 2 };
    const sorted = [...findings].sort((a, b) => order[a.level] - order[b.level] || (a.hookId ?? 0) - (b.hookId ?? 0));
    const errors = findings.filter(f => f.level === 'error').length;
    const warns = findings.filter(f => f.level === 'warn').length;
    const infos = findings.length - errors - warns;
    out(`${C.bold}Lint${C.reset}: ${errors ? C.red : C.green}${errors} error${errors === 1 ? '' : 's'}${C.reset}, ${warns ? C.yellow : ''}${warns} warning${warns === 1 ? '' : 's'}${C.reset}, ${infos} note${infos === 1 ? '' : 's'}`);
    for (const f of sorted) {
        const tag = f.level === 'error' ? `${C.red}ERROR${C.reset}` : f.level === 'warn' ? `${C.yellow}WARN ${C.reset}` : `${C.cyan}NOTE ${C.reset}`;
        const h = f.hookId ? loaded.hooks.find(x => x.id === f.hookId) : undefined;
        const where = h ? `#${h.id} ${h.event} ${matcherText(h)} (${sourceLabel(h)})` : `${shortPath(f.file)}${f.where ? ` ${f.where}` : ''}`;
        out(`  ${tag} ${C.dim}${f.rule}${C.reset}  ${where}`);
        out(`        ${f.message.split(ENV.home).join('~')}`);
        if (f.fix)
            out(`        ${C.green}fix:${C.reset} ${f.fix}`);
    }
}
// PreToolUse and PostToolUse run on every call of a matching tool, so real call counts mean something for them
const TOOL_EVENTS = new Set(['PreToolUse', 'PostToolUse']);
function readEvidence(o) {
    const tty = !!process.stderr.isTTY && !o.json;
    if (tty)
        process.stderr.write(`Reading your Claude Code transcripts (tool names only, last ${o.days} days)...\r`);
    const ev = gatherEvidence({
        claudeDir: o.env.claudeDir, cwd: o.env.cwd, days: o.days, allProjects: o.allProjects, platform: o.env.platform,
        cacheFile: o.cache ? undefined : null,
        progress: tty ? (d, t) => process.stderr.write(`Reading transcripts: ${d} of ${t} files...          \r`) : undefined,
    });
    if (tty)
        process.stderr.write(' '.repeat(70) + '\r');
    return ev;
}
/** Real calls a Claude Code tool-event hook would have matched. */
export function matchedCalls(h, ev) {
    let n = 0;
    for (const [tool, c] of ev.byTool)
        if (testMatcher('claude', h.event, h.matcher, tool).matches)
            n += c;
    return n;
}
function evidenceHooks(loaded) {
    return loaded.hooks.filter(h => h.agent === 'claude' && TOOL_EVENTS.has(h.event));
}
function printEvidence(ev, loaded, verbose) {
    const scope = ev.projects.length === 1 ? 'this project' : `${ev.projects.length} projects`;
    out(`${C.bold}Evidence${C.reset}: ${ev.calls.toLocaleString('en-US')} real tool calls in ${ev.files} transcript files, last ${ev.days} days (${scope})` +
        `${C.dim}  ${(ev.ms / 1000).toFixed(1)}s${ev.cached ? `, ${ev.cached} files from cache` : ''}${C.reset}`);
    if (!ev.files) {
        out(`  ${C.yellow}no transcripts found${ev.missing.length ? ` (looked in ${shortPath(ev.missing[0])})` : ''}; try --all-projects${C.reset}`);
        return;
    }
    const hooks = evidenceHooks(loaded);
    for (const h of hooks) {
        const n = matchedCalls(h, ev);
        const tag = n ? `${String(n.toLocaleString('en-US')).padStart(7)} calls` : `${C.yellow}${'0'.padStart(7)} calls${C.reset}`;
        out(`  ${tag}  ${C.cyan}#${h.id}${C.reset} ${h.event} ${matcherText(h)}${h.inactive ? `${C.dim} (does not run)${C.reset}` : ''}`);
    }
    if (verbose) {
        const pre = hooks.filter(h => h.event === 'PreToolUse' && !h.inactive);
        const uncovered = [...ev.byTool].filter(([t]) => !pre.some(h => testMatcher('claude', 'PreToolUse', h.matcher, t).matches)).sort((a, b) => b[1] - a[1]);
        out(`  ${C.dim}Tools you really used that no PreToolUse hook covers:${C.reset} ${uncovered.length ? uncovered.map(([t, c]) => `${t} (${c})`).join(', ') : 'none'}`);
    }
    else
        out(`  ${C.dim}--verbose lists the tools you used that no PreToolUse hook covers${C.reset}`);
}
function decisionColor(d) {
    return d === 'deny' || d === 'block' ? C.red : d === 'ask' || d === 'defer' ? C.yellow : d === 'allow' ? C.green : C.dim;
}
function resultLine(r, h) {
    const lines = [];
    const code = r.timedOut ? `${C.red}timeout ${r.timeoutSec}s${C.reset}` : r.spawnError ? `${C.red}did not start${C.reset}` : r.exitCode === null ? `${C.red}signal ${r.signal}${C.reset}` : `exit ${r.exitCode === 0 ? '0' : r.exitCode === 2 ? `${C.magenta}2${C.reset}` : `${C.red}${r.exitCode}${C.reset}`}`;
    const status = r.status === 'skipped' ? `${C.dim}skipped${C.reset}` : `${decisionColor(r.decision)}${r.decision}${C.reset}`;
    const out = r.output === 'invalid-json' ? `  ${C.red}invalid JSON${C.reset}` : r.output === 'json' ? `${C.dim}  json${C.reset}` : '';
    lines.push(`   ${C.cyan}#${h.id}${C.reset} ${code}  ${String(r.durationMs).padStart(4)}ms  ${status}${out}  ${C.dim}${snippet(handlerText(h), 60)}${C.reset}`);
    if (r.reason && r.reason.trim() !== r.stderr.trim())
        lines.push(`      reason: ${snippet(r.reason, 160)}`);
    if (r.stderr.trim() && (r.status !== 'ok' || r.decision === 'deny' || r.decision === 'block'))
        lines.push(`      stderr: ${snippet(r.stderr, 160)}`);
    if (r.stopsTurn)
        lines.push(`      ${C.yellow}continue: false (ends the turn)${C.reset}`);
    for (const w of r.warnings)
        lines.push(`      ${C.yellow}warn:${C.reset} ${w}`);
    if (r.note)
        lines.push(`      ${C.dim}${r.note}${C.reset}`);
    return lines;
}
function printExercise(ex, loaded, name) {
    const ran = ex.results.length;
    const verdict = ran ? `${decisionColor(ex.decision)}${ex.decision.toUpperCase()}${C.reset}` : `${C.dim}no hooks fire${C.reset}`;
    out(`${C.bold}${name ? `${name}  ` : ''}${ex.label}${C.reset}  ${ex.agent === 'codex' ? '[Codex] ' : ''}-> ${verdict}`);
    for (const r of ex.results) {
        const h = loaded.hooks.find(x => x.id === r.hookId);
        for (const l of resultLine(r, h))
            out(l);
    }
}
function exerciseJson(ex) {
    return {
        agent: ex.agent, label: ex.label, event: ex.event, value: ex.value, decision: ex.decision, blocked: ex.blocked,
        hooks: ex.results.map(r => ({
            id: r.hookId, how: r.how, exitCode: r.exitCode, signal: r.signal, durationMs: r.durationMs, timedOut: r.timedOut,
            spawnError: r.spawnError, status: r.status, decision: r.decision, reason: r.reason ? redact(r.reason) : undefined,
            output: redactDeep(r.output), parseError: r.parseError, stopsTurn: r.stopsTurn, stderr: r.stderr ? snippet(r.stderr, 500) : undefined,
            warnings: r.warnings, note: r.note,
        })),
        notFiring: ex.rows.filter(r => !r.fires).map(r => ({ id: r.hook.id, why: r.reasons[r.reasons.length - 1] })),
    };
}
function parseInput(s) {
    if (s === undefined)
        return undefined;
    try {
        const v = JSON.parse(s);
        if (!v || typeof v !== 'object' || Array.isArray(v))
            throw new Error('not an object');
        return v;
    }
    catch (e) {
        throw new UsageError(`--input must be a JSON object (${e?.message ?? e})`);
    }
}
function canonicalEvent(name, agent) {
    const hit = eventsFor(agent).find(e => e.name.toLowerCase() === name.toLowerCase());
    return hit?.name ?? name;
}
// ---------- commands ----------
function cmdMatch(o, loaded) {
    let event = o.pos[0];
    let value = o.pos[1];
    let input = parseInput(o.input);
    if (o.sample) {
        const s = findSample(o.sample);
        if (!s)
            throw new UsageError(`no sample "${o.sample}" (see: agent-hooks-test samples)`);
        event = s.event;
        value = s.tool;
        input = { ...(s.input ?? {}), ...(input ?? {}) };
    }
    if (!event)
        throw new UsageError('usage: agent-hooks-test match <event> [tool] [--input JSON]');
    const agents = o.env.agents ?? ['claude', 'codex'];
    const results = [];
    for (const agent of agents) {
        const ev = canonicalEvent(event, agent);
        const isToolEvent = eventInfo(agent, ev)?.matcherField === 'tool_name';
        const dead = agent === 'claude' && isToolEvent && value ? DEAD_CLAUDE_TOOLS[value] : undefined;
        const renamed = agent === 'claude' && isToolEvent && value ? OLD_CLAUDE_TOOL_NAMES[value] : undefined;
        const evJson = buildEvent({ event: ev, tool: value, input }, { agent, cwd: o.env.cwd, home: o.env.home });
        const sub = { ...loaded, hooks: loaded.hooks.filter(h => h.agent === agent) };
        if (!sub.hooks.length && agents.length > 1)
            continue;
        const asked = renamed ?? value;
        const { rows, otherEvents } = matchHooks(sub, { event: ev, value: asked, input: evJson, cwd: o.env.cwd, home: o.env.home, platform: o.env.platform });
        if (dead)
            for (const r of rows)
                if (r.fires) {
                    r.fires = false;
                    r.reasons.push(`no tool is named "${value}" in current Claude Code, so no real call can match`);
                }
        const toolNote = dead ? `"${value}" is not a tool in current Claude Code: ${dead.why}. No real call has this name, so nothing fires for it.`
            : renamed ? `Claude Code calls this tool ${renamed} now ("${value}" is its old name); hooks see tool_name "${renamed}". Showing ${renamed}.` : undefined;
        results.push({ agent, event: ev, value: asked, known: !!eventInfo(agent, ev), rows, otherEvents, toolNote, toolExists: !dead });
    }
    if (o.json) {
        out(JSON.stringify(results.map(r => ({
            agent: r.agent, event: r.event, value: r.value ?? null, knownEvent: r.known, toolExists: r.toolExists, note: r.toolNote,
            hooks: r.rows.map((x) => ({ ...hookJson(x.hook), fires: x.fires, reasons: x.reasons, advisory: x.advisory })),
            hooksOnOtherEvents: r.otherEvents,
        })), null, 2));
        return 0;
    }
    if (!results.length) {
        out('No hooks found.');
        return 0;
    }
    for (const r of results) {
        const fires = r.rows.filter((x) => x.fires).length;
        out(`${C.bold}${r.agent === 'codex' ? 'Codex ' : ''}${r.event}${r.value ? ` ${r.value}` : ''}${C.reset}: ${fires} of ${r.rows.length} ${r.event} hook${r.rows.length === 1 ? '' : 's'} would fire` +
            `${C.dim} (${r.otherEvents} on other events)${C.reset}`);
        if (!r.known)
            out(`  ${C.yellow}"${r.event}" is not a ${r.agent === 'codex' ? 'Codex' : 'Claude Code'} hook event.${C.reset}`);
        if (r.toolNote)
            out(`  ${C.yellow}${r.toolNote}${C.reset}`);
        const firing = r.rows.filter((x) => x.fires);
        const silent = r.rows.filter((x) => !x.fires);
        const show = (x) => {
            const tag = x.fires ? `${C.green}FIRES${C.reset}` : `${C.dim}no   ${C.reset}`;
            out(`  ${tag} ${C.cyan}#${x.hook.id}${C.reset} matcher ${matcherText(x.hook)}  ${C.dim}${sourceLabel(x.hook)}  ${shortPath(x.hook.file)}${C.reset}`);
            out(`        ${handlerText(x.hook)}`);
            for (const why of x.reasons)
                out(`        ${C.dim}- ${why.split(ENV.home).join('~')}${C.reset}`);
            if (x.advisory)
                out(`        ${C.yellow}- ${x.advisory}${C.reset}`);
            if (!x.fires && typeof x.hook.matcher === 'string' && r.value && x.hook.matcher.toLowerCase() === r.value.toLowerCase() && x.hook.matcher !== r.value) {
                const example = SAMPLES.find(s => s.name === 'bash-npm-test' && s.tool === r.value && s.event === r.event)
                    ?? SAMPLES.find(s => s.tool === r.value && s.event === r.event);
                const evJson = buildEvent({ event: r.event, tool: r.value, input }, { agent: r.agent, cwd: o.env.cwd, home: o.env.home });
                const preview = matchHooks({ ...loaded, hooks: [{ ...x.hook, matcher: r.value }] }, { event: r.event, value: r.value, input: evJson, cwd: o.env.cwd, home: o.env.home, platform: o.env.platform });
                out(`        Suggested spelling: ${JSON.stringify(x.hook.matcher)} -> ${JSON.stringify(r.value)} (not saved).`);
                if (example)
                    out(`        Read-only example: agent-hooks-test match --sample ${example.name} --why`);
                out(`        Preview with that spelling: ${preview.rows.some(row => row.fires) ? 'would fire' : 'still would not fire; other conditions remain'}. No script executed.`);
            }
        };
        for (const x of firing)
            show(x);
        if (silent.length && (o.why || silent.some((x) => typeof x.hook.matcher === 'string' && r.value && x.hook.matcher.toLowerCase() === r.value.toLowerCase())))
            for (const x of silent)
                show(x);
        else if (silent.length)
            out(`  ${C.dim}${silent.length} ${firing.length ? "other " : ""}${r.event} hook${silent.length === 1 ? ' does' : 's do'} not fire (add --why to see each reason)${C.reset}`);
        out();
    }
    return 0;
}
async function cmdRun(o, loaded) {
    const agents = o.agentGiven ? (o.env.agents ?? ['claude']) : ['claude', 'codex'];
    const runOpts = { cwd: o.env.cwd, home: o.env.home, maxTimeout: o.maxTimeout };
    const prepared = [];
    let seq = 0;
    for (const agent of agents) {
        if (!loaded.hooks.some(h => h.agent === agent))
            continue;
        if (o.eventFile) {
            prepared.push(prepareRawEvent(readEventFile(resolve(o.eventFile)), agent, `event file ${o.eventFile}`, o.env));
        }
        else if (o.event) {
            const ev = canonicalEvent(o.event, agent);
            prepared.push(prepareEvent({ event: ev, tool: o.tool, input: parseInput(o.input) }, agent, `${ev}${o.tool ? ` ${o.tool}` : ''}`, { ...o.env, permissionMode: o.mode, seq: ++seq }));
        }
        else {
            const names = o.pos.length ? o.pos : SAMPLES.map(s => s.name);
            for (const n of names) {
                const s = findSample(n);
                if (!s)
                    throw new UsageError(`no sample "${n}" (see: agent-hooks-test samples)`);
                if (agent === 'codex' && !eventInfo('codex', s.event))
                    continue;
                prepared.push({ ...prepareEvent(s, agent, s.title, { ...o.env, permissionMode: o.mode, seq: ++seq }) });
            }
        }
    }
    // Say exactly what will run before running anything; --dry-run stops here.
    const plan = prepared.map(p => {
        const sub = { ...loaded, hooks: loaded.hooks.filter(h => h.agent === p.agent) };
        const { rows } = matchHooks(sub, { event: p.event, value: p.value, input: p.json, cwd: o.env.cwd, home: o.env.home, platform: o.env.platform });
        return { p, hooks: rows.filter(r => r.fires).map(r => r.hook) };
    }).filter(x => x.hooks.length || o.pos.length || o.event || o.eventFile);
    const total = new Set(plan.flatMap(x => x.hooks.map(h => h.id))).size;
    if (o.json && o.dryRun) {
        out(JSON.stringify({ dryRun: true, events: plan.map(x => ({ agent: x.p.agent, label: x.p.label, event: x.p.event, value: x.p.value ?? null, hooks: x.hooks.map(h => ({ id: h.id, command: handlerText(h) })) })) }, null, 2));
        return 0;
    }
    if (!o.json) {
        out('Script paths / commands selected (run with your user permissions, even with sample input):');
        for (const command of new Set(plan.flatMap(x => x.hooks.map(h => handlerText(h)))))
            out(`  ${command}`);
        out(`${C.bold}${o.dryRun ? 'Dry run: these hook commands would run' : 'Running your own hook commands'}${C.reset} with sample input ${C.dim}(${total} hook${total === 1 ? '' : 's'}, ${plan.length} event${plan.length === 1 ? '' : 's'}; each run is capped at ${o.maxTimeout ?? 60}s)${C.reset}`);
        for (const x of plan) {
            out(`  ${x.p.agent === 'codex' ? '[Codex] ' : ''}${x.p.label}`);
            if (!x.hooks.length)
                out(`     ${C.dim}no hook fires${C.reset}`);
            for (const h of x.hooks)
                out(`     ${C.cyan}#${h.id}${C.reset} ${handlerText(h)}`);
        }
        out();
        if (o.dryRun) {
            out('Nothing was run (--dry-run).');
            return 0;
        }
    }
    const exs = [];
    for (const { p } of plan) {
        const ex = await exercise(loaded, p, runOpts);
        // with no explicit sample list, skip samples that no hook answers
        if (!o.pos.length && !o.event && !o.eventFile && !ex.results.length)
            continue;
        if (!ex.results.length && ex.agent === 'codex' && prepared.some(p => p.agent === 'claude'))
            continue;
        exs.push(ex);
    }
    const problems = exs.reduce((n, e) => n + e.errors.length, 0);
    if (o.json) {
        out(JSON.stringify({ events: exs.map(exerciseJson), failedHooks: problems }, null, 2));
        return problems ? 1 : 0;
    }
    if (!exs.length) {
        out(loaded.hooks.length ? 'No command hook fires for these events. Try: agent-hooks-test match <event> <tool>' : 'No hooks found.');
        return 0;
    }
    for (const ex of exs) {
        printExercise(ex, loaded);
        out();
    }
    out(problems ? `${C.red}${problems} hook run${problems === 1 ? '' : 's'} failed, timed out or printed invalid output.${C.reset}` : `${C.green}No hook failed.${C.reset}`);
    return problems ? 1 : 0;
}
async function cmdTest(o) {
    const specFile = resolve(o.env.cwd, o.pos[0] ?? 'hooks.test.json');
    if (!existsSync(specFile))
        throw new UsageError(`no spec at ${specFile}; create one with: agent-hooks-test init`);
    let spec;
    try {
        spec = validateSpec(readEventFile(specFile));
    }
    catch (e) {
        throw new UsageError(`${specFile}: ${e?.message ?? e}`);
    }
    const loadedFor = (agent) => {
        const sources = o.sourcesGiven ? o.env.sources : spec.sources === 'all' ? undefined : (spec.sources ?? DEFAULT_SPEC_SOURCES);
        return loadHooks({ ...o.env, agents: [agent], sources });
    };
    const cache = new Map();
    const get = (a) => { if (!cache.has(a))
        cache.set(a, loadedFor(a)); return cache.get(a); };
    const commands = new Set();
    for (const [i, t] of spec.tests.entries()) {
        try {
            const ev = prepareSpecEvent(t, spec, specFile, { cwd: o.env.cwd, home: o.env.home, permissionMode: o.mode }, i + 1);
            const { rows } = matchHooks(get(ev.agent), { event: ev.event, value: ev.value, input: ev.json, cwd: o.env.cwd, home: o.env.home, platform: o.env.platform });
            for (const row of rows)
                if (row.fires)
                    commands.add(handlerText(row.hook));
        }
        catch { /* runSpec records invalid events as failed tests without executing them. */ }
    }
    const announce = o.json || o.junit === '-' ? (line) => process.stderr.write(line + '\n') : out;
    announce('Script paths / commands selected (run with your user permissions, even with sample input):');
    for (const command of commands)
        announce(`  ${command}`);
    const outcomes = await runSpec(spec, specFile, get, { cwd: o.env.cwd, home: o.env.home, maxTimeout: o.maxTimeout, permissionMode: o.mode });
    const failed = outcomes.filter(x => !x.pass).length;
    if (o.junit) {
        const xmlText = junit(outcomes, shortPath(specFile));
        if (o.junit === '-')
            process.stdout.write(xmlText);
        else
            writeFileSync(resolve(o.env.cwd, o.junit), xmlText);
        if (o.junit === '-')
            return failed ? 1 : 0;
    }
    if (o.json) {
        out(JSON.stringify({
            spec: specFile, passed: outcomes.length - failed, failed,
            tests: outcomes.map(t => ({ name: t.name, pass: t.pass, failures: t.failures, result: t.ex ? exerciseJson(t.ex) : undefined })),
        }, null, 2));
        return failed ? 1 : 0;
    }
    out(`${C.bold}${shortPath(specFile)}${C.reset}`);
    for (const t of outcomes) {
        const ran = t.ex?.results.length ?? 0;
        const by = t.ex && ran ? `${C.dim}(${t.ex.decision}${ran ? `, ${ran} hook${ran === 1 ? '' : 's'}` : ''})${C.reset}` : `${C.dim}(no hooks fire)${C.reset}`;
        out(`  ${t.pass ? `${C.green}PASS${C.reset}` : `${C.red}FAIL${C.reset}`}  ${t.name}  ${by}`);
        for (const f of t.failures)
            out(`        ${C.red}${f.split(ENV.home).join('~')}${C.reset}`);
        if (!t.pass && t.ex) {
            const loaded = get(t.ex.agent);
            for (const r of t.ex.results)
                for (const l of resultLine(r, loaded.hooks.find(h => h.id === r.hookId)))
                    out('     ' + l);
            for (const row of t.ex.rows.filter(x => !x.fires).slice(0, 4)) {
                out(`        ${C.dim}#${row.hook.id} matcher ${matcherText(row.hook)} did not fire: ${row.reasons[row.reasons.length - 1]}${C.reset}`);
            }
        }
    }
    out();
    out(`${failed ? C.red : C.green}${outcomes.length - failed} passed, ${failed} failed${C.reset}${o.junit && o.junit !== '-' ? `${C.dim}  (JUnit XML: ${o.junit})${C.reset}` : ''}`);
    return failed ? 1 : 0;
}
function cmdInit(o) {
    const file = resolve(o.env.cwd, o.pos[0] ?? 'hooks.test.json');
    if (existsSync(file) && !o.force)
        throw new UsageError(`${shortPath(file)} already exists; use --force to overwrite it`);
    writeFileSync(file, JSON.stringify(starterSpec(), null, 2) + '\n');
    if (o.json)
        out(JSON.stringify({ wrote: file }));
    else {
        out(`Wrote ${shortPath(file)} with ${starterSpec().tests.length} starter tests.`);
        out('Edit the expectations to match your policy, then run: npx agent-hooks-test@0.1.0 test (plugin: /agent-hooks-test:test-hooks test)');
    }
    return 0;
}
function cmdSamples(o) {
    if (o.pos[0]) {
        const s = findSample(o.pos[0]);
        if (!s)
            throw new UsageError(`no sample "${o.pos[0]}"`);
        const agent = o.env.agents?.length === 1 ? o.env.agents[0] : 'claude';
        out(JSON.stringify(buildEvent(s, { agent, cwd: o.env.cwd, home: o.env.home, permissionMode: o.mode }), null, 2));
        return 0;
    }
    if (o.json) {
        out(JSON.stringify(SAMPLES, null, 2));
        return 0;
    }
    out(`${C.bold}Built-in sample events${C.reset}  ${C.dim}(agent-hooks-test samples NAME prints the stdin JSON)${C.reset}`);
    for (const s of SAMPLES)
        out(`  ${s.name.padEnd(24)} ${C.dim}${s.event.padEnd(17)}${C.reset} ${s.title}`);
    return 0;
}
export async function main(argv) {
    let o;
    try {
        o = parseArgs(argv);
    }
    catch (e) {
        process.stderr.write(`agent-hooks-test: ${e?.message ?? e}\nRun agent-hooks-test --help for usage.\n`);
        process.exitCode = 2;
        return;
    }
    setColor(o.color && !o.json);
    ENV = o.env;
    try {
        if (o.cmd === 'help') {
            out(HELP);
            return;
        }
        if (o.cmd === 'version') {
            out(VERSION);
            return;
        }
        if (o.cmd === 'samples') {
            process.exitCode = cmdSamples(o);
            return;
        }
        if (o.cmd === 'init') {
            process.exitCode = cmdInit(o);
            return;
        }
        if (o.cmd === 'test') {
            process.exitCode = await cmdTest(o);
            return;
        }
        const loaded = loadHooks(o.env);
        if (o.cmd === 'list') {
            if (o.json)
                out(JSON.stringify({ hooks: loaded.hooks.map(hookJson), files: loaded.files, notices: loaded.notices, problems: loaded.problems, codexNotify: loaded.notify.map(n => ({ file: n.file, argv: n.argv.map(redact) })) }, null, 2));
            else {
                printList(loaded);
                out('Read-only: no hook script was run.');
            }
            return;
        }
        if (o.cmd === 'match') {
            process.exitCode = cmdMatch(o, loaded);
            if (!o.json)
                out('Read-only: no hook script was run.');
            return;
        }
        if (o.cmd === 'run') {
            process.exitCode = await cmdRun(o, loaded);
            return;
        }
        // lint and check
        const evidence = o.evidence ? readEvidence(o) : undefined;
        const findings = lint(loaded, { codexCompat: o.codexCompat, home: o.env.home, platform: o.env.platform, evidence });
        const errors = findings.filter(f => f.level === 'error').length;
        const warns = findings.filter(f => f.level === 'warn').length;
        if (o.json) {
            const evJson = evidence ? {
                days: evidence.days, projects: evidence.projects.length, files: evidence.files, calls: evidence.calls, ms: evidence.ms,
                toolCalls: Object.fromEntries([...evidence.byTool].sort((a, b) => b[1] - a[1])),
                hooks: evidenceHooks(loaded).map(h => ({ id: h.id, event: h.event, matcher: h.matcher ?? null, matchedCalls: matchedCalls(h, evidence) })),
            } : undefined;
            out(JSON.stringify(o.cmd === 'check' ? { hooks: loaded.hooks.map(hookJson), files: loaded.files, notices: loaded.notices, findings, evidence: evJson } : { findings, evidence: evJson }, null, 2));
        }
        else {
            if (o.cmd === 'check') {
                printList(loaded);
                out();
            }
            if (evidence) {
                printEvidence(evidence, loaded, o.verbose);
                out();
            }
            printFindings(findings, loaded);
            if (o.cmd === 'check' && loaded.hooks.length) {
                out();
                out(`${C.dim}Next: agent-hooks-test match PreToolUse Bash   |   agent-hooks-test run (runs your hook commands)${C.reset}`);
            }
        }
        if (o.cmd === 'check' && !o.json)
            out('Read-only: no hook script was run.');
        process.exitCode = errors || (o.strict && warns) ? 1 : 0;
    }
    catch (e) {
        if (e instanceof UsageError) {
            process.stderr.write(`agent-hooks-test: ${e.message}\n`);
            process.exitCode = 2;
        }
        else {
            process.stderr.write(`agent-hooks-test: ${e?.stack ?? e}\n`);
            process.exitCode = 3;
        }
    }
}
