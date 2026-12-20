import { closeSync, existsSync, openSync, readSync } from 'node:fs';
import { commandShape, isExecutable, which } from './command.js';
import { CODEX_EVENTS, closest, DEAD_CLAUDE_TOOLS, eventInfo, eventsFor, FILE_WRITE_TOOLS, OLD_CLAUDE_TOOL_NAMES, SHELL_TOOLS, toolsFor, } from './events.js';
import { planMatcher, toolAliases } from './matcher.js';
export function pathVars(h, cwd, home) {
    return { CLAUDE_PROJECT_DIR: cwd, CLAUDE_PLUGIN_ROOT: h.pluginRoot, CLAUDE_PLUGIN_DATA: h.pluginData, HOME: home };
}
/** Tool names a PreToolUse matcher covers, out of a list. */
export function coveredTools(h, tools) {
    const plan = planMatcher(h.agent, h.event, h.matcher);
    if (plan.kind === 'all' || plan.kind === 'ignored')
        return [...tools];
    if (plan.kind === 'invalid')
        return [];
    return tools.filter(t => {
        const cands = toolAliases(h.agent, t);
        return plan.kind === 'exact' ? plan.names.some(n => cands.includes(n)) : cands.some(c => plan.regex.test(c));
    });
}
const SAMPLE_MCP = 'mcp__server__tool';
function lintMatcher(h, add, ev) {
    const info = eventInfo(h.agent, h.event);
    if (!info)
        return;
    const plan = planMatcher(h.agent, h.event, h.matcher);
    const shown = JSON.stringify(h.matcher);
    if (plan.kind === 'invalid') {
        add({ level: 'error', rule: 'matcher-invalid', message: `matcher ${shown} is not valid (${plan.error}), so this hook never fires`, fix: 'fix the pattern, or use an exact name such as "Bash" or a list such as "Edit|Write"' });
        return;
    }
    if (plan.kind === 'ignored') {
        add({ level: 'warn', rule: 'matcher-ignored', message: `${h.event} has no matcher support, so matcher ${shown} is ignored and the hook fires every time`, fix: 'remove the matcher, or filter inside the script' });
        return;
    }
    if (plan.kind === 'all')
        return;
    const isTool = info.matcherField === 'tool_name';
    const known = isTool ? toolsFor(h.agent) : info.values;
    if (plan.kind === 'exact') {
        for (const n of plan.names) {
            if (isTool && n.startsWith('mcp__')) {
                if (!/^mcp__.+__.+$/.test(n)) {
                    add({ level: 'error', rule: 'matcher-mcp-prefix', message: `"${n}" is compared as an exact tool name and matches no tool; MCP tools are named mcp__<server>__<tool>`, fix: `use "${n.replace(/_+$/, '')}__.*" to match every tool of that server` });
                }
                continue;
            }
            if (!known)
                continue;
            if (isTool && h.agent === 'claude') {
                const dead = DEAD_CLAUDE_TOOLS[n];
                if (dead) {
                    const alone = plan.names.every(x => DEAD_CLAUDE_TOOLS[x]);
                    add({ level: 'warn', rule: 'matcher-dead-tool', message: `"${n}" is not a tool in current Claude Code, so ${alone ? 'this hook never fires' : 'that part of the matcher never matches'}: ${dead.why}${ev ? ` (0 of ${ev.calls.toLocaleString('en-US')} real calls in ${ev.days} days)` : ''}`, fix: dead.fix });
                    continue;
                }
                const now = OLD_CLAUDE_TOOL_NAMES[n];
                if (now) {
                    const both = plan.names.includes(now);
                    add({ level: 'info', rule: 'matcher-old-name', message: `"${n}" is the old name of ${now}; it still matches ${now} calls${both ? `, so it is redundant next to "${now}"` : ''}`, fix: both ? `remove "${n}"` : `write "${now}"` });
                    continue;
                }
            }
            const aliases = h.agent === 'codex' ? ['Edit', 'Write'] : [];
            if (known.includes(n) || aliases.includes(n))
                continue;
            if (isTool && ev && h.agent === 'claude') {
                const calls = ev.byTool.get(n) ?? 0;
                if (calls > 0)
                    continue; // a custom or newer tool that really runs
                const c0 = closest(n, [...known, ...ev.byTool.keys()].filter(x => x !== n));
                add({ level: 'warn', rule: 'matcher-no-calls', message: `"${n}" never matched in ${ev.days} days of your own sessions (0 of ${ev.calls.toLocaleString('en-US')} calls) and is not a built-in tool${c0 ? `; did you mean "${c0.name}"?` : ''}`, fix: c0 ? `write "${c0.name}"` : 'check the tool name, or remove it' });
                continue;
            }
            const c = closest(n, [...known, ...aliases]);
            if (c?.caseOnly) {
                add({ level: 'error', rule: 'matcher-case', message: `"${n}" never matches: names are case-sensitive and the ${isTool ? 'tool' : 'value'} is "${c.name}"`, fix: `write "${c.name}"` });
            }
            else if (c) {
                add({ level: 'warn', rule: 'matcher-unknown', message: `"${n}" is not a known ${isTool ? 'tool name' : `${h.event} matcher value`}; did you mean "${c.name}"?`, fix: `write "${c.name}"${isTool ? ` (or ignore this if "${n}" is a custom tool)` : ''}` });
            }
            else if (!isTool) {
                add({ level: 'warn', rule: 'matcher-unknown', message: `"${n}" is not a known ${h.event} matcher value (${known.join(', ')})` });
            }
            else if (h.agent === 'codex') {
                add({ level: 'info', rule: 'matcher-unknown', message: `"${n}" is not a tool name Codex documents (Bash, apply_patch, mcp__server__tool)` });
            }
            else {
                add({ level: 'info', rule: 'matcher-unknown', message: `"${n}" is not a built-in Claude Code tool; fine if it is a custom or SDK tool` });
            }
        }
        return;
    }
    // regex
    const re = plan.regex;
    if (!known)
        return;
    const pool = isTool ? [...known, SAMPLE_MCP] : known;
    const hits = pool.filter(t => toolAliases(h.agent, t).some(c => re.test(c)));
    const src = re.source;
    if (!hits.length) {
        if (isTool && /mcp/.test(src))
            return; // targets MCP tools we can't list
        const ci = new RegExp(src, 'i');
        const ciHits = pool.filter(t => ci.test(t));
        if (ciHits.length)
            add({ level: 'error', rule: 'matcher-case', message: `regex ${shown} matches no ${isTool ? 'tool' : 'value'}; matching is case-sensitive (it would match ${ciHits.slice(0, 3).join(', ')} ignoring case)`, fix: `fix the case, e.g. ${JSON.stringify(src.replace(new RegExp(ciHits[0], 'i'), ciHits[0]))}` });
        else
            add({ level: isTool ? 'info' : 'warn', rule: 'matcher-unknown', message: `regex ${shown} matches no ${isTool ? 'built-in tool' : `known ${h.event} value`}${isTool ? '; fine if it targets a custom tool' : ''}` });
        return;
    }
    if (isTool && h.agent === 'claude') {
        // unanchored regexes match more than people expect: "Edit.*" also matches NotebookEdit
        let anchored = null;
        try {
            anchored = new RegExp(`^(?:${src})$`);
        }
        catch {
            anchored = null;
        }
        const named = anchored ? hits.filter(t => anchored.test(t)) : [];
        const extra = hits.filter(t => t !== SAMPLE_MCP && !named.includes(t));
        if (named.length && extra.length && !/^\.\*$|^\.\+$/.test(src)) {
            add({ level: 'info', rule: 'matcher-broad', message: `regex ${shown} is unanchored, so it also matches ${extra.slice(0, 5).join(', ')}${extra.length > 5 ? ', ...' : ''}`, fix: `anchor it, e.g. "^(${named.join('|')})$", if that is not intended` });
        }
    }
}
function lintHandler(h, cwd, opts, add) {
    const hd = h.handler;
    const info = eventInfo(h.agent, h.event);
    const types = h.agent === 'codex' ? ['command', 'mcp_tool', 'prompt', 'agent'] : ['command', 'http', 'mcp_tool', 'prompt', 'agent'];
    if (!types.includes(hd.type)) {
        add({ level: 'error', rule: 'handler-type', message: `handler type ${JSON.stringify(hd.raw.type)} is not one of ${types.join(', ')}`, fix: hd.command ? 'add "type": "command"' : undefined });
        return;
    }
    if (h.agent === 'codex' && (hd.type === 'prompt' || hd.type === 'agent')) {
        add({ level: 'warn', rule: 'codex-skipped', message: `Codex parses "${hd.type}" handlers but skips them, so this hook never runs` });
    }
    if (hd.if !== undefined && h.agent === 'claude') {
        if (info && !info.ifField)
            add({ level: 'error', rule: 'if-never-runs', message: `"if" is only evaluated on tool events; on ${h.event} a hook with "if" set never runs`, fix: 'remove "if"' });
        if (/&&|\|\||\)\s*,\s*[A-Za-z]/.test(hd.if))
            add({ level: 'warn', rule: 'if-single-rule', message: `"if" holds exactly one permission rule; "${hd.if}" looks like several`, fix: 'use a separate handler for each rule' });
    }
    const t = hd.timeout;
    if (hd.raw.timeout !== undefined && (t === undefined || !(t > 0))) {
        add({ level: 'error', rule: 'timeout-invalid', message: `timeout ${JSON.stringify(hd.raw.timeout)} is not a positive number of seconds` });
    }
    else if (t !== undefined && t > 0) {
        if (t < 1 && h.event !== 'SessionEnd')
            add({ level: 'warn', rule: 'timeout-short', message: `timeout ${t}s is very short; a slow start (node, python, npx) makes the hook time out and, on most events, not decide anything`, fix: 'timeout is in seconds; try 5-30' });
        else if (t >= 1000)
            add({ level: 'warn', rule: 'timeout-units', message: `timeout ${t} is in seconds (${(t / 60).toFixed(0)} minutes); did you mean milliseconds?`, fix: `use ${Math.max(1, Math.round(t / 1000))}` });
        else if (t > 120 && info?.canBlock && !hd.async)
            add({ level: 'info', rule: 'timeout-long', message: `timeout ${t}s on ${h.event}: a stuck hook holds up the session that long` });
    }
    if (hd.type !== 'command')
        return;
    if (!hd.command || !hd.command.trim()) {
        add({ level: 'error', rule: 'command-missing', message: 'command hook has no "command"' });
        return;
    }
    if (h.agent === 'claude' && hd.args && !/[\\/]/.test(hd.command) && /\s/.test(hd.command.trim())) {
        add({ level: 'error', rule: 'exec-form-spaces', message: `with "args" set, "command" is the program name only; "${hd.command}" names no program`, fix: 'move the extra words into "args"' });
    }
    if (h.agent === 'codex' && hd.args)
        add({ level: 'warn', rule: 'codex-args', message: '"args" is not a documented Codex hook field; Codex may run "command" without them' });
    const v = pathVars(h, cwd, opts.home);
    const placeholders = /\$\{?CLAUDE_PLUGIN_(ROOT|DATA)\}?/.test(hd.command + (hd.args ?? []).join(' '));
    if (placeholders && !h.pluginRoot && (h.source === 'user' || h.source === 'project' || h.source === 'local' || h.source === 'managed')) {
        add({ level: 'error', rule: 'plugin-root-outside-plugin', message: 'uses CLAUDE_PLUGIN_ROOT/DATA, which is set only for hooks that come from a plugin', fix: 'use an absolute path or ${CLAUDE_PROJECT_DIR}' });
        return;
    }
    if (!hd.args && /(^|[^"'\w])\$\{?CLAUDE_(PROJECT_DIR|PLUGIN_ROOT|PLUGIN_DATA)\}?[^"'\s]*(\s|$)/.test(hd.command) && !/["']\$\{?CLAUDE_/.test(hd.command)) {
        add({ level: 'info', rule: 'unquoted-placeholder', message: 'path placeholder is not quoted; the hook breaks when the path has a space', fix: 'wrap it in double quotes, or use exec form ("command": "node", "args": [...])' });
    }
    const shape = commandShape(hd, h.agent, v);
    if (shape.skipped)
        return;
    const platform = opts.platform ?? process.platform;
    if (shape.executable && !/[\\/]/.test(shape.executable) && !which(shape.executable, opts.env, platform)) {
        add({ level: 'error', rule: 'missing-program', message: `"${shape.executable}" is not on PATH here, so the hook fails to start (a failed hook does not block anything)`, fix: `install it, or use its full path` });
    }
    if (shape.script) {
        const placeholderInPath = /\$\{?CLAUDE_|\$env:/.test(shape.script);
        if (placeholderInPath)
            return;
        if (!existsSync(shape.script)) {
            add({ level: 'error', rule: 'missing-script', message: `script not found: ${shape.script}`, fix: 'fix the path; a hook that cannot start does not block anything unless "onFailure": "block" is set' });
        }
        else {
            if (shape.via === 'direct' && !isExecutable(shape.script, platform)) {
                add({ level: 'error', rule: 'not-executable', message: `${shape.script} is run directly but is not executable`, fix: `chmod +x ${shape.script}, or run it through its interpreter` });
            }
            if (shape.via === 'direct' && platform !== 'win32') {
                try {
                    const fd = openSync(shape.script, 'r');
                    const buf = Buffer.alloc(2);
                    try {
                        readSync(fd, buf, 0, 2, 0);
                    }
                    finally {
                        closeSync(fd);
                    }
                    const head = buf.toString('utf8');
                    if (head !== '#!' && !/\.(exe|bin)$/.test(shape.script))
                        add({ level: 'warn', rule: 'no-shebang', message: `${shape.script} has no #! line, so the system may not know how to run it` });
                }
                catch { /* unreadable */ }
            }
        }
        if (shape.relative && h.source !== 'file') {
            add({ level: 'warn', rule: 'relative-path', message: 'script path is relative, so it breaks when the current directory changes (after cd, in subfolders and worktrees)', fix: h.pluginRoot ? 'prefix it with "${CLAUDE_PLUGIN_ROOT}/"' : h.agent === 'codex' ? 'use an absolute path' : 'prefix it with "$CLAUDE_PROJECT_DIR/" (quoted), or use an absolute path' });
        }
    }
}
function lintCodexCompat(h, add) {
    if (h.agent !== 'claude')
        return;
    if (!CODEX_EVENTS.some(e => e.name === h.event)) {
        add({ level: 'warn', rule: 'codex-event', message: `Codex has no ${h.event} event, so this hook does nothing there` });
        return;
    }
    const hd = h.handler;
    if (hd.type === 'http' || hd.type === 'prompt' || hd.type === 'agent')
        add({ level: 'warn', rule: 'codex-handler', message: `Codex does not run "${hd.type}" handlers` });
    for (const k of ['args', 'if', 'shell', 'onFailure', 'asyncRewake']) {
        if (hd.raw[k] !== undefined)
            add({ level: 'warn', rule: 'codex-field', message: `"${k}" is not a documented Codex hook field; the hook may behave differently there` });
    }
    if (h.event === 'PreToolUse') {
        const covers = coveredTools(h, ['Edit', 'Write']);
        if (covers.length)
            add({ level: 'info', rule: 'codex-apply-patch', message: 'in Codex, file edits arrive as tool "apply_patch" with the patch in tool_input.command (no file_path); check the script handles that' });
    }
}
export function lint(loaded, opts) {
    const out = [];
    const cwd = loaded.env.cwd;
    for (const p of loaded.problems)
        out.push({ level: 'error', rule: 'structure', message: p.message, file: p.file, where: p.where });
    for (const f of loaded.files)
        if (f.error)
            out.push({ level: 'error', rule: 'parse', message: `cannot parse: ${f.error}`, file: f.file });
    for (const h of loaded.hooks) {
        const add = (f) => out.push({ ...f, file: h.file, where: h.where, hookId: h.id });
        const info = eventInfo(h.agent, h.event);
        if (!info) {
            const c = closest(h.event, eventsFor(h.agent).map(e => e.name));
            add({
                level: 'error', rule: 'unknown-event',
                message: `"${h.event}" is not a ${h.agent === 'codex' ? 'Codex' : 'Claude Code'} hook event, so this hook never fires${c ? `; did you mean "${c.name}"?` : ''}`,
                fix: c ? `rename the key to "${c.name}"` : undefined,
            });
            continue;
        }
        if (h.trust === 'modified')
            add({ level: 'warn', rule: 'codex-changed', message: 'Codex will not run this hook: it changed after you trusted it (its hash no longer matches the trust record in config.toml)', fix: 'open /hooks in Codex, review the change and trust it again' });
        else if (h.trust === 'untrusted')
            add({ level: 'warn', rule: 'codex-untrusted', message: 'Codex will not run this hook: it has never been trusted (no trust record in config.toml)', fix: 'open /hooks in Codex, review it and trust it' });
        else if (h.inactive)
            add({ level: 'info', rule: 'inactive', message: `does not run: ${h.inactive}` });
        lintMatcher(h, add, opts.evidence);
        lintHandler(h, cwd, opts, add);
        if (opts.codexCompat)
            lintCodexCompat(h, add);
    }
    out.push(...coverageGaps(loaded));
    return out;
}
/**
 * A PreToolUse guard on Edit/Write with no guard on the shell: in auto mode Claude often
 * edits files through Bash (sed -i, cat > file, tee), and those calls never reach an Edit hook.
 */
export function coverageGaps(loaded) {
    const out = [];
    for (const agent of ['claude', 'codex']) {
        const pre = loaded.hooks.filter(h => h.agent === agent && h.event === 'PreToolUse' && !h.inactive && !h.handler.async);
        if (!pre.length)
            continue;
        const fileGuards = pre.filter(h => coveredTools(h, FILE_WRITE_TOOLS).length > 0);
        const shellCovered = new Set(pre.flatMap(h => coveredTools(h, SHELL_TOOLS)));
        const editOnly = fileGuards.filter(h => !coveredTools(h, ['Bash']).length);
        if (editOnly.length && !shellCovered.has('Bash')) {
            const h = editOnly[0];
            out.push({
                level: 'warn', rule: 'bash-gap', hookId: h.id, file: h.file, where: h.where,
                message: `PreToolUse guards ${coveredTools(h, FILE_WRITE_TOOLS).join('/')} but nothing guards Bash: edits made through the shell (sed -i, cat > file, tee) skip it, which Claude does in auto mode (anthropics/claude-code#87971)`,
                fix: 'add a PreToolUse hook with matcher "Bash" that checks commands that write files, or use permission deny rules',
            });
        }
        if (agent === 'claude' && shellCovered.has('Bash') && !shellCovered.has('PowerShell')) {
            const h = pre.find(x => coveredTools(x, ['Bash']).length);
            out.push({
                level: 'info', rule: 'powershell-gap', hookId: h.id, file: h.file, where: h.where,
                message: 'a Bash guard does not run for the PowerShell tool, which Claude uses on Windows',
                fix: 'match "Bash|PowerShell" if the project is used on Windows',
            });
        }
    }
    return out;
}
