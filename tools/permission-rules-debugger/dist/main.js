import { homedir } from 'node:os';
import { join, resolve, relative } from 'node:path';
import { writeFileSync } from 'node:fs';
import { scanCached, clearCache } from './cache.js';
import { conformance } from './conformance.js';
import { installedCompatibility } from './compatibility.js';
import { Engine, prediction } from './decide.js';
import { lint } from './lint.js';
import { loadSettings } from './settings.js';
import { groupPrompts, settingsSnippet } from './suggest.js';
import { scanTranscripts } from './transcript.js';
import { VERSION } from './version.js';
const HELP = `permission-rules-debugger ${VERSION}
Replay Claude Code tool calls against current permission rules without executing them.

Installed plugin: /permission-rules-debugger:why-prompted

Usage
  permission-rules-debugger recent            Choose a recent permission prompt/call (read-only)
  permission-rules-debugger inspect <id>      Deciding rule and narrow preview; settings never changed
  npx permission-rules-debugger@0.1.0 [report]        Replay recent calls against current settings (default)
  npx permission-rules-debugger@0.1.0 check <call>    Would this call prompt? Shows the deciding rule and file
  npx permission-rules-debugger@0.1.0 test-rule <rule>  What a new allow rule would cover in your past sessions
  npx permission-rules-debugger@0.1.0 lint            Risky or broken rules in your settings files
  npx permission-rules-debugger@0.1.0 rules           Every permission rule, merged, with where it comes from
  npx permission-rules-debugger@0.1.0 blocked         Observed refusals grouped by evidence kind
  npx permission-rules-debugger@0.1.0 cache clear --cache-dir <dir>  Delete this tool's aggregate cache files
  npx permission-rules-debugger@0.1.0 conformance --offline --records <file>
  npx permission-rules-debugger@0.1.0 conformance --live --yes-i-know-this-costs --out <new-dir>

<call> examples
  "npm test && git push"                a Bash command (the default)
  "Edit(src/app.ts)"  "Read(~/.ssh/id_rsa)"  "WebFetch(https://docs.github.com/x)"
  mcp__github__create_issue

Options
  --cwd <dir>        project folder (default: current directory)
  --days <n>         how far back to read transcripts (default 14)
  --all-projects     read transcripts from every project, not just this one
  --mode <mode>      simulate default, acceptEdits, plan, dontAsk, bypassPermissions; auto is not predicted
  --settings <file>  also read this settings file (repeatable)
  --limit <n>        groups to show (default 10)
  --all              include info-level lint findings and rare groups
  --json             machine-readable output
  --markdown         preformatted Markdown report on stdout
  --cache-dir <dir>   opt in to an incremental, text-free replay cache (report/blocked)
  --bundle <file>     write a counts-only diagnostic JSON file (report)
  --quota-file <file> live-suite quota JSON; stops above 80 percent or if unreadable
  --controls-only    live conformance: run only the three isolation checks
  --no-color         plain text (NO_COLOR is respected too)
  --home <dir>       use another home folder (for testing)
  -v, --version      print the version

Default commands only read files. --cache-dir and --bundle opt in to local writes; settings are never changed.
`;
function parseArgs(argv) {
    const o = { cmd: 'report', args: [], cwd: process.cwd(), home: homedir(), claudeDir: '', days: 14, all: false, allProjects: false, json: false,
        color: !process.env.NO_COLOR && !!process.stdout.isTTY, limit: 10, settings: [], explain: false, markdown: false, live: false, offline: false, acknowledgeCost: false };
    let homeSet = false;
    const rest = [];
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        const val = () => { const v = argv[++i]; if (v === undefined)
            fail(`${a} needs a value`); return v; };
        if (a === '-h' || a === '--help') {
            process.stdout.write(HELP);
            process.exit(0);
        }
        else if (a === '-v' || a === '--version') {
            process.stdout.write(VERSION + '\n');
            process.exit(0);
        }
        else if (a === '--cwd')
            o.cwd = resolve(val());
        else if (a === '--home') {
            o.home = resolve(val());
            homeSet = true;
        }
        else if (a === '--days')
            o.days = Math.max(1, Number(val()) || 14);
        else if (a === '--limit')
            o.limit = Math.max(1, Number(val()) || 10);
        else if (a === '--mode')
            o.mode = val();
        else if (a === '--settings')
            o.settings.push(resolve(val()));
        else if (a === '--all')
            o.all = true;
        else if (a === '--explain')
            o.explain = true;
        else if (a === '--cache-dir')
            o.cacheDir = resolve(val());
        else if (a === '--bundle')
            o.bundle = resolve(val());
        else if (a === '--markdown')
            o.markdown = true;
        else if (a === '--live')
            o.live = true;
        else if (a === '--offline')
            o.offline = true;
        else if (a === '--yes-i-know-this-costs')
            o.acknowledgeCost = true;
        else if (a === '--records')
            o.records = resolve(val());
        else if (a === '--out')
            o.outDir = resolve(val());
        else if (a === '--quota-file')
            o.quotaFile = resolve(val());
        else if (a === '--controls-only')
            o.controlsOnly = true;
        else if (a === '--all-projects')
            o.allProjects = true;
        else if (a === '--json')
            o.json = true;
        else if (a === '--no-color')
            o.color = false;
        else if (a === '--color')
            o.color = true;
        else if (a.startsWith('--'))
            fail(`unknown option ${a}`);
        else
            rest.push(a);
    }
    if (rest.length && ['report', 'blocked', 'check', 'test-rule', 'lint', 'rules', 'cache', 'conformance', 'recent', 'inspect'].includes(rest[0]))
        o.cmd = rest.shift();
    o.args = rest;
    o.claudeDir = !homeSet && process.env.CLAUDE_CONFIG_DIR ? resolve(process.env.CLAUDE_CONFIG_DIR) : join(o.home, '.claude');
    return o;
}
function fail(msg) {
    process.stderr.write(`permission-rules-debugger: ${msg}\nRun permission-rules-debugger --help for usage.\n`);
    process.exit(2);
}
// ---------- colour ----------
let C = (_c, s) => s;
function setColor(on) {
    const codes = { red: '31', green: '32', yellow: '33', cyan: '36', dim: '2', bold: '1', magenta: '35' };
    C = on ? (c, s) => `\x1b[${codes[c]}m${s}\x1b[0m` : (_c, s) => s;
}
const OUTCOME_LABEL = {
    deny: ['red', 'DENIED'], ask: ['yellow', 'ASKS (ask rule)'], allow: ['green', 'ALLOWED'], auto: ['green', 'NO PROMPT'], prompt: ['yellow', 'PROMPTS'],
    unknown: ['yellow', 'UNKNOWN'], unavailable: ['red', 'UNAVAILABLE'],
};
// ---------- commands ----------
export function parseCall(text) {
    const t = text.trim();
    const m = /^([A-Z][A-Za-z]+)\((.*)\)$/s.exec(t);
    if (m) {
        const [, tool, arg] = m;
        if (tool === 'Bash' || tool === 'PowerShell')
            return { name: tool, input: { command: arg } };
        if (tool === 'WebFetch')
            return { name: 'WebFetch', input: { url: arg } };
        if (['Edit', 'Write', 'MultiEdit', 'Read'].includes(tool))
            return { name: tool, input: { file_path: arg } };
        if (tool === 'NotebookEdit')
            return { name: tool, input: { notebook_path: arg } };
        if (tool === 'Glob' || tool === 'Grep')
            return { name: tool, input: { path: arg } };
        if (tool === 'Agent' || tool === 'Task')
            return { name: tool, input: { subagent_type: arg } };
        return { name: tool, input: {} };
    }
    if (/^mcp__\S+$/.test(t) || /^[A-Z][A-Za-z]+$/.test(t) && !/\s/.test(t) && t !== t.toLowerCase() && ['WebSearch', 'WebFetch', 'Edit', 'Write', 'Read', 'Glob', 'Grep', 'NotebookEdit', 'Skill', 'Agent', 'Task'].includes(t))
        return { name: t, input: {} };
    return { name: 'Bash', input: { command: t } };
}
function describe(d) {
    const [col, label] = OUTCOME_LABEL[d.outcome];
    let s = `${C(col, C('bold', label))}  ${d.reason}`;
    if (d.rule)
        s += `\n  rule: ${C('cyan', d.rule.rule)} (${d.rule.kind}, ${d.rule.scope} settings: ${d.rule.file})`;
    if (d.uncovered?.length)
        s += '\n  not covered: ' + d.uncovered.map(u => C('yellow', u)).join(', ');
    if (d.path)
        s += `\n  path: ${d.path}`;
    return s;
}
function cmdCheck(o, engine) {
    if (!o.args.length)
        fail('check needs a tool call, e.g. permission-rules-debugger check "npm test"');
    const results = o.args.map(a => ({ call: parseCall(a), decision: engine.decide(parseCall(a)) }));
    if (o.json)
        return out({ mode: engine.mode, evidence: engine.mode === 'plan' ? 'documented, not measured' : 'rules replay; live conformance pending', results: results.map(r => ({ call: r.call, prediction: prediction(r.decision, engine.mode, engine.settings.denyInsteadOfPrompting), ...jsonDecision(r.decision) })) });
    for (const r of results) {
        const label = r.call.name === 'Bash' ? r.call.input.command : `${r.call.name}${Object.values(r.call.input)[0] ? `(${Object.values(r.call.input)[0]})` : ''}`;
        out(`${C('bold', label)}\n  Prediction: ${prediction(r.decision, engine.mode, engine.settings.denyInsteadOfPrompting)}\n  ${describe(r.decision).replace(/\n/g, '\n  ')}\n`);
    }
    if (engine.mode !== 'default')
        out(C('dim', `Simulated in ${engine.mode} mode.`));
}
function jsonDecision(d) {
    return { outcome: d.outcome, reason: d.reason, rule: d.rule ? { rule: d.rule.rule, kind: d.rule.kind, scope: d.rule.scope, file: d.rule.file } : undefined, uncovered: d.uncovered, path: d.path };
}
function cmdLint(o, settings) {
    const findings = lint(settings, o.cwd, o.home);
    if (o.json)
        return out({ files: fileSummary(settings), findings });
    printFiles(settings);
    printFindings(findings, o.all, true);
}
function printFindings(findings, all, standalone) {
    const shown = findings.filter(f => all || f.severity !== 'info');
    const hidden = findings.length - shown.length;
    if (!shown.length)
        out(C('green', standalone ? 'No risky or broken rules found.' : '  No risky or broken rules found.'));
    for (const f of shown) {
        const tag = f.severity === 'high' ? C('red', 'HIGH') : f.severity === 'warn' ? C('yellow', 'WARN') : C('dim', 'INFO');
        out(`  ${tag}  ${f.rule ? C('cyan', f.rule) + ' ' : ''}${f.message}`);
        if (f.scope || f.file)
            out(C('dim', `        in ${f.scope ? f.scope + ' settings ' : ''}${f.file ?? ''}`));
        if (f.fix)
            out(`        fix: ${f.fix}`);
    }
    if (hidden)
        out(C('dim', `  (${hidden} info note${hidden > 1 ? 's' : ''} hidden; add --all to see ${hidden > 1 ? 'them' : 'it'})`));
}
function fileSummary(s) {
    return s.files.map(f => ({ scope: f.sourceLabels?.join('+') ?? f.scope, file: f.file, exists: f.exists, error: f.error, rules: s.rules.filter(r => r.file === f.file).length }));
}
function printFiles(s) {
    out(C('bold', 'Settings files'));
    for (const f of s.files) {
        if (!f.exists && f.scope === 'managed')
            continue;
        const n = s.rules.filter(r => r.file === f.file).length;
        out(`  ${(f.sourceLabels?.join('+') ?? f.scope).padEnd(8)} ${f.exists ? (f.error ? C('red', 'invalid JSON') : `${n} rule${n === 1 ? '' : 's'}`) : C('dim', 'not found')}  ${C('dim', f.file)}`);
    }
    out(`  mode     ${s.defaultMode}${s.additionalDirectories.length ? `   extra dirs: ${s.additionalDirectories.join(', ')}` : ''}\n`);
}
function cmdRules(o, settings) {
    if (o.json)
        return out({ defaultMode: settings.defaultMode, additionalDirectories: settings.additionalDirectories, rules: settings.rules });
    printFiles(settings);
    for (const kind of ['deny', 'ask', 'allow']) {
        const list = settings.rules.filter(r => r.kind === kind);
        out(C('bold', `${kind} (${list.length})`) + C('dim', kind === 'deny' ? '  checked first' : kind === 'ask' ? '  checked second' : '  checked last'));
        for (const r of list) {
            out(`  ${r.rule.padEnd(44)} ${C('dim', r.sourceLabels?.join('+') ?? r.scope)}`);
            if (o.explain)
                out(`    source: ${r.file}; path anchor: ${r.base}; precedence: deny > ask > allow`);
        }
    }
}
function loadCalls(o, engine) {
    let last = 0;
    const options = { claudeDir: o.claudeDir, cwd: o.cwd, allProjects: o.allProjects, days: o.days,
        progress: (files, lines) => {
            const now = Date.now();
            if (!files || now - last >= 1000) {
                process.stderr.write(`Reading transcripts: ${files} files, ${lines} entries\n`);
                last = now;
            }
        } };
    return o.cacheDir && engine ? scanCached({ ...options, cacheDir: o.cacheDir }, engine) : scanTranscripts(options);
}
function observed(scan) {
    const refusals = {};
    for (const call of scan.calls)
        if (call.refusalKind)
            refusals[call.refusalKind] = (refusals[call.refusalKind] ?? 0) + 1;
    return { approvalEvents: null, approvalEvidence: 'approval decisions are not established by the recognised transcript schemas; successful execution is not proof of approval', refusals,
        unknownModeCalls: scan.calls.filter(c => !c.mode).length, unknownHistoricalSettingsCalls: scan.calls.length,
        autoOrBypassCallsExcluded: scan.calls.filter(c => c.mode === 'auto' || c.mode === 'bypassPermissions').length,
        coverage: { malformedLines: scan.badLines, unknownEntries: scan.unknownEntries ?? 0, duplicateCalls: scan.duplicates ?? 0, unreadableFiles: scan.unreadableFiles ?? 0 } };
}
function cmdBlocked(o, engine) {
    const scan = loadCalls(o, engine);
    const evidence = observed(scan);
    if (o.json)
        return out({ version: VERSION, toolCalls: scan.calls.length, ...evidence, decidingRule: 'not recorded unless explicit evidence names it' });
    out('Observed refusal evidence (not current-rule predictions)');
    for (const [kind, count] of Object.entries(evidence.refusals))
        out(`  ${count} ${kind}; rule not recorded`);
    if (!Object.keys(evidence.refusals).length)
        out('  No recognised refusal evidence found; this does not prove every call was allowed.');
    out(`Coverage: ${evidence.coverage.unknownEntries} unknown entries; ${scan.badLines} malformed lines; ${evidence.coverage.unreadableFiles} unreadable files.`);
}
function cmdReport(o, settings, engine) {
    const scan = loadCalls(o, engine);
    const eligible = scan.calls.filter(c => c.mode && c.mode !== 'auto' && c.mode !== 'bypassPermissions');
    const g = groupPrompts(engine, eligible);
    const evidence = observed(scan);
    const findings = lint(settings, o.cwd, o.home);
    const rejected = scan.calls.filter(c => c.rejected).length;
    const denied = scan.calls.filter(c => c.denied).length;
    const safe = g.groups.filter(x => x.suggestion && x.risk === 'low');
    const review = g.groups.filter(x => x.suggestion && x.risk === 'medium');
    const keep = g.groups.filter(x => !x.suggestion);
    const withSafe = new Engine({ ...settings, rules: [...settings.rules, ...safe.map(x => ({ rule: x.suggestion, kind: 'allow', scope: 'local', file: '(suggested)', base: o.cwd }))] }, engine.env, engine.mode);
    const coveredBySafe = o.cacheDir ? null : eligible.filter(c => g.decisions.get(c)?.outcome === 'prompt' && ['allow', 'auto'].includes(new Engine(withSafe.settings, { ...engine.env, cwd: c.cwd ?? engine.env.cwd }, c.mode).decide(c).outcome)).length;
    if (o.bundle)
        writeFileSync(o.bundle, JSON.stringify({ schema: 1, version: VERSION, sessions: scan.files, toolCalls: scan.calls.length, counterfactualCalls: eligible.length, needsApproval: g.prompting, observed: evidence }, null, 2) + '\n');
    if (o.json)
        return out({ version: VERSION, project: o.cwd, mode: engine.mode, days: o.days, sessions: scan.files, toolCalls: scan.calls.length, prompting: g.prompting,
            counterfactual: { label: "replayed against today's settings; not historical decisions", calls: eligible.length, needsApproval: g.prompting }, observed: evidence,
            rejected, denied, groups: g.groups, suggestedRules: safe.map(x => x.suggestion), promptsRemovedBySuggested: coveredBySafe, cache: 'cache' in scan ? scan.cache : undefined, reviewRules: review.map(x => x.suggestion), findings, files: fileSummary(settings) });
    out(C('bold', `Permission Rules Debugger`) + C('dim', `  ${o.cwd}`));
    out('');
    printFiles(settings);
    if (!scan.calls.length) {
        out(C('yellow', `No Claude Code tool calls found for this project in the last ${o.days} days.`));
        out(C('dim', `  Looked in ${join(o.claudeDir, 'projects')}. Try --all-projects, --days 60, or --cwd <project folder>.`));
        out('');
    }
    else {
        out('Observed approval events: unknown; recognised transcript schemas do not establish approval decisions.');
        out(`Observed refusal evidence: ${Object.entries(evidence.refusals).map(([kind, count]) => `${count} ${kind}`).join('; ') || 'none recognised'}.`);
        out(`What this rule would allow today: ${g.prompting} of ${eligible.length} eligible calls would prompt under your current rules. Today's settings are not assumed to be historical settings.`);
        out(`Unknown historical context: ${evidence.unknownModeCalls} calls lack a recorded mode; historical settings are unknown for ${evidence.unknownHistoricalSettingsCalls} calls.`);
        out(`Excluded from this replay: ${evidence.autoOrBypassCallsExcluded} auto/bypass calls. Coverage: ${evidence.coverage.unknownEntries} unknown entries, ${scan.badLines} malformed lines.`);
        out('');
        if (g.groups.length) {
            out(C('bold', 'Current-rule replay groups (including unknown PowerShell outcomes)'));
            const list = o.all ? g.groups : g.groups.slice(0, o.limit);
            for (const x of list)
                printGroup(x);
            if (list.length < g.groups.length)
                out(C('dim', `  …${g.groups.length - list.length} smaller groups; add --all to see them`));
            out('');
        }
        if (safe.length) {
            out(C('bold', coveredBySafe === null ? 'Candidate rules; re-run test-rule without the cache to measure coverage' : `Candidate rules that would cover ${coveredBySafe} of those ${g.prompting} replayed approval requests`) + C('dim', '  (review before editing settings)'));
            out(settingsSnippet(safe.map(x => x.suggestion)).split('\n').map(l => '  ' + l).join('\n'));
            out('');
        }
        if (review.length) {
            out(C('bold', 'Review before allowing'));
            for (const x of review)
                out(`  ${C('cyan', x.suggestion)}  ${C('dim', x.note || '')}`);
            out('');
        }
        if (keep.length) {
            out(C('bold', 'Better left prompting'));
            for (const x of keep.slice(0, o.all ? keep.length : 5))
                out(`  ${x.key}  ${C('dim', x.note)}`);
            out('');
        }
    }
    out(C('bold', 'Rule check'));
    printFindings(findings, o.all, false);
    out('');
    out(C('dim', 'Test a rule first (plugin: /permission-rules-debugger:why-prompted test-rule):  npx permission-rules-debugger@0.1.0 test-rule "Bash(npm run *)"'));
    out(C('dim', 'Explain one call (plugin: /permission-rules-debugger:why-prompted check):   npx permission-rules-debugger@0.1.0 check "npm test && git push"'));
}
function printGroup(x) {
    const risk = x.risk === 'high' ? C('red', 'high risk') : x.risk === 'medium' ? C('yellow', 'review') : C('green', 'low risk');
    out(`  ${C('bold', String(x.count).padStart(4))}  ${x.key}  ${risk}${x.rejected ? C('dim', `  rejected ${x.rejected}x`) : ''}`);
    out(C('dim', `        e.g. ${x.examples.join('  |  ')}`));
    if (x.suggestion)
        out(`        rule: ${C('cyan', x.suggestion)}${x.note ? C('dim', '  ' + x.note) : ''}`);
    else if (x.note)
        out(C('dim', `        ${x.note}`));
}
function cmdTestRule(o, settings, engine) {
    const rule = o.args.join(' ').trim();
    if (!rule)
        fail('test-rule needs a rule, e.g. permission-rules-debugger test-rule "Bash(npm run *)"');
    const kind = 'allow';
    const scan = loadCalls(o);
    const withRule = { ...settings, rules: [...settings.rules, { rule, kind, scope: 'local', file: '(rule under test)', base: o.cwd }] };
    const after = new Engine(withRule, engine.env, engine.mode);
    const lintNew = lint({ ...settings, rules: [{ rule, kind, scope: 'local', file: '(rule under test)', base: o.cwd }], files: [] }, o.cwd, o.home).filter(f => f.rule === rule);
    const changed = [];
    const categories = { newlyCovered: 0, alreadyAllowed: 0, stillBlockedByHigherRule: 0, stillNeedsApproval: 0, unknown: 0 };
    for (const call of scan.calls) {
        const b = engine.decide(call);
        const a = after.decide(call);
        const beforeOutcome = prediction(b, engine.mode, settings.denyInsteadOfPrompting);
        const afterOutcome = prediction(a, engine.mode, settings.denyInsteadOfPrompting);
        if (beforeOutcome === 'UNKNOWN' || afterOutcome === 'UNKNOWN')
            categories.unknown++;
        else if (beforeOutcome === 'ALLOW')
            categories.alreadyAllowed++;
        else if (afterOutcome === 'ALLOW')
            categories.newlyCovered++;
        else if (a.rule && a.rule.kind !== 'allow')
            categories.stillBlockedByHigherRule++;
        else
            categories.stillNeedsApproval++;
        if (beforeOutcome === 'REQ' && (afterOutcome === 'ALLOW' || (a.uncovered?.length ?? 0) < (b.uncovered?.length ?? 0)))
            changed.push({ call, before: b, after: a });
    }
    const fully = changed.filter(c => prediction(c.after, engine.mode, settings.denyInsteadOfPrompting) === 'ALLOW');
    const rejectedHits = fully.filter(c => c.call.rejected);
    if (o.json)
        return out({ rule, toolCalls: scan.calls.length, categories, interpretation: 'counterfactual against current settings and the selected mode; not historical permission decisions', removesPrompts: fully.length, narrowsPrompts: changed.length - fully.length, rejectedBefore: rejectedHits.length, findings: lintNew,
            examples: fully.slice(0, 20).map(c => label(c.call)) });
    out(`${C('bold', rule)} as an allow rule, against ${scan.calls.length} past tool calls (last ${o.days} days):`);
    out(`  What this rule would allow today: ${categories.newlyCovered} newly covered; ${categories.alreadyAllowed} already allowed; ${categories.stillBlockedByHigherRule} still blocked by higher rules; ${categories.stillNeedsApproval} still refused or needs approval; ${categories.unknown} unknown.`);
    out(`  removes ${C('bold', String(fully.length))} prompt${fully.length === 1 ? '' : 's'}${changed.length > fully.length ? `, and covers part of ${changed.length - fully.length} compound command${changed.length - fully.length === 1 ? '' : 's'} that would still prompt` : ''}`);
    const uniq = [...new Set([...fully].sort((a, b) => Number(b.call.rejected || b.call.denied) - Number(a.call.rejected || a.call.denied)).map(c => label(c.call)))];
    for (const u of uniq.slice(0, o.all ? uniq.length : 12))
        out(C('dim', `    ${u}`));
    if (uniq.length > 12 && !o.all)
        out(C('dim', `    …${uniq.length - 12} more (--all)`));
    if (rejectedHits.length)
        out(C('yellow', `  ${rejectedHits.length} of these you rejected at the prompt; this rule would have let them run.`));
    for (const f of lintNew)
        out(`  ${f.severity === 'high' ? C('red', 'HIGH') : f.severity === 'warn' ? C('yellow', 'WARN') : C('dim', 'INFO')}  ${f.message}${f.fix ? `\n        fix: ${f.fix}` : ''}`);
    if (!fully.length && !changed.length)
        out(C('dim', '  This rule would not have changed any past prompt.'));
}
function cmdRecent(o, settings, engine) {
    const calls = loadCalls(o).calls.slice().reverse();
    if (o.cmd === 'recent') {
        const items = calls.slice(0, o.limit).map(c => ({ id: c.id, session: c.session, timestamp: c.timestamp, call: label(c), rejected: c.rejected, denied: c.denied }));
        if (o.json)
            return out({ calls: items });
        out('Choose a recent permission prompt or call (read-only; nothing runs):');
        for (const c of items)
            out(`  ${c.id}: ${c.call}${c.rejected || c.denied ? ' [previously rejected/denied]' : ' [past approval unknown unless recorded]'}`);
        return;
    }
    const selected = calls.find(c => c.id === o.args[0]);
    if (!selected)
        fail('selected recent call not found; run recent again');
    const decision = engine.decide(selected);
    let rule;
    if (selected.name === 'Bash' && typeof selected.input.command === 'string' && !/[*?;|&<>$`\r\n]/.test(selected.input.command))
        rule = `Bash(${selected.input.command})`;
    else if (/^mcp__[^*()]+__[^*()]+$/.test(selected.name))
        rule = selected.name;
    else if (['Read', 'Edit', 'Write'].includes(selected.name) && typeof selected.input.file_path === 'string') {
        const path = relative(o.cwd, resolve(o.cwd, selected.input.file_path)).replace(/\\/g, '/');
        if (path && !path.startsWith('..') && !/[*?()]/.test(path))
            rule = `${selected.name === 'Write' ? 'Edit' : selected.name}(/${path})`;
    }
    const afterSettings = { ...settings, rules: rule ? [...settings.rules, { rule, kind: 'allow', scope: 'local', file: '(preview only)', base: o.cwd }] : settings.rules };
    const after = new Engine(afterSettings, engine.env, engine.mode);
    if (rule && prediction(after.decide(selected), engine.mode, settings.denyInsteadOfPrompting) !== 'ALLOW')
        rule = undefined;
    const examples = calls.map(call => ({ id: call.id, call: label(call),
        evidence: call.rejected || call.denied ? 'previously rejected' : call.approvalObserved ? 'observed approval' : 'unknown past decision',
        before: prediction(engine.decide(call), engine.mode, settings.denyInsteadOfPrompting),
        after: rule ? prediction(after.decide(call), engine.mode, settings.denyInsteadOfPrompting) : undefined,
    })).sort((a, b) => ['previously rejected', 'observed approval', 'unknown past decision'].indexOf(a.evidence) - ['previously rejected', 'observed approval', 'unknown past decision'].indexOf(b.evidence));
    if (o.json)
        return out({ selected: selected.id, decision: jsonDecision(decision), proposedRule: rule ?? null, examples, writes: false });
    out(`Selected: ${label(selected)}\n${describe(decision)}`);
    out(rule ? `Narrow exact-match preview: ${rule} (not saved)` : 'No narrow supported change found; settings unchanged.');
    for (const evidence of ['previously rejected', 'observed approval', 'unknown past decision']) {
        out(evidence + ':');
        for (const c of examples.filter(x => x.evidence === evidence).slice(0, o.limit))
            out(`  ${c.call}: today ${c.before}${c.after ? ' -> ' + c.after : ''}`);
    }
    out('No command executed and no permission changed. Review the complete rule before editing settings yourself.');
}
function label(c) {
    if (c.name === 'Bash')
        return String(c.input?.command ?? '').replace(/\s+/g, ' ').slice(0, 100);
    const v = c.input?.file_path ?? c.input?.path ?? c.input?.url;
    return v ? `${c.name}(${v})` : c.name;
}
let jsonMode = false;
let markdownMode = false;
function out(x) {
    if (jsonMode && typeof x !== 'string')
        process.stdout.write(JSON.stringify(x, null, 2) + '\n');
    else if (markdownMode)
        process.stdout.write(String(x).split('\n').map(line => '    ' + line).join('\n') + '\n');
    else
        process.stdout.write(String(x) + '\n');
}
export function main(argv) {
    const o = parseArgs(argv);
    jsonMode = o.json;
    markdownMode = o.markdown;
    setColor(o.color && !o.json && !o.markdown);
    if (o.json && o.markdown)
        fail('choose either --json or --markdown');
    if (o.cmd === 'conformance') {
        process.exitCode = conformance(o);
        return;
    }
    if (o.live || o.offline || o.acknowledgeCost || o.records || o.outDir || o.quotaFile || o.controlsOnly)
        fail('live/offline/records/out/quota/controls options apply to conformance only');
    if (o.bundle && o.cmd !== 'report')
        fail('--bundle applies to report only');
    if (o.cmd === 'cache') {
        if (o.args.join(' ') !== 'clear' || !o.cacheDir)
            fail('use cache clear --cache-dir <dir>');
        const removed = clearCache(o.cacheDir);
        return o.json ? out({ removed }) : out(`Removed ${removed} aggregate cache files.`);
    }
    if (o.cacheDir && !['report', 'blocked'].includes(o.cmd))
        fail('--cache-dir applies to report and blocked only; test-rule needs original input');
    const client = installedCompatibility();
    if (client.warning)
        process.stderr.write(client.warning + '\n');
    const env = { home: o.home, cwd: o.cwd, platform: process.platform, claudeDir: o.claudeDir, extraSettings: o.settings };
    const settings = loadSettings(env);
    const validModes = ['default', 'acceptEdits', 'plan', 'dontAsk', 'bypassPermissions', 'auto'];
    if (o.mode && !validModes.includes(o.mode))
        fail(`unknown mode ${o.mode}; use one of ${validModes.join(', ')}`);
    const engine = new Engine(settings, env, o.mode ?? settings.defaultMode);
    switch (o.cmd) {
        case 'recent':
        case 'inspect': return cmdRecent(o, settings, engine);
        case 'check': return cmdCheck(o, engine);
        case 'lint': return cmdLint(o, settings);
        case 'rules': return cmdRules(o, settings);
        case 'blocked': return cmdBlocked(o, engine);
        case 'test-rule': return cmdTestRule(o, settings, engine);
        default: return cmdReport(o, settings, engine);
    }
}
