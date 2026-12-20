import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { codexHome, codexHooks, DEFAULT_CODEX_COMMAND, hasOurHooks, installCodex } from './codex.js';
import { isBinary, unifiedDiff } from './diff.js';
import { parseHookInput, runHook } from './hook.js';
import { parseAge, pruneStore, enforceRetention, DEFAULT_STORE_BYTES, DEFAULT_KEEP } from './prune.js';
import { applyPlan, currentState, planRestore, undoPoints } from './restore.js';
import { DEFAULT_LIMITS, findProjectRoot, isTooBroad, ignoreChecker, LimitError } from './scan.js';
import { compareFiles, latestManifest, takeSnapshot } from './snapshot.js';
import { shortLabel } from './redact.js';
import { Store } from './store.js';
import { VERSION } from './version.js';
const HELP = `codex-undo ${VERSION}
Undo for Codex and Claude Code: snapshots included project files before supported tool and turn
events while hooks are active and trusted. Shell-command file effects are included when a supported
hook event fires, so you can undo the last recorded turn, or go back to any snapshot. No git needed;
your repo and its history are never touched.

Claude Code plugin command: /codex-undo:undo

Usage
  codex-undo undo [N]            Put files back as they were before the last N agent turns (default 1)
  codex-undo redo                Put back what the last undo or restore replaced
  codex-undo restore <id>        Put files back as they were in snapshot <id>
  codex-undo list                Snapshots, newest first, with what changed in each
  codex-undo diff [id]           What changed since a snapshot (default: the start of the last turn)
  codex-undo snapshot            Take a snapshot now (--label "before refactor")
  codex-undo status              Store location and size, latest snapshot, hooks
  codex-undo prune               Delete old snapshots: --keep N and/or --older-than 7d
  codex-undo install-codex       Print the Codex hooks config (--write adds it to ~/.codex/hooks.json)
  codex-undo hook                Hook entry point for Claude Code and Codex (reads JSON on stdin)

Options
  -y, --yes            apply undo/redo/restore without asking
  --dry-run            show what undo/redo/restore/prune would do, change nothing
  --cwd <dir>          project folder (default: current folder; the nearest folder with .git wins)
  --store <dir>        snapshot store (default ~/.codex-undo, or $CODEX_UNDO_HOME)
  --label <text>       label for snapshot
  --limit <n>          rows for list (default 20)
  --stat               diff: file names only
  --max-file-mb <n>    skip files bigger than this (default 5, or $CODEX_UNDO_MAX_FILE_MB)
  --max-total-mb <n>   refuse to snapshot a project bigger than this (default 500)
  --max-files <n>      refuse to snapshot more files than this (default 50000)
  --max-store-mb <n>   automatic per-project retention budget (default 1024)
  --keep <n>           retained snapshots (default 300); newest and redo are protected
  --agent <name>       hook: claude-code, codex or auto (default auto)
  --write / --remove   install-codex: add (or remove) the hooks, after backing up hooks.json
  --command <cmd>      install-codex: hook command (default "${DEFAULT_CODEX_COMMAND}")
  --json               machine-readable output
  --no-color           plain text (NO_COLOR is respected too)
  -v, --version        print the version

Files that undo removes or overwrites are saved first, so every undo can itself be undone (redo).
Gitignored files, .git and node_modules are never snapshotted and never touched.
`;
class UsageError extends Error {
}
function num(v, name) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0)
        throw new UsageError(`${name} needs a number`);
    return n;
}
function envNum(name, def, scale = 1) {
    const v = process.env[name];
    if (v === undefined || v === '')
        return def;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n * scale : def;
}
export function parseArgs(argv) {
    const MB = 1024 * 1024;
    const o = {
        cmd: '', args: [], cwd: process.cwd(), json: false, color: !process.env.NO_COLOR && !!process.stdout.isTTY,
        yes: false, dryRun: false, force: false, stat: false, limit: 20, agent: 'auto', write: false, remove: false, verbose: false,
        maxStoreBytes: envNum('CODEX_UNDO_MAX_STORE_MB', DEFAULT_STORE_BYTES, MB),
        limits: {
            maxFileBytes: envNum('CODEX_UNDO_MAX_FILE_MB', DEFAULT_LIMITS.maxFileBytes, MB),
            maxTotalBytes: envNum('CODEX_UNDO_MAX_TOTAL_MB', DEFAULT_LIMITS.maxTotalBytes, MB),
            maxFiles: envNum('CODEX_UNDO_MAX_FILES', DEFAULT_LIMITS.maxFiles),
        },
    };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        const val = () => { const v = argv[++i]; if (v === undefined)
            throw new UsageError(`${a} needs a value`); return v; };
        if (a === '-h' || a === '--help')
            o.cmd = 'help';
        else if (a === '-v' || a === '--version')
            o.cmd = 'version';
        else if (a === '-y' || a === '--yes')
            o.yes = true;
        else if (a === '--dry-run' || a === '-n')
            o.dryRun = true;
        else if (a === '--force')
            o.force = true;
        else if (a === '--stat')
            o.stat = true;
        else if (a === '--json')
            o.json = true;
        else if (a === '--no-color')
            o.color = false;
        else if (a === '--color')
            o.color = true;
        else if (a === '--verbose')
            o.verbose = true;
        else if (a === '--write')
            o.write = true;
        else if (a === '--remove')
            o.remove = true;
        else if (a === '--cwd')
            o.cwd = resolve(val());
        else if (a === '--store')
            o.store = resolve(val());
        else if (a === '--codex-home')
            o.codexHome = resolve(val());
        else if (a === '--label' || a === '-m')
            o.label = val();
        else if (a === '--limit')
            o.limit = Math.max(1, num(val(), a));
        else if (a === '--keep')
            o.keep = num(val(), a);
        else if (a === '--max-store-mb')
            o.maxStoreBytes = num(val(), a) * MB;
        else if (a === '--older-than')
            o.olderThan = val();
        else if (a === '--command')
            o.command = val();
        else if (a === '--agent') {
            const v = val();
            if (v !== 'claude-code' && v !== 'codex' && v !== 'auto')
                throw new UsageError('--agent must be claude-code, codex or auto');
            o.agent = v;
        }
        else if (a === '--max-file-mb')
            o.limits.maxFileBytes = num(val(), a) * MB;
        else if (a === '--max-total-mb')
            o.limits.maxTotalBytes = num(val(), a) * MB;
        else if (a === '--max-files')
            o.limits.maxFiles = num(val(), a);
        else if (a.startsWith('-') && a !== '-')
            throw new UsageError(`unknown option ${a}`);
        else if (!o.cmd)
            o.cmd = a;
        else
            o.args.push(a);
    }
    if (!o.cmd)
        o.cmd = 'help';
    if (!Number.isFinite(o.maxStoreBytes) || o.maxStoreBytes < 1)
        throw new UsageError('--max-store-mb must be positive');
    if (o.keep !== undefined && !Number.isInteger(o.keep))
        throw new UsageError('--keep must be an integer');
    if (o.remove)
        o.write = true;
    return o;
}
// ---------- output helpers ----------
class Out {
    color;
    lines = [];
    constructor(color) {
        this.color = color;
    }
    c(code, s) { return this.color ? `\x1b[${code}m${s}\x1b[0m` : s; }
    bold(s) { return this.c('1', s); }
    dim(s) { return this.c('2', s); }
    red(s) { return this.c('31', s); }
    green(s) { return this.c('32', s); }
    yellow(s) { return this.c('33', s); }
    cyan(s) { return this.c('36', s); }
    magenta(s) { return this.c('35', s); }
    log(s = '') { this.lines.push(s); }
    flush() { if (this.lines.length)
        process.stdout.write(this.lines.join('\n') + '\n'); this.lines = []; }
}
function when(iso, now = new Date()) {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, '0');
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return d.toDateString() === now.toDateString() ? time : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${time}`;
}
function mb(bytes) {
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
function plural(n, word, many = word + 's') { return `${n} ${n === 1 ? word : many}`; }
function changeCounts(out, a, m, d) {
    return [a ? out.green(`+${a}`) : out.dim('+0'), m ? out.yellow(`~${m}`) : out.dim('~0'), d ? out.red(`-${d}`) : out.dim('-0')].join(' ');
}
function context(o) {
    const root = findProjectRoot(o.cwd);
    if (isTooBroad(root) && !o.force)
        throw new UsageError(`${root} is your home folder or a drive root; run codex-undo inside a project folder (or add --force)`);
    return { o, out: new Out(o.color), root, store: new Store(root, o.store) };
}
function printJson(v) { process.stdout.write(JSON.stringify(v, null, 2) + '\n'); }
function cmdSnapshot(c) {
    const r = c.store.withLock(() => takeSnapshot(c.root, c.store, {
        source: 'manual', kind: 'manual', label: c.o.label ? shortLabel(c.o.label) : 'manual', force: c.o.force, limits: c.o.limits,
    }));
    const retention = enforceRetention(c.store, { keep: Math.max(1, c.o.keep ?? DEFAULT_KEEP), maxBytes: c.o.maxStoreBytes });
    if (c.o.json) {
        printJson({ id: r.id, created: r.created, changes: r.changes, skipped: r.skipped, retention });
        return retention.withinBudget ? 0 : 3;
    }
    if (!retention.withinBudget)
        c.out.log('Store budget exceeded by protected newest/redo data; no protected snapshot was deleted.');
    const n = r.changes.added.length + r.changes.modified.length + r.changes.deleted.length + r.changes.modeOnly.length;
    if (!r.created)
        c.out.log(`Nothing changed since snapshot #${r.id}; nothing saved (add --force to save anyway).`);
    else
        c.out.log(`Saved snapshot ${c.out.bold('#' + r.id)}: ${plural(r.entry.files, 'file')}, ${n} changed since the previous one.`);
    const large = r.skipped.filter(s => s.reason === 'too-large');
    if (large.length)
        c.out.log(c.out.dim(`Left out (over ${Math.round(c.o.limits.maxFileBytes / 1048576)} MB): ${large.slice(0, 5).map(s => s.path).join(', ')}${large.length > 5 ? ' …' : ''}`));
    c.out.flush();
    return retention.withinBudget ? 0 : 3;
}
function cmdList(c) {
    const idx = c.store.readIndex();
    const turns = c.store.readTurns().filter(t => !t.restore);
    const turnSnaps = new Set(turns.map(t => t.snap));
    const notes = new Map();
    for (const n of c.store.readNotes())
        notes.set(n.snap, [...(notes.get(n.snap) ?? []), n.label]);
    const cur = idx.length ? currentState(c.root, c.store, c.o.limits) : undefined;
    // "Changes after" a snapshot: what the tool calls that started from it changed, up to the next one.
    const after = new Map();
    idx.forEach((e, i) => {
        if (i + 1 < idx.length)
            after.set(e.id, idx[i + 1]);
        else if (cur && c.store.hasManifest(e.id)) {
            const ch = compareFiles(c.store.readManifest(e.id).files, cur.files);
            after.set(e.id, { added: ch.added.length, modified: ch.modified.length + ch.modeOnly.length, deleted: ch.deleted.length });
        }
    });
    const rows = idx.slice().reverse().slice(0, c.o.limit);
    const { points } = cur ? undoPoints(c.store, cur.fp) : { points: [] };
    if (c.o.json) {
        printJson({
            project: c.root,
            snapshots: idx.slice().reverse().map(e => ({ ...e, turnStart: turnSnaps.has(e.id), then: notes.get(e.id) ?? [], changesAfter: after.get(e.id) ?? null })),
            undoTarget: points[0]?.id ?? null,
        });
        return 0;
    }
    const { out } = c;
    if (!idx.length) {
        out.log(`No snapshots yet for ${c.root}.`);
        out.log(`Install the hooks (README) or run ${out.bold('codex-undo snapshot')}.`);
        out.flush();
        return 0;
    }
    out.log(out.bold(`Snapshots for ${c.root}`) + out.dim(`  (${idx.length} total, newest first)`));
    out.log(out.dim(`${'id'.padStart(7)}  ${'time'.padEnd(8)}  ${'agent'.padEnd(18)}  ${'changed after'.padEnd(13)}  taken before`));
    for (const e of rows) {
        const mark = e.kind === 'safety' ? out.magenta('safety') : turnSnaps.has(e.id) ? out.cyan('turn  ') : '      ';
        const a = after.get(e.id);
        const counts = a ? changeCounts(out, a.added, a.modified, a.deleted) : out.dim('?');
        out.log(`  ${out.bold(('#' + e.id).padStart(5))}  ${when(e.time).padEnd(8)}  ${e.source.padEnd(11)} ${mark}  ${counts}${' '.repeat(7)}${e.label}`);
        const extra = notes.get(e.id) ?? [];
        for (const l of extra.slice(0, 3))
            out.log(out.dim(`${' '.repeat(54)}then ${l}`));
        if (extra.length > 3)
            out.log(out.dim(`${' '.repeat(54)}then ${extra.length - 3} more`));
    }
    if (idx.length > rows.length)
        out.log(out.dim(`  … ${idx.length - rows.length} older (use --limit)`));
    out.log('');
    out.log(points.length ? `${out.bold('codex-undo undo')} goes back to #${points[0].id}; ${out.bold('codex-undo restore <id>')} goes to any snapshot.` : 'Nothing to undo: the files match every saved turn start.');
    out.flush();
    return 0;
}
function fileText(buf) { return isBinary(buf) ? null : buf.toString('utf8'); }
function renderChanges(c, base, cur, changes) {
    const { out } = c;
    const all = [
        ...changes.added.map(p => ({ p, k: 'A' })), ...changes.modified.map(p => ({ p, k: 'M' })),
        ...changes.deleted.map(p => ({ p, k: 'D' })), ...changes.modeOnly.map(p => ({ p, k: 'm' })),
    ].sort((a, b) => (a.p < b.p ? -1 : 1));
    for (const { p, k } of all) {
        const tag = k === 'A' ? out.green('created ') : k === 'D' ? out.red('deleted ') : k === 'M' ? out.yellow('modified') : out.yellow('mode    ');
        out.log(`  ${tag}  ${p}${k === 'm' ? out.dim(` ${base.files[p].m.toString(8)} -> ${cur.files[p].m.toString(8)}`) : ''}`);
    }
    if (c.o.stat)
        return;
    for (const { p, k } of all) {
        if (k === 'm')
            continue;
        let oldBuf = Buffer.alloc(0), newBuf = Buffer.alloc(0);
        try {
            if (k !== 'A')
                oldBuf = c.store.getBlob(base.files[p].h);
            if (k !== 'D')
                newBuf = readFileSync(join(c.root, ...p.split('/')));
        }
        catch {
            continue;
        }
        const a = fileText(oldBuf), b = fileText(newBuf);
        out.log('');
        if (a === null || b === null) {
            out.log(out.bold(`Binary file ${p} ${k === 'A' ? 'created' : k === 'D' ? 'deleted' : 'changed'} (${oldBuf.length} -> ${newBuf.length} bytes)`));
            continue;
        }
        const d = unifiedDiff(a, b, k === 'A' ? '/dev/null' : `a/${p}`, k === 'D' ? '/dev/null' : `b/${p}`);
        if (!d) {
            out.log(out.bold(`${p}: too large to diff here`));
            continue;
        }
        const lines = d.slice(0, 400);
        for (const l of lines) {
            if (l.startsWith('---') || l.startsWith('+++'))
                out.log(out.bold(l));
            else if (l.startsWith('@@'))
                out.log(out.cyan(l));
            else if (l.startsWith('+'))
                out.log(out.green(l));
            else if (l.startsWith('-'))
                out.log(out.red(l));
            else
                out.log(l);
        }
        if (d.length > lines.length)
            out.log(out.dim(`… ${d.length - lines.length} more diff lines`));
    }
}
function resolveId(c, arg) {
    const id = Number(String(arg ?? '').replace(/^#/, ''));
    if (!Number.isInteger(id) || id < 1)
        throw new UsageError(`"${arg}" is not a snapshot id (see codex-undo list)`);
    if (!c.store.hasManifest(id))
        throw new UsageError(`there is no snapshot #${id} for this project (see codex-undo list)`);
    return id;
}
function cmdDiff(c) {
    if (!c.store.exists())
        throw new UsageError(`no snapshots yet for ${c.root}`);
    const cur = currentState(c.root, c.store, c.o.limits);
    let id;
    if (c.o.args[0])
        id = resolveId(c, c.o.args[0]);
    else {
        const turns = c.store.readTurns().filter(t => !t.restore && c.store.hasManifest(t.snap));
        id = turns.length ? turns[turns.length - 1].snap : latestManifest(c.store).id;
    }
    const base = c.store.readManifest(id);
    const changes = compareFiles(base.files, cur.files);
    if (c.o.json) {
        printJson({ snapshot: id, project: c.root, ...changes });
        return 0;
    }
    const n = changes.added.length + changes.modified.length + changes.deleted.length + changes.modeOnly.length;
    c.out.log(c.out.bold(`Changes since #${id}`) + c.out.dim(` (${when(base.time)}, ${base.source}${base.label ? ', ' + base.label : ''})`) + `: ${plural(n, 'file')}`);
    renderChanges(c, base, cur, changes);
    c.out.flush();
    return 0;
}
function printPlan(c, plan, heading) {
    const { out } = c;
    out.log(heading);
    const names = { restore: out.yellow('restore '), recreate: out.green('recreate'), remove: out.red('remove  '), chmod: out.yellow('chmod   ') };
    for (const op of plan.ops)
        out.log(`  ${names[op.op]}  ${op.path}${op.op === 'chmod' ? out.dim(' ' + op.mode.toString(8)) : ''}`);
    const count = (k) => plan.ops.filter(o => o.op === k).length;
    const parts = [];
    if (count('restore'))
        parts.push(`${plural(count('restore'), 'file')} put back`);
    if (count('recreate'))
        parts.push(`${count('recreate')} recreated`);
    if (count('remove'))
        parts.push(`${count('remove')} removed (created after the snapshot)`);
    if (count('chmod'))
        parts.push(`${count('chmod')} mode reset`);
    out.log(parts.length ? parts.join(', ') + '.' : 'No file changes needed.');
    for (const b of plan.blocked)
        out.log(out.dim(`  left alone: ${b.path} (${b.reason})`));
}
async function confirm(question) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise(res => rl.question(question, res));
    rl.close();
    return /^y(es)?$/i.test(answer.trim());
}
async function doRestore(c, targetId, heading, safetyLabel, extra = {}) {
    const { out, o } = c;
    const target = c.store.readManifest(targetId);
    const cur = currentState(c.root, c.store, o.limits);
    const plan = planRestore(c.root, cur, target, ignoreChecker(c.root));
    if (o.json && (o.dryRun || !o.yes || plan.ops.length === 0)) {
        printJson({ ...extra, target: targetId, applied: false, ops: plan.ops, blocked: plan.blocked, needsConfirm: !o.yes && !o.dryRun && plan.ops.length > 0 });
        return !o.yes && !o.dryRun && plan.ops.length > 0 ? 1 : 0;
    }
    printPlan(c, plan, heading);
    if (!o.json)
        out.log('This also rolls back your edits since the snapshot. Copy anything you want to keep first');
    if (plan.ops.length === 0) {
        out.flush();
        return 0;
    }
    if (o.dryRun) {
        out.log(out.dim('Dry run: nothing changed.'));
        out.flush();
        return 0;
    }
    out.flush();
    if (!o.yes) {
        if (!(process.stdin.isTTY && process.stdout.isTTY)) {
            process.stdout.write('Nothing changed yet. Run again with --yes to apply.\n');
            return 1;
        }
        if (!(await confirm('Apply these changes? [y/N] '))) {
            process.stdout.write('Cancelled; nothing changed.\n');
            return 1;
        }
    }
    const r = c.store.withLock(() => applyPlan(c.root, c.store, plan, target, o.limits, safetyLabel), 10_000);
    const retention = enforceRetention(c.store, { keep: Math.max(1, o.keep ?? DEFAULT_KEEP), maxBytes: o.maxStoreBytes });
    if (o.json) {
        printJson({ ...extra, target: targetId, applied: true, safety: r.safetyId, done: r.done, failed: r.failed, blocked: plan.blocked, retention });
        return r.failed.length ? 2 : retention.withinBudget ? 0 : 3;
    }
    out.log(`${out.green('Done.')} ${plural(r.done.length, 'change')} applied. The state before this was saved as ${out.bold('#' + r.safetyId)}: ${out.bold('codex-undo redo')} puts it back.`);
    for (const f of r.failed)
        out.log(out.red(`  failed: ${f.op.path}: ${f.error}`));
    if (!retention.withinBudget)
        out.log('Store budget exceeded by protected newest/redo data; protected snapshots were retained.');
    out.flush();
    return r.failed.length ? 2 : retention.withinBudget ? 0 : 3;
}
function pointHeading(c, p, n, byTurn) {
    const what = byTurn ? `the last ${n === 1 ? 'turn' : plural(n, 'turn')}` : `the last ${plural(n, 'snapshot')}`;
    return `${c.out.bold(`Undo ${what}`)}: back to #${p.id} ${c.out.dim(`(${when(p.time)}, ${p.source}${p.label ? ', ' + p.label : ''})`)}`;
}
async function cmdUndo(c) {
    if (!c.o.json)
        cmdStatus(c);
    const n = c.o.args[0] === undefined ? 1 : Number(c.o.args[0]);
    if (!Number.isInteger(n) || n < 1)
        throw new UsageError('undo takes a number of turns, like: codex-undo undo 2');
    if (!c.store.exists())
        throw new UsageError(`no snapshots yet for ${c.root}; install the hooks first (see README)`);
    const cur = currentState(c.root, c.store, c.o.limits);
    const { points, byTurn } = undoPoints(c.store, cur.fp);
    if (!points.length) {
        if (c.o.json)
            printJson({ applied: false, reason: 'nothing to undo' });
        else
            process.stdout.write('Nothing to undo: the files already match every saved turn start.\n');
        return 0;
    }
    const p = points[Math.min(n, points.length) - 1];
    const heading = pointHeading(c, p, Math.min(n, points.length), byTurn) + (n > points.length ? c.out.dim(` (only ${points.length} saved)`) : '');
    return doRestore(c, p.id, heading, `before undo to #${p.id}`, { undo: n, byTurn });
}
async function cmdRedo(c) {
    const idx = c.store.readIndex().filter(e => e.kind === 'safety');
    if (!idx.length)
        throw new UsageError('nothing to redo: no undo or restore has been applied here');
    const last = idx[idx.length - 1];
    return doRestore(c, last.id, `${c.out.bold('Redo')}: back to #${last.id} ${c.out.dim(`(${when(last.time)}, ${last.label})`)}`, `before redo to #${last.id}`, { redo: true });
}
async function cmdRestore(c) {
    if (!c.o.args[0])
        throw new UsageError('restore needs a snapshot id (see codex-undo list)');
    const id = resolveId(c, c.o.args[0]);
    const m = c.store.readManifest(id);
    return doRestore(c, id, `${c.out.bold(`Restore #${id}`)} ${c.out.dim(`(${when(m.time)}, ${m.source}${m.label ? ', ' + m.label : ''})`)}`, `before restore to #${id}`);
}
function cmdPrune(c) {
    if (c.o.keep === undefined && c.o.olderThan === undefined)
        throw new UsageError('prune needs --keep N and/or --older-than <age> (like 7d, 12h)');
    let olderThanMs;
    if (c.o.olderThan !== undefined) {
        olderThanMs = parseAge(c.o.olderThan);
        if (olderThanMs === undefined)
            throw new UsageError('--older-than takes an age like 30m, 12h, 7d or 2w');
    }
    const r = pruneStore(c.store, { keep: c.o.keep, olderThanMs, dryRun: c.o.dryRun });
    if (c.o.json) {
        printJson({ ...r, dryRun: c.o.dryRun });
        return 0;
    }
    if (!r.remove.length)
        c.out.log('Nothing to prune.');
    else if (c.o.dryRun)
        c.out.log(`Would delete ${plural(r.remove.length, 'snapshot')} (#${r.remove[0]}..#${r.remove[r.remove.length - 1]}) and keep ${r.kept}. Dry run: nothing changed.`);
    else
        c.out.log(`Deleted ${plural(r.remove.length, 'snapshot')} and ${plural(r.blobs, 'stored copy', 'stored copies')} (${mb(r.bytes)}); ${r.kept} kept.`);
    c.out.flush();
    return 0;
}
function readHooksFile(p) {
    try {
        return JSON.parse(readFileSync(p, 'utf8'));
    }
    catch {
        return undefined;
    }
}
function statusTime(time) {
    const date = new Date(time), pad = (n) => String(n).padStart(2, '0');
    const offset = -date.getTimezoneOffset(), sign = offset < 0 ? '-' : '+';
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${sign}${pad(Math.floor(Math.abs(offset) / 60))}:${pad(Math.abs(offset) % 60)}`;
}
function cmdStatus(c) {
    const idx = c.store.readIndex();
    const turns = c.store.readTurns().filter(t => !t.restore);
    const usage = c.store.diskUsage();
    const ch = codexHome();
    const codexFile = readHooksFile(join(c.o.codexHome ?? ch, 'hooks.json'));
    const codexHooked = !!codexFile && hasOurHooks(codexFile);
    let changes;
    let error;
    const last = idx[idx.length - 1];
    if (last && c.store.hasManifest(last.id)) {
        try {
            changes = compareFiles(c.store.readManifest(last.id).files, currentState(c.root, c.store, c.o.limits).files);
        }
        catch (e) {
            error = e.message;
        }
    }
    const status = {
        version: VERSION, project: c.root, store: c.store.dir, snapshots: idx.length, turns: turns.length,
        storeBytes: usage.bytes, storedCopies: usage.blobs, latest: last ?? null,
        changedSinceLatest: changes ? changes.added.length + changes.modified.length + changes.deleted.length + changes.modeOnly.length : null,
        codexHooksInstalled: codexHooked, error,
    };
    if (c.o.json) {
        printJson(status);
        return 0;
    }
    const { out } = c;
    out.log(`${out.bold('codex-undo')} ${VERSION}`);
    out.log(`  project    ${c.root}`);
    out.log(`  store      ${c.store.dir}  ${out.dim(`(${mb(usage.bytes)}, ${plural(usage.blobs, 'stored copy', 'stored copies')})`)}`);
    out.log(`  snapshots  ${idx.length}, ${plural(turns.length, 'turn start')}`);
    if (last)
        out.log(`  latest     #${last.id} at ${statusTime(last.time)} (${last.source}${last.label ? ', ' + last.label : ''})`);
    const captured = c.store.readHookObservation() ?? [...idx].reverse().find(e => e.source === 'claude-code' || e.source === 'codex');
    out.log(captured ? `  capture    observed from ${captured.source} at ${statusTime(captured.time)}` : `  capture    not observed here yet${codexHooked ? '; hooks configured, awaiting a captured turn' : '; take a snapshot or install capture hooks'}`);
    if (!last)
        out.log('  rollback   unavailable: no saved snapshot yet');
    if (changes)
        out.log(`  since then ${changeCounts(out, changes.added.length, changes.modified.length + changes.modeOnly.length, changes.deleted.length)}`);
    if (error)
        out.log(out.red(`  error      ${error}`));
    out.log(`  codex      ${codexHooked ? out.green('hooks installed') : out.yellow('hooks not installed')} ${out.dim(`(${join(c.o.codexHome ?? ch, 'hooks.json')})`)}`);
    out.log(`  claude     ${out.dim('install the plugin: /plugin install codex-undo@coding-agent-devtools')}`);
    out.flush();
    return 0;
}
function cmdInstallCodex(o) {
    const out = new Out(o.color);
    const home = o.codexHome ?? codexHome();
    const r = installCodex({ home, write: o.write, remove: o.remove, command: o.command });
    if (o.json) {
        printJson(r);
        return 0;
    }
    if (!o.write) {
        if (o.remove)
            out.log(r.removed ? `Would remove ${plural(r.removed, 'codex-undo hook group')} from ${r.path}. Add --write to do it (a backup is made first).` : `No codex-undo hooks in ${r.path}.`);
        else {
            const action = r.already ? 'Add this to' : (r.migrated ? 'Update this in' : 'Add this to');
            out.log(`${action} ${out.bold(r.path)} (or run ${out.bold('codex-undo install-codex --write')}, which backs the file up first):`);
            out.log('');
            out.log(JSON.stringify(r.already ? codexHooks(o.command) : r.config, null, 2));
            if (r.already)
                out.log(out.dim('\n(codex-undo hooks are already in that file.)'));
        }
    }
    else if (o.remove) {
        out.log(r.wrote ? `Removed ${plural(r.removed, 'codex-undo hook group')} from ${r.path}${r.backup ? ` (backup: ${r.backup})` : ''}.` : `No codex-undo hooks in ${r.path}; nothing changed.`);
    }
    else {
        const changes = [];
        if (r.migrated)
            changes.push(`updated ${plural(r.migrated, 'existing hook command')}`);
        if (r.added.length)
            changes.push(`added ${r.added.join(', ')}`);
        out.log(r.wrote ? `${changes.join(' and ')} in ${r.path}${r.backup ? ` (backup: ${r.backup})` : ''}.` : `codex-undo hooks are already in ${r.path}; nothing changed.`);
    }
    if (!o.remove) {
        if (r.warning)
            out.log(out.yellow(r.warning));
        out.log('');
        out.log(`Next: start Codex and run ${out.bold('/hooks')} to review and trust the new hooks. Codex skips hooks it has not trusted.`);
    }
    for (const w of r.warnings)
        out.log(out.yellow(`Note: ${w}`));
    out.flush();
    return 0;
}
function readStdin() {
    if (process.stdin.isTTY)
        return '';
    try {
        return readFileSync(0, 'utf8');
    }
    catch {
        return '';
    }
}
function cmdHook(o) {
    const keep = envNum('CODEX_UNDO_KEEP', 300);
    try {
        const r = runHook(parseHookInput(readStdin()), { agent: o.agent, storeRoot: o.store, limits: o.limits, keep: Math.max(1, o.keep ?? keep), maxStoreBytes: o.maxStoreBytes, env: process.env });
        if (r.reason?.startsWith('store budget'))
            process.stderr.write(`codex-undo: ${r.reason}\n`);
        if (o.verbose)
            process.stderr.write(`codex-undo hook: ${r.action}${r.id ? ' #' + r.id : ''}${r.reason ? ' (' + r.reason + ')' : ''}\n`);
    }
    catch (e) {
        if (o.verbose)
            process.stderr.write(`codex-undo hook: ${e.message}\n`);
    }
    // Never block the agent and never print to stdout (some events add stdout to the model's context).
    return 0;
}
export async function main(argv) {
    let o;
    try {
        o = parseArgs(argv);
    }
    catch (e) {
        if (argv.includes('hook'))
            return 0;
        process.stderr.write(`codex-undo: ${e.message}\nRun codex-undo --help for usage.\n`);
        return 2;
    }
    if (o.cmd === 'help') {
        process.stdout.write(HELP);
        return 0;
    }
    if (o.cmd === 'version') {
        process.stdout.write(VERSION + '\n');
        return 0;
    }
    if (o.cmd === 'hook')
        return cmdHook(o);
    try {
        if (o.cmd === 'install-codex')
            return cmdInstallCodex(o);
        const c = context(o);
        if (['undo', 'redo', 'restore'].includes(o.cmd))
            process.stderr.write('Gitignored files (including ignored .env files) are outside snapshots and remain unchanged.\n');
        switch (o.cmd) {
            case 'snapshot':
            case 'snap': return cmdSnapshot(c);
            case 'list':
            case 'ls': return cmdList(c);
            case 'diff': return cmdDiff(c);
            case 'undo': return await cmdUndo(c);
            case 'redo': return await cmdRedo(c);
            case 'restore': return await cmdRestore(c);
            case 'prune': return cmdPrune(c);
            case 'status': return cmdStatus(c);
            default: throw new UsageError(`unknown command "${o.cmd}"`);
        }
    }
    catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        process.stderr.write(`codex-undo: ${msg}\n${e instanceof UsageError ? 'Run codex-undo --help for usage.\n' : ''}`);
        return e instanceof LimitError ? 3 : 2;
    }
}
