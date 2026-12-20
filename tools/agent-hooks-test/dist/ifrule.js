// Evaluates a hook handler's `if` field, which holds one permission rule such as
// "Bash(git *)" or "Edit(*.ts)". Claude Code documents this filter as best effort.
import { subcommands } from './bash.js';
import { matchBash, matchPath, matchToolName, matchWebFetch } from './rules.js';
// The tool part of an `if` rule must name the called tool itself. Measured on Claude Code 2.1.295 (live hook
// runs): Edit(...) did not fire for Write or NotebookEdit calls, and Read(...) did not fire for Grep or Glob calls;
// Write(...), NotebookEdit(...), Glob(...) and Grep did fire for their own tools. Agent and Task name the same tool.
// Bash also covering Monitor is from the docs and was not run live.
const FAMILY = {
    Bash: ['Bash', 'Monitor'],
};
const PATH_TOOLS = new Set(['Edit', 'Read', 'Write', 'NotebookEdit', 'Grep', 'Glob']);
export function evalIf(rule, tool, input, ctx) {
    const m = /^([^()]+?)(?:\((.*)\))?$/s.exec(rule.trim());
    if (!m)
        return { matches: false, why: `if "${rule}" is not in Tool or Tool(pattern) form` };
    const ruleTool = m[1].trim();
    const spec = m[2];
    const family = FAMILY[ruleTool] ?? [];
    if (!family.includes(tool) && !matchToolName(ruleTool, tool))
        return { matches: false, why: `if "${rule}" is for ${ruleTool}, not ${tool}` };
    if (spec === undefined || spec === '*' || spec === '')
        return { matches: true, why: `if "${rule}" covers every ${ruleTool} call` };
    const inp = input && typeof input === 'object' ? input : {};
    if (ruleTool === 'Bash' || ruleTool === 'PowerShell') {
        const cmd = typeof inp.command === 'string' ? inp.command : '';
        const { subs, unparseable } = subcommands(cmd, false);
        if (unparseable)
            return { matches: true, why: `could not split the command, and Claude Code then runs the hook without applying if "${rule}"` };
        const hit = subs.find(s => s.text && matchBash(spec, s.text));
        if (hit)
            return { matches: true, why: `if "${rule}" matches subcommand "${hit.text}"` };
        const moreThanName = /\s/.test(spec.trim().replace(/(:\*| \*)$/, ''));
        if (moreThanName && /\$\(|`|\$[A-Za-z_{]/.test(cmd))
            return { matches: true, why: `the command has $(), backticks or $VAR, and a pattern longer than the command name runs the hook anyway` };
        return { matches: false, why: `if "${rule}" matches no subcommand of "${cmd}"` };
    }
    if (PATH_TOOLS.has(ruleTool)) {
        const p = inp.file_path ?? inp.notebook_path ?? inp.path;
        if (typeof p !== 'string') {
            // Grep and Glob search the project folder when no path is given; live, Glob(**/*.md) fired for such a call
            if (ruleTool === 'Grep' || ruleTool === 'Glob')
                return { matches: true, why: `no path in the input; agent-hooks-test can't evaluate if "${rule}" and assumes it runs` };
            return { matches: false, why: `no file path in the input to test if "${rule}"` };
        }
        const ok = matchPath(spec, p, { cwd: ctx.cwd, home: ctx.home, base: ctx.cwd, kind: 'allow', platform: ctx.platform });
        return { matches: ok, why: ok ? `if "${rule}" matches ${p}` : `if "${rule}" does not match ${p}` };
    }
    if (ruleTool === 'WebFetch') {
        const ok = typeof inp.url === 'string' && matchWebFetch(spec, inp.url);
        return { matches: ok, why: ok ? `if "${rule}" matches ${inp.url} (per the docs; not confirmed in a live run on Claude Code 2.1.295)` : `if "${rule}" does not match ${inp.url ?? '(no url)'}` };
    }
    return { matches: true, why: `agent-hooks-test can't evaluate if "${rule}"; assumed to run` };
}
