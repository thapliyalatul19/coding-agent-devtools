// context-loss-check: compare retained summary text with source facts, from the session transcript JSONL.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { extractFacts } from './extract.js';
import { renderJson, renderMarkdown, renderRestore, renderText } from './report.js';
import { listSessionFiles, locations, projectDir, resolveSession, summarizeSession } from './sessions.js';
import { NOT_SEPARATED_NOTE, findCompactions, isSubagentOnly, messageCount, parseTranscript } from './transcript.js';
import { captureHook, restoreHook } from './hooks.js';
export const HOOK_MAX_CHARS = 1000; // conservative UTF-8 byte cap, also enforced by renderer
const PRIVACY_NOTE = 'Privacy: this report can contain conversation text and local paths. Review it before sharing.';
function version() {
    try {
        const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
        return String(pkg.version ?? '0.0.0');
    }
    catch {
        return '0.0.0';
    }
}
const HELP = `context-loss-check - compare user facts with a summary or handoff file

Installed plugin: /context-loss-check:what-did-compact-drop

Usage:
  context-loss-check [session.jsonl | sessionId] [options]   diff each compaction against its summary
  context-loss-check list [options]                          list sessions in the project folder
  context-loss-check report <session.jsonl> --against <file> compare with a handoff or checkpoint
  context-loss-check restore [session.jsonl | sessionId] --preview  print a bounded review preview

With no session argument, the most recent session of the current project folder is used
(~/.claude/projects/<cwd with non-alphanumerics replaced by ->/).

Options:
  --cwd <dir>          project directory to look up sessions for (default: current directory)
  --home <dir>         home directory that holds .claude/ (default: CLAUDE_CONFIG_DIR or ~/.claude)
  --last               only the last compaction
  --compaction <n|latest> select a compaction (same as --index / --last)
  --against <file>     compare the whole session with this handoff file
  --index <n>          only compaction n (1-based)
  --cumulative         check facts from the whole session so far (not just since the previous compaction)
                       against each summary
  --all                also list kept items and every read file / command
  --json               machine-readable output
  --markdown           markdown report
  --no-color           disable colors (NO_COLOR is also respected)
  --fail-on-missing    exit 1 on an active user instruction not mentioned or possibly contradicted
  -h, --help           show this help
  -v, --version        show version

restore options:
  --preview            preview only (default); no automatic injection or execution
  --include-partial    also include items the summary only partly kept
  --source <id>        include only facts from this source message in the editable preview (repeatable)
  --out <file>         write the block to a new file
  --force              allow restore --out to overwrite an existing file
  --hook               optional capture/restore hook; requires --state-dir to enable local state writes
  --state-dir <dir>    explicit private state directory (contains captured summary text); default off

Optional hook capture:
  context-loss-check capture --hook --state-dir <dir>  accepts PostCompact JSON on stdin

Reads the selected transcript and optional handoff. Sends nothing over the network.
`;
export class UsageError extends Error {
}
export function parseArgs(argv, env = process.env, isTTY = false) {
    const o = {
        cmd: 'diff',
        cwd: process.cwd(),
        last: false,
        cumulative: false,
        all: false,
        json: false,
        markdown: false,
        color: isTTY && !env.NO_COLOR,
        failOnMissing: false,
        includePartial: false,
        hook: false,
    };
    const positional = [];
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--source') {
            const id = argv[++i];
            if (!id)
                throw new UsageError('--source needs a message id');
            (o.sources ??= []).push(id);
            continue;
        }
        const val = () => {
            const v = argv[++i];
            if (v === undefined)
                throw new UsageError(`${a} needs a value`);
            return v;
        };
        switch (a) {
            case '-h':
            case '--help':
                o.cmd = 'help';
                break;
            case '-v':
            case '--version':
                o.cmd = 'version';
                break;
            case '--cwd': {
                // keep absolute paths as given: Claude Code names project folders after the exact cwd string
                const v = val();
                o.cwd = isAbsolute(v) ? v : resolve(v);
                break;
            }
            case '--home':
                o.home = val();
                break;
            case '--last':
                o.last = true;
                break;
            case '--state-dir':
                o.stateDir = val();
                break;
            case '--against':
                o.against = val();
                break;
            case '--preview':
                break;
            case '--compaction': {
                const selection = val();
                if (selection === 'latest')
                    o.last = true;
                else {
                    const n = Number(selection);
                    if (!Number.isInteger(n) || n < 1)
                        throw new UsageError('--compaction needs a positive integer or latest');
                    o.index = n;
                }
                break;
            }
            case '--index': {
                const n = Number(val());
                if (!Number.isInteger(n) || n < 1)
                    throw new UsageError('--index needs a positive integer');
                o.index = n;
                break;
            }
            case '--all':
                o.all = true;
                break;
            case '--cumulative':
                o.cumulative = true;
                break;
            case '--json':
                o.json = true;
                break;
            case '--markdown':
            case '--md':
                o.markdown = true;
                break;
            case '--no-color':
                o.color = false;
                break;
            case '--color':
                o.color = true;
                break;
            case '--fail-on-missing':
                o.failOnMissing = true;
                break;
            case '--include-partial':
                o.includePartial = true;
                break;
            case '--force':
                o.force = true;
                break;
            case '--out':
                o.out = val();
                break;
            case '--hook':
                o.hook = true;
                break;
            default:
                if (a.startsWith('-'))
                    throw new UsageError(`unknown option ${a}`);
                positional.push(a);
        }
    }
    if (o.cmd === 'diff' && positional.length) {
        if (positional[0] === 'report')
            positional[0] = 'diff';
        if (positional[0] === 'list' || positional[0] === 'restore' || positional[0] === 'capture' || positional[0] === 'diff') {
            o.cmd = positional.shift();
        }
        else if (positional[0] === 'help') {
            o.cmd = 'help';
            positional.shift();
        }
    }
    if (positional.length > 1)
        throw new UsageError(`unexpected argument ${positional[1]}`);
    o.session = positional[0];
    if (o.force && (!o.out || o.cmd !== 'restore'))
        throw new UsageError('--force requires restore --out <file>');
    if (o.out && o.cmd !== 'restore')
        throw new UsageError('--out is only for `restore`');
    if (o.hook && !['restore', 'capture'].includes(o.cmd))
        throw new UsageError('--hook is only for `restore` or `capture`');
    if (o.stateDir && !o.hook)
        throw new UsageError('--state-dir requires --hook and explicitly permits local state writes');
    if (o.cmd === 'capture' && (!o.hook || !o.stateDir))
        throw new UsageError('capture requires --hook --state-dir <dir>');
    if (o.against && (o.hook || o.cmd === 'list' || o.index !== undefined || o.last))
        throw new UsageError('--against cannot be combined with list, hook or compaction selection');
    return o;
}
export function analyze(file, opts, ver = version()) {
    const t = parseTranscript(readFileSync(file, 'utf8'));
    let comps = findCompactions(t, { cumulative: opts.cumulative });
    const total = comps.filter(c => c.completed).length;
    if (opts.against) {
        const handoff = readFileSync(opts.against, 'utf8');
        const boundary = t.entries.at(-1) ?? { line: 0, type: 'system', isMeta: false, isSidechain: false, isCompactSummary: false, blocks: [] };
        comps = [{ index: 1, total: 1, boundary, trigger: 'handoff', summary: boundary, summaryText: handoff,
                segment: t.entries.filter(e => !e.isCompactSummary && !e.hookEvent), captureSource: 'handoff', completed: true }];
    }
    if (opts.index !== undefined)
        comps = comps.filter((c) => c.index === opts.index);
    else if (opts.last)
        comps = comps.slice(-1);
    const cwd = t.cwd;
    const results = comps.map((c) => {
        const ex = extractFacts(c, cwd);
        const facts = c.summary && (c.captureSource === 'handoff' || c.summaryText) ? ex.facts : [];
        return {
            index: c.index,
            total: c.total,
            trigger: c.trigger,
            preTokens: c.preTokens,
            timestamp: c.boundary.timestamp,
            summaryFound: !!c.summary && (c.captureSource === 'handoff' || !!c.summaryText),
            summaryWords: ex.summaryWords,
            segmentMessages: messageCount(c.segment),
            facts,
            nothingCheckable: facts.length === 0,
            captureSource: c.captureSource,
            completed: c.completed,
            summarySeparated: c.summarySeparated !== false,
            ...(c.summarySeparated === false ? { summaryNote: NOT_SEPARATED_NOTE } : {}),
        };
    });
    return {
        tool: 'context-loss-check',
        version: ver,
        file,
        sessionId: t.sessionId,
        badLines: t.badLines,
        unknownShapes: t.unknownShapes,
        duplicateEntries: t.duplicateEntries,
        conflictingIds: t.conflictingIds,
        sidechainLines: isSubagentOnly(t.entries) ? 0 : t.entries.filter((e) => e.isSidechain).length,
        compactionsInSession: total,
        cumulative: !!opts.cumulative,
        compactions: results,
        against: opts.against,
    };
}
function anyInstructionMissing(r) {
    return r.compactions.some((c) => c.facts.some((f) => f.kind === 'instruction' && f.lifecycle === 'active' && ['not mentioned', 'possible contradiction'].includes(f.status)));
}
async function readStdin(timeoutMs = 5000) {
    if (process.stdin.isTTY)
        return '';
    return new Promise((res) => {
        let data = '';
        const timer = setTimeout(() => res(data), timeoutMs);
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (d) => (data += d));
        process.stdin.on('end', () => {
            clearTimeout(timer);
            res(data);
        });
        process.stdin.on('error', () => {
            clearTimeout(timer);
            res(data);
        });
    });
}
/** Parse hook stdin. Returns the transcript path to use, or a reason to stay silent. */
export function hookTarget(stdin) {
    let o;
    try {
        o = JSON.parse(stdin || '{}');
    }
    catch {
        return { reason: 'stdin is not JSON' };
    }
    if (!o || typeof o !== 'object')
        return { reason: 'stdin is not a JSON object' };
    if (o.source !== undefined && o.source !== 'compact')
        return { reason: `source is "${o.source}", not "compact"` };
    if (typeof o.transcript_path !== 'string' || !o.transcript_path.endsWith('.jsonl'))
        return { reason: 'no transcript_path' };
    const p = o.transcript_path.startsWith('~') ? o.transcript_path.replace(/^~/, process.env.HOME ?? process.env.USERPROFILE ?? '~') : o.transcript_path;
    if (!existsSync(p))
        return { reason: `transcript not found: ${p}` };
    return { path: p };
}
async function runHook(o) {
    if (!o.stateDir)
        return 0; // default off; no filesystem write or restore without explicit configuration
    try {
        const input = await readStdin(1000);
        if (o.cmd === 'capture')
            captureHook(input, o.stateDir);
        else {
            const text = restoreHook(input, o.stateDir, o.includePartial);
            if (text)
                process.stdout.write(text);
        }
    }
    catch {
        process.stderr.write('context-loss-check: hook cycle unavailable; no context restored.\n');
    }
    return 0; // fail open for host continuation, closed for injection
}
export async function main(argv) {
    let o;
    try {
        o = parseArgs(argv, process.env, !!process.stdout.isTTY);
    }
    catch (e) {
        process.stderr.write(`context-loss-check: ${e.message}\nRun context-loss-check --help for usage.\n`);
        return 2;
    }
    if (o.cmd === 'help') {
        process.stdout.write(HELP);
        return 0;
    }
    if (o.cmd === 'version') {
        process.stdout.write(version() + '\n');
        return 0;
    }
    if (o.hook)
        return runHook(o);
    process.stderr.write(PRIVACY_NOTE + '\n');
    const loc = locations(o.home);
    if (o.cmd === 'list') {
        const dir = projectDir(o.cwd, loc);
        const sessions = listSessionFiles(dir).map(summarizeSession);
        if (o.json) {
            process.stdout.write(JSON.stringify({ tool: 'context-loss-check', projectDir: dir, sessions }, null, 2) + '\n');
            return 0;
        }
        if (!sessions.length) {
            process.stdout.write(`No sessions found in ${dir}\n`);
            return 0;
        }
        const lines = [`Sessions in ${dir}`, ''];
        lines.push(['modified (UTC)  ', 'session id                          ', 'compactions', 'triggers      ', 'last preTokens', 'first prompt'].join('  '));
        for (const s of sessions) {
            lines.push([
                s.modified.slice(0, 16).replace('T', ' '),
                s.sessionId.padEnd(36),
                String(s.compactions).padStart(11),
                (s.triggers.join(',') || '-').slice(0, 14).padEnd(14),
                (s.lastPreTokens !== undefined ? s.lastPreTokens.toLocaleString('en-US') : '-').padStart(14),
                s.firstPrompt ?? '',
            ].join('  '));
        }
        process.stdout.write(lines.join('\n') + '\n');
        return 0;
    }
    const found = resolveSession(o.session, o.cwd, loc);
    if (!found.path) {
        process.stderr.write(`context-loss-check: no session transcript found. Looked in:\n  ${found.tried.join('\n  ')}\nUse --cwd, --home, or pass a .jsonl path.\n`);
        return 2;
    }
    if (o.cmd === 'restore') {
        const r = analyze(found.path, { last: !o.against && o.index === undefined, index: o.index, cumulative: o.cumulative, against: o.against });
        process.stderr.write(`Selected chat: ${r.sessionId ?? found.path}\n`);
        if (o.sources?.length && r.compactions[0])
            r.compactions[0].facts = r.compactions[0].facts.filter(f => o.sources.includes(f.sourceMessageId));
        const text = renderRestore(r.compactions[0], { includePartial: o.includePartial, hook: false });
        if (o.out) {
            try {
                writeFileSync(o.out, text, { flag: o.force ? 'w' : 'wx' });
            }
            catch (error) {
                if (error.code === 'EEXIST') {
                    process.stderr.write(`context-loss-check: ${o.out} already exists; choose a new file or pass --force to overwrite it. Nothing changed.\n`);
                    return 2;
                }
                throw error;
            }
            process.stderr.write(`context-loss-check: wrote ${o.out}\n`);
        }
        else
            process.stdout.write(text);
        return o.failOnMissing && anyInstructionMissing(r) ? 1 : 0;
    }
    const r = analyze(found.path, { last: o.last, index: o.index, cumulative: o.cumulative, against: o.against });
    if (o.json)
        process.stdout.write(renderJson(r));
    else if (o.markdown)
        process.stdout.write(renderMarkdown(r, { all: o.all }));
    else
        process.stdout.write(renderText(r, { all: o.all }, { color: o.color }));
    return o.failOnMissing && anyInstructionMissing(r) ? 1 : 0;
}
