import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { confidenceRank } from './detect.js';
import { discover } from './sources.js';
import { Scanner, sortFindings } from './scan.js';
import { findRepo } from './gitindex.js';
import { scanGitHistory } from './githistory.js';
import { paint, renderHuman, toJson, displayPath, summarize } from './report.js';
import { toSarif } from './sarif.js';
import { redactMode, isRedactableFinding, redactFile, describeMode } from './redact.js';
import { runHook } from './hook.js';
import { VERSION } from './version.js';
import { ScanCache, clearScanCache } from './cache.js';
import { Progress } from './progress.js';
import { statSync } from 'node:fs';
import { guided } from './guided.js';
import { recoveryCopies } from './recovery.js';
export const HELP = `agent-secret-scan ${VERSION}
Find passwords, API keys and tokens that AI coding agents saved in plain text: Claude Code
allow rules (.claude/settings.local.json), transcripts, Codex session logs and rules, Cursor and
MCP configs. Includes passwords typed inside supported command forms.

Installed plugin: /agent-secret-scan:secret-scan

Usage
  npx agent-secret-scan@0.1.0 [scan]      Scan this project and your home folder (default, read-only)
  npx agent-secret-scan@0.1.0 redact      Replace found secrets with [REDACTED:kind] (writes; .bak first)
  npx agent-secret-scan@0.1.0 hook        Claude Code hook handler (reads the hook event JSON on stdin)

Scan options
  preview / apply      guided cleanup: --scope staged|log|project-files; log needs --log <file>
  --exclude <file>     exclude a file from guided cleanup; preview again after changing exclusions
  --expected <hash>    apply only the exact preview fingerprint; --yes confirms the write
  recover --run <dir>  list this run's exact copies; --backup-id N --action keep|restore|delete
                       restore/delete preview by default, --yes confirms
  --cwd <dir>          project folder (default: current directory)
  --project-only       only this project's transcripts, history lines and config
  --days <n>           only transcripts changed in the last n days (default: all)
  --no-home            skip your home folder; scan project files only (for CI)
  --recursive          also find agent config files in sub-folders (monorepos, CI)
  --include <file>     also scan this file (repeatable)
  --cache-dir <dir>    opt in to a metadata-only cache of unchanged clear files
  --estimate           count what each scope would read (this project, 7 days, 30 days, everything) and
                       print a small JSON with file counts, MB and estimated time; scans nothing
  --no-cache          bypass cache reads and writes
  --progress <mode>    auto (default), bar, plain or off; progress always goes to stderr
  --git-history        also scan every commit of .claude/, .mcp.json, .cursor/, .codex/ (runs git)
  --all                show low-confidence matches and every location
  --limit <n>          places to show (default 15)
  --json               machine-readable output
  --sarif              SARIF 2.1.0 on stdout (GitHub code scanning)
  --sarif-file <path>  also write SARIF to this file
  --fail-on <level>    exit 1 if a finding is at or above: high, medium (default), low, none
  --no-color           plain text (NO_COLOR is respected too)
  --home <dir>         use another home folder (for testing)

Redact options
  --dry-run            show what would change; write nothing
  --no-backup          don't keep a .bak copy (the .bak still holds the secret: delete it after checking)
  --force              also rewrite transcripts changed in the last 2 minutes

Hook options
  --block-prompts      block a prompt that holds a high-confidence secret instead of only warning

  -h, --help           this help
  -v, --version        print the version

Use "cache clear --cache-dir <dir>" to remove this tool's cache file.
Read-only unless you run "redact", "cache clear", or pass --cache-dir / --sarif-file. Runs git only with --git-history.
Sends nothing over the network. Secrets are always shown masked (first characters + length).
`;
export class UsageError extends Error {
}
export function parseArgs(argv, env = process.env, isTTY = !!process.stdout.isTTY, stderrTTY = !!process.stderr.isTTY) {
    const o = {
        cmd: 'scan', cwd: process.cwd(), home: homedir(), homeExplicit: false, days: 0, projectOnly: false, noHome: false, recursive: false, include: [],
        gitHistory: false, json: false, sarif: false, failOn: 'medium', all: false, limit: 15, color: !env.NO_COLOR && isTTY,
        dryRun: false, backup: true, force: false, blockPrompts: false, noCache: false, progress: isTTY, stderrTTY, estimate: false,
    };
    const positional = [];
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        const val = () => { const v = argv[++i]; if (v === undefined)
            throw new UsageError(`${a} needs a value`); return v; };
        switch (a) {
            case '--scope':
                o.cleanupScope = val();
                break;
            case '--log':
                o.logFile = resolve(val());
                break;
            case '--exclude':
                (o.exclude ??= []).push(val());
                break;
            case '--expected':
                o.expected = val();
                break;
            case '--yes':
                o.yes = true;
                break;
            case '--run':
                o.runDirectory = resolve(val());
                break;
            case '--backup-id':
                o.backupId = Number(val());
                if (!Number.isInteger(o.backupId) || o.backupId < 0)
                    throw new UsageError('--backup-id needs a nonnegative integer');
                break;
            case '--action':
                o.recoveryAction = val();
                break;
            case '--exposed':
                o.exposed = true;
                break;
            case '-h':
            case '--help':
                o.cmd = 'help';
                return o;
            case '-v':
            case '--version':
                o.cmd = 'version';
                return o;
            case '--cwd':
                o.cwd = resolve(val());
                break;
            case '--home':
                o.home = resolve(val());
                o.homeExplicit = true;
                break;
            case '--days': {
                const n = Number(val());
                if (!Number.isFinite(n) || n < 0)
                    throw new UsageError('--days needs a number');
                o.days = n;
                break;
            }
            case '--project-only':
                o.projectOnly = true;
                break;
            case '--no-home':
                o.noHome = true;
                break;
            case '--recursive':
                o.recursive = true;
                break;
            case '--include':
                o.include.push(val());
                break;
            case '--cache-dir':
                o.cacheDir = resolve(val());
                break;
            case '--no-cache':
                o.noCache = true;
                break;
            case '--estimate':
                o.estimate = true;
                break;
            case '--progress': {
                const v = val().toLowerCase();
                if (!['auto', 'bar', 'plain', 'off'].includes(v))
                    throw new UsageError('--progress must be auto, bar, plain or off');
                o.progressMode = v;
                break;
            }
            case '--git-history':
                o.gitHistory = true;
                break;
            case '--json':
                o.json = true;
                break;
            case '--sarif':
                o.sarif = true;
                break;
            case '--sarif-file':
                o.sarifFile = resolve(val());
                break;
            case '--fail-on': {
                const v = val().toLowerCase();
                if (!['high', 'medium', 'low', 'none'].includes(v))
                    throw new UsageError('--fail-on must be high, medium, low or none');
                o.failOn = v;
                break;
            }
            case '--all':
                o.all = true;
                break;
            case '--limit':
                o.limit = Math.max(1, Number(val()) || 15);
                break;
            case '--no-color':
                o.color = false;
                break;
            case '--color':
                o.color = true;
                break;
            case '--dry-run':
                o.dryRun = true;
                break;
            case '--no-backup':
                o.backup = false;
                break;
            case '--force':
                o.force = true;
                break;
            case '--block-prompts':
                o.blockPrompts = true;
                break;
            default:
                if (a.startsWith('-'))
                    throw new UsageError(`unknown option ${a}`);
                positional.push(a);
        }
    }
    if (positional.length) {
        const c = positional[0];
        if (c !== 'scan' && c !== 'redact' && c !== 'hook' && c !== 'cache' && c !== 'preview' && c !== 'apply' && c !== 'recover')
            throw new UsageError(`unknown command ${c}`);
        o.cmd = c;
        if (c === 'cache') {
            if (positional.length !== 2 || positional[1] !== 'clear' || !o.cacheDir)
                throw new UsageError('use cache clear --cache-dir <dir>');
        }
        else if (positional.length > 1)
            throw new UsageError(`unexpected argument ${positional[1]}`);
    }
    o.progress = o.progress && !o.json && !o.sarif;
    return o;
}
const AGENT_NAMES = { claude: 'Claude Code', codex: 'Codex', cursor: 'Cursor', mcp: 'MCP configs', other: 'extra files' };
export async function runScan(o, env = process.env, progress, contents) {
    const d = discover({ cwd: o.cwd, home: o.home, homeExplicit: o.homeExplicit, noHome: o.noHome, projectOnly: o.projectOnly, days: o.days, include: o.include, recursive: o.recursive, env });
    if (o.onlyFiles)
        d.sources = d.sources.filter(s => o.onlyFiles.includes(s.path));
    d.backups.push(...recoveryCopies(o.home, d.sources.map(s => s.path)));
    d.sources.sort((a, b) => Number(a.transcript || a.format === 'jsonl') - Number(b.transcript || b.format === 'jsonl'));
    const project = o.projectOnly ? o.cwd : undefined;
    const scanner = new Scanner({ historyProject: project });
    const notes = [...d.notes];
    const cache = o.cmd === 'scan' && o.cacheDir && !o.noCache && !contents ? new ScanCache(o.cacheDir) : undefined;
    let bytes = 0;
    for (const s of d.sources) {
        try {
            bytes += contents?.get(s.path)?.length ?? statSync(s.path).size;
        }
        catch { /* vanished */ }
    }
    progress?.(0, d.sources.length, undefined, undefined, { bytes });
    for (const [i, s] of d.sources.entries()) {
        const before = scanner.findings.length, lines = scanner.stats.lines, skipped = scanner.stats.skipped.length;
        const stamp = cache?.stamp(s, project);
        const hit = cache?.get(s, project);
        if (hit) {
            scanner.stats.files++;
            scanner.stats.bytes += hit.size;
            scanner.stats.lines += hit.lines;
            scanner.stats.cacheHits = (scanner.stats.cacheHits ?? 0) + 1;
        }
        else {
            await scanner.scanSource(s, contents?.get(s.path));
            if (scanner.stats.skipped.length === skipped)
                cache?.set(s, scanner.stats.lines - lines, scanner.findings.length === before, project, stamp);
        }
        progress?.(i + 1, d.sources.length, s, scanner.findings.slice(before));
    }
    if (cache) {
        try {
            cache.save();
        }
        catch {
            notes.push('Cache could not be saved; scan results are unaffected.');
        }
    }
    let historyNote;
    if (o.gitHistory) {
        const repo = findRepo(o.cwd);
        if (!repo)
            historyNote = '--git-history: no git repository here.';
        else {
            const h = scanGitHistory(scanner, repo.root);
            historyNote = h.ok ? `Git history: read ${h.commits} commits that touched agent config files.` : `--git-history: ${h.error}`;
        }
    }
    return { findings: sortFindings(scanner.findings), scanner, sources: d.sources, notes, historyNote, backups: d.backups };
}
function failed(findings, failOn) {
    if (failOn === 'none')
        return false;
    return findings.some(f => confidenceRank(f.confidence) >= confidenceRank(failOn));
}
/** Measured on a real history: 25,338 files / 23.78 GB scanned in 966 s. */
export const THROUGHPUT_BYTES_PER_SEC = 23.78e9 / 966;
export function estimateScopes(o, env = process.env) {
    const defs = [
        ['project', 'This project', { projectOnly: true, days: 0 }, ['--project-only']],
        ['7d', 'Last 7 days', { projectOnly: false, days: 7 }, ['--days', '7']],
        ['30d', 'Last 30 days', { projectOnly: false, days: 30 }, ['--days', '30']],
        ['all', 'Everything', { projectOnly: false, days: 0 }, []],
    ];
    const scopes = defs.map(([id, label, over, args]) => {
        const x = { ...o, ...over };
        const d = discover({ cwd: x.cwd, home: x.home, homeExplicit: x.homeExplicit, noHome: x.noHome, projectOnly: x.projectOnly, days: x.days, include: x.include, recursive: x.recursive, env });
        let bytes = 0;
        for (const s of d.sources) {
            try {
                bytes += statSync(s.path).size;
            }
            catch { /* vanished */ }
        }
        return { id, label, files: d.sources.length, bytes, mb: Math.round(bytes / 1048576 * 10) / 10, estSeconds: Math.max(1, Math.round(bytes / THROUGHPUT_BYTES_PER_SEC)), args };
    });
    return { scopes, bytesPerSecond: Math.round(THROUGHPUT_BYTES_PER_SEC), note: 'estimatedSeconds uses one measured throughput (bytes of transcript read per second); real time varies with disk and file mix.' };
}
const defaultIo = {
    out: s => process.stdout.write(s),
    err: s => process.stderr.write(s),
    stdin: () => new Promise(res => {
        let data = '';
        if (process.stdin.isTTY)
            return res('');
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', c => (data += c));
        process.stdin.on('end', () => res(data));
        process.stdin.on('error', () => res(data));
    }),
};
export async function main(argv, io = defaultIo, env = process.env) {
    let o;
    try {
        o = parseArgs(argv, env);
    }
    catch (e) {
        if (e instanceof UsageError) {
            io.err(`agent-secret-scan: ${e.message}\nRun with --help for usage.\n`);
            return 2;
        }
        throw e;
    }
    if (o.cmd === 'help') {
        io.out(HELP);
        return 0;
    }
    if (o.cmd === 'version') {
        io.out(VERSION + '\n');
        return 0;
    }
    if (o.cmd === 'preview' || o.cmd === 'apply' || o.cmd === 'recover')
        return guided(o, io, env);
    if (o.cmd === 'cache') {
        try {
            io.out(`Removed ${clearScanCache(o.cacheDir)} cache file.\n`);
            return 0;
        }
        catch {
            io.err('Cannot clear cache; file left unchanged.\n');
            return 2;
        }
    }
    if (o.cmd === 'hook') {
        try {
            io.out(await runHook(await io.stdin(), { blockPrompts: o.blockPrompts }));
        }
        catch { /* never block Claude Code */ }
        return 0;
    }
    if (o.estimate) {
        io.out(JSON.stringify(estimateScopes(o, env), null, 2) + '\n');
        return 0;
    }
    const mode = o.progressMode && o.progressMode !== 'auto' ? o.progressMode : (o.stderrTTY ? 'bar' : 'plain');
    const bar = new Progress(s => io.err(s), mode);
    const res = await runScan(o, env, (done, total, source, findings, info) => {
        if (done === 0)
            bar.start(total, info?.bytes ?? 0);
        else
            bar.tick(done, total);
        if (o.progress && mode !== 'off' && source && !source.transcript && source.format !== 'jsonl')
            for (const f of findings ?? []) {
                if (f.confidence === 'low' && !o.all)
                    continue;
                bar.interrupt();
                io.err(`[${f.confidence.toUpperCase()}] ${displayPath(f.file, o.cwd, o.home)}: ${f.masked}\n`);
            }
    });
    bar.finish(res.sources.length);
    if (res.backups.length) {
        io.err(`Skipped ${res.backups.length} backup file${res.backups.length === 1 ? '' : 's'} (separate from findings; original secrets may remain):\n${res.backups.map(b => '  ' + b).join('\n')}\nZero findings does not mean these recovery copies are safe to share.\n`);
    }
    const p = paint(o.color);
    if (o.cmd === 'redact') {
        if (!o.backup)
            io.err('Warning: --no-backup means no recovery copy will be created. Keep your own copy before applying.\n');
        return redact(o, res, io, p);
    }
    const visible = o.all ? res.findings : res.findings.filter(f => f.confidence !== 'low');
    const agentsSeen = [...new Set(res.sources.map(s => AGENT_NAMES[s.agent]))];
    const input = { findings: res.findings, stats: res.scanner.stats, cwd: o.cwd, home: o.home, includeLow: o.all, perFile: o.all ? 1e9 : 3, maxFiles: o.all ? 1e9 : o.limit, notes: res.notes, agentsSeen, historyNote: res.historyNote, skippedBackups: res.backups };
    const root = findRepo(o.cwd)?.root ?? o.cwd;
    if (o.sarifFile) {
        try {
            writeFileSync(o.sarifFile, JSON.stringify(toSarif(visible, root), null, 2) + '\n');
        }
        catch (e) {
            io.err(`agent-secret-scan: cannot write ${o.sarifFile}: ${e.message}\n`);
            return 2;
        }
    }
    if (o.sarif)
        io.out(JSON.stringify(toSarif(visible, root), null, 2) + '\n');
    else if (o.json)
        io.out(JSON.stringify(toJson(input), null, 2) + '\n');
    else
        io.out(renderHuman(input, p));
    return failed(res.findings, o.failOn) ? 1 : 0;
}
async function redact(o, res, io, p) {
    const bySource = new Map(res.sources.map(s => [s.path, s]));
    const targets = new Map();
    let leftAlone = 0;
    const leftFiles = new Set();
    for (const f of res.findings) {
        if (!o.all && f.confidence === 'low')
            continue;
        const src = bySource.get(f.file);
        const mode = src ? redactMode(src) : null;
        if (!isRedactableFinding(f, mode)) {
            leftAlone++;
            leftFiles.add(f.file);
            continue;
        }
        if (!targets.has(f.file))
            targets.set(f.file, new Map());
        targets.get(f.file).set(f.value, f.kind);
    }
    const changes = [];
    const previews = new Map();
    const stamps = new Map();
    const stamp = (file) => { const s = statSync(file); return `${s.size}:${s.mtimeMs}:${s.ctimeMs}`; };
    const options = (file, dryRun) => ({ dryRun, backup: o.backup, force: o.force,
        historyProject: o.projectOnly && bySource.get(file)?.history ? o.cwd : undefined });
    for (const [file, secrets] of targets) {
        try {
            stamps.set(file, stamp(file));
            previews.set(file, await redactFile(file, redactMode(bySource.get(file)), [...secrets], options(file, true)));
        }
        catch { /* handled below without writing */ }
    }
    if (!o.dryRun) {
        io.err('Exact cleanup paths and edit counts before writing:\n');
        for (const [file, c] of previews)
            if (c.replacements && !c.skipped)
                io.err(`  ${file}: ${c.replacements} edits\n`);
    }
    for (const [file, secrets] of targets) {
        const mode = redactMode(bySource.get(file));
        try {
            const preview = previews.get(file);
            if (!preview || stamp(file) !== stamps.get(file))
                throw new Error('File changed or could not be previewed; run a fresh preview.');
            changes.push(o.dryRun || preview.skipped || !preview.replacements ? preview : await redactFile(file, mode, [...secrets], options(file, false)));
        }
        catch (e) {
            changes.push({ file, mode, replacements: 0, lines: [], written: false, skipped: e.message.split('\n')[0], error: true });
        }
    }
    if (o.json) {
        io.out(JSON.stringify({ dryRun: o.dryRun, changes: changes.map(c => ({ ...c, file: displayPath(c.file, o.cwd, o.home), backup: c.backup && displayPath(c.backup, o.cwd, o.home) })), leftAlone }, null, 2) + '\n');
        return changes.some(c => c.error) ? 1 : 0;
    }
    const out = [];
    const total = changes.reduce((n, c) => n + (o.dryRun || c.written ? c.replacements : 0), 0);
    if (!changes.length)
        out.push(p.green(summarize(res.findings, o.all).secrets ? 'Nothing that redact can change.' : res.backups.length ? 'No findings in scanned files; skipped recovery copies may still hold secrets.' : 'No secrets found; nothing to redact.'));
    else
        out.push(p.bold(o.dryRun ? `Would make ${total} replacement${total === 1 ? '' : 's'} in ${changes.filter(c => c.replacements).length} files (dry run, nothing written):` : `Made ${total} replacement${total === 1 ? '' : 's'} with [REDACTED:kind]:`));
    for (const c of changes) {
        const where = c.file;
        if (c.skipped) {
            out.push(`  ${p.yellow('skipped')}  ${where}: ${c.skipped}`);
            if (c.backup)
                out.push(`        recovery copy: ${c.backup}`);
            continue;
        }
        if (c.unredactedLines?.length)
            out.push(`  ${p.yellow('incomplete')}  ${where}: ${c.unredactedLines.length} malformed line(s) still contain a detected value`);
        if (!c.replacements)
            continue;
        const at = c.mode === 'rules' ? `rule${c.lines.length === 1 ? '' : 's'} #${c.lines.join(', #')}` : `line${c.lines.length === 1 ? '' : 's'} ${c.lines.slice(0, 8).join(', ')}${c.lines.length > 8 ? ', …' : ''}`;
        out.push(`  ${c.written ? p.green('done') : p.cyan('would')}  ${where}  ${p.dim(`${c.replacements} in ${describeMode(c.mode)} (${at})`)}`);
        if (c.backup)
            out.push(`        ${p.dim('backup: ' + c.backup + '  (holds the original secrets: delete it once you have checked; never commit it)')}`);
    }
    if (leftAlone)
        out.push(p.dim(`Left ${leftAlone} finding${leftAlone === 1 ? '' : 's'} in ${leftFiles.size} file${leftFiles.size === 1 ? '' : 's'} as is (MCP configs, env blocks, git history): edit those yourself, e.g. move the token into an env var.`));
    out.push(p.dim('Redacting does not un-leak a secret. Rotate it too.'));
    io.out(out.join('\n') + '\n');
    return changes.some(c => c.error) ? 1 : 0;
}
