// The command line: the hook entry point, hook setup, and a terminal view of the same review data the
// VS Code extension shows (baselines, changed files, diffs, the review prompt).
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { baselineContent, changesSince, chooseBaseline, pruneBaselines, takeBaseline, type BaselineMode, type FileChange } from './baseline.js';
import { isBinary } from './diff.js';
import { lineStat, unifiedDiff } from './hunks.js';
import { parseHookInput, runHook, type Agent } from './hook.js';
import { codexHome, codexNotes, defaultCommand, installHooks, type InstallResult } from './install.js';
import { DEFAULT_LIMITS, findProjectRoot, isTooBroad, LimitError, type Limits } from './scan.js';
import { Store, type Baseline } from './store.js';
import { VERSION } from './version.js';

interface Opts {
  cmd: string;
  args: string[];
  cwd: string;
  store?: string;
  json: boolean;
  color: boolean;
  label?: string;
  baseline?: number;
  mode: BaselineMode;
  limit: number;
  keep?: number;
  agent: Agent | 'both';
  write: boolean;
  remove: boolean;
  command?: string;
  codexHome?: string;
  claudeSettings?: string;
  verbose: boolean;
  limits: Limits;
}

const HELP = `agent-diff-review ${VERSION}
Review what Claude Code or Codex changed, file by file and hunk by hunk. Hooks save a baseline of
your project at the start of each prompt; the VS Code extension (also Cursor and VSCodium) shows
included changes since then with Keep and Undo. This CLI is the hook entry point and a terminal view.

Installed plugin: /agent-diff-review:review-changes

Usage
  agent-diff-review install-hooks   Print the hook config for Claude Code and Codex (--write adds it)
  agent-diff-review status          Files changed since the review baseline, with +/- line counts
  agent-diff-review diff [path...]  Unified diff since the review baseline
  agent-diff-review list            Saved baselines, newest first
  agent-diff-review baseline        Save a baseline now (for agents without hooks)
  agent-diff-review where           Where this project's baselines are stored
  agent-diff-review prune --keep N  Delete all but the newest N baselines
  agent-diff-review hook            Hook entry point (reads the hook JSON on stdin, prints nothing)

Options
  --cwd <dir>          project folder (default: current folder; the nearest folder with .git wins)
  --baseline <id>      review against this baseline (default: per --mode)
  --mode <m>           unreviewed (default: everything since your last full review), latestPrompt,
                       sessionStart, latestManual or oldest
  --label <text>       baseline: a label for it
  --limit <n>          list: rows (default 20)
  --agent <a>          hook: claude-code, codex or auto. install-hooks: claude-code, codex or both
  --write / --remove   install-hooks: add (or take out) our hooks, after a backup copy
  --command <cmd>      install-hooks: hook command (default: this installed bundled CLI)
  --claude-settings <file>  install-hooks: Claude Code file (default <project>/.claude/settings.local.json)
  --codex-home <dir>   install-hooks: Codex home (default $CODEX_HOME or ~/.codex)
  --store <dir>        baseline store (default ~/.codex-undo, or $CODEX_UNDO_HOME)
  --max-file-mb <n>    leave out files bigger than this (default 2)
  --json               machine-readable output
  --no-color           plain text (NO_COLOR is respected too)
  -h, --help / -v, --version

Nothing in your project or its git repo is written; baselines live in your home folder.
`;

class UsageError extends Error {}

function num(v: string, name: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new UsageError(`${name} needs a number`);
  return n;
}

function envNum(name: string, def: number, scale = 1): number {
  const v = process.env[name];
  if (v === undefined || v === '') return def;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n * scale : def;
}

const MODES: BaselineMode[] = ['unreviewed', 'latestPrompt', 'sessionStart', 'latestManual', 'oldest'];

export function parseArgs(argv: string[], env: NodeJS.ProcessEnv = process.env, isTTY = !!process.stdout.isTTY): Opts {
  const MB = 1024 * 1024;
  const o: Opts = {
    cmd: '', args: [], cwd: process.cwd(), json: false, color: !env.NO_COLOR && isTTY, mode: 'unreviewed',
    limit: 20, agent: 'auto', write: false, remove: false, verbose: false,
    limits: {
      maxFileBytes: envNum('AGENT_DIFF_REVIEW_MAX_FILE_MB', DEFAULT_LIMITS.maxFileBytes, MB),
      maxTotalBytes: envNum('AGENT_DIFF_REVIEW_MAX_TOTAL_MB', DEFAULT_LIMITS.maxTotalBytes, MB),
      maxFiles: envNum('AGENT_DIFF_REVIEW_MAX_FILES', DEFAULT_LIMITS.maxFiles),
    },
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = (): string => { const v = argv[++i]; if (v === undefined) throw new UsageError(`${a} needs a value`); return v; };
    if (a === '-h' || a === '--help') o.cmd = 'help';
    else if (a === '-v' || a === '--version') o.cmd = 'version';
    else if (a === '--json') o.json = true;
    else if (a === '--no-color') o.color = false;
    else if (a === '--color') o.color = true;
    else if (a === '--verbose') o.verbose = true;
    else if (a === '--write') o.write = true;
    else if (a === '--remove') o.remove = true;
    else if (a === '--cwd') o.cwd = resolve(val());
    else if (a === '--store') o.store = resolve(val());
    else if (a === '--label') o.label = val();
    else if (a === '--baseline') o.baseline = num(val().replace(/^#/, ''), a);
    else if (a === '--mode') {
      const m = val() as BaselineMode;
      if (!MODES.includes(m)) throw new UsageError(`--mode must be one of ${MODES.join(', ')}`);
      o.mode = m;
    } else if (a === '--limit') o.limit = num(val(), a);
    else if (a === '--keep') o.keep = num(val(), a);
    else if (a === '--agent') {
      const v = val();
      if (!['claude-code', 'codex', 'auto', 'both', 'claude'].includes(v)) throw new UsageError('--agent must be claude-code, codex, auto or both');
      o.agent = (v === 'claude' ? 'claude-code' : v) as Opts['agent'];
    } else if (a === '--command') o.command = val();
    else if (a === '--codex-home') o.codexHome = resolve(val());
    else if (a === '--claude-settings') o.claudeSettings = resolve(val());
    else if (a === '--max-file-mb') o.limits.maxFileBytes = num(val(), a) * MB;
    else if (a.startsWith('-')) throw new UsageError(`unknown option ${a}`);
    else if (!o.cmd) o.cmd = a;
    else o.args.push(a);
  }
  if (!o.cmd) o.cmd = 'help';
  return o;
}

function paint(o: Opts) {
  const c = (code: string) => (s: string) => (o.color ? `\u001b[${code}m${s}\u001b[0m` : s);
  return { green: c('32'), red: c('31'), yellow: c('33'), cyan: c('36'), dim: c('2'), bold: c('1') };
}

const out = (s = ''): void => { process.stdout.write(s + '\n'); };

interface Ctx { o: Opts; root: string; store: Store }

function context(o: Opts): Ctx {
  const root = findProjectRoot(o.cwd);
  if (isTooBroad(root)) throw new UsageError(`${root} is your home folder or a drive root; run this inside a project`);
  return { o, root, store: new Store(root, o.store) };
}

function time(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toTimeString().slice(0, 8);
}

function pick(c: Ctx): Baseline {
  const list = c.store.readIndex();
  if (c.o.baseline !== undefined && !list.some(b => b.id === c.o.baseline)) throw new UsageError(`there is no baseline #${c.o.baseline} (see agent-diff-review list)`);
  const b = chooseBaseline(list, c.o.mode, c.o.baseline, c.store.readReviewed());
  if (!b) throw new UsageError('no baselines yet for this project. Install the hooks (agent-diff-review install-hooks) or run agent-diff-review baseline');
  return b;
}

function describe(b: Baseline): string {
  return `#${b.id} ${time(b.time)} ${b.source}${b.label ? ': ' + b.label : ''}`;
}

function readCur(root: string, p: string): Buffer | undefined {
  try { return readFileSync(join(root, p)); } catch { return undefined; }
}

interface Row extends FileChange { added?: number; removed?: number; binary?: boolean }

export function statRows(c: Ctx, changes: FileChange[], baselineId: number): Row[] {
  return changes.map(ch => {
    if (ch.tooLarge) return { ...ch };
    const a = ch.status === 'added' ? Buffer.alloc(0) : baselineContent(c.store, baselineId, ch.path) ?? Buffer.alloc(0);
    const b = ch.status === 'deleted' ? Buffer.alloc(0) : readCur(c.root, ch.path) ?? Buffer.alloc(0);
    if (isBinary(a) || isBinary(b)) return { ...ch, binary: true };
    const s = lineStat(a.toString('utf8'), b.toString('utf8'));
    return s ? { ...ch, added: s.added, removed: s.removed } : { ...ch };
  });
}

function cmdStatus(c: Ctx): number {
  const p = paint(c.o);
  const b = pick(c);
  const set = changesSince(c.root, c.store, b.id, c.o.limits);
  const rows = statRows(c, set.changes, b.id);
  if (c.o.json) { out(JSON.stringify({ project: c.root, baseline: b, changes: rows }, null, 2)); return 0; }
  out(`${p.bold(`${rows.length} agent change${rows.length === 1 ? '' : 's'}`)} since baseline ${describe(b)}`);
  const tag = { added: p.green('A'), modified: p.yellow('M'), deleted: p.red('D') };
  for (const r of rows) {
    const stat = r.tooLarge ? p.dim('too large to diff') : r.binary ? p.dim('binary') : r.added !== undefined ? `${p.green('+' + r.added)} ${p.red('-' + (r.removed ?? 0))}` : '';
    out(`  ${tag[r.status]}  ${r.path.padEnd(28)} ${stat}`);
  }
  if (!rows.length) out(p.dim('  nothing changed'));
  return 0;
}

function cmdDiff(c: Ctx): number {
  const p = paint(c.o);
  const b = pick(c);
  const set = changesSince(c.root, c.store, b.id, c.o.limits);
  const want = c.o.args.map(a => a.replace(/\\/g, '/').replace(/^\.\//, ''));
  const chosen = want.length ? set.changes.filter(ch => want.some(w => ch.path === w || ch.path.startsWith(w.replace(/\/?$/, '/')))) : set.changes;
  const files: { path: string; status: string; diff: string[] | null; note?: string }[] = [];
  for (const ch of chosen) {
    if (ch.tooLarge) { files.push({ path: ch.path, status: ch.status, diff: null, note: 'too large to diff' }); continue; }
    const a = ch.status === 'added' ? Buffer.alloc(0) : baselineContent(c.store, b.id, ch.path) ?? Buffer.alloc(0);
    const bb = ch.status === 'deleted' ? Buffer.alloc(0) : readCur(c.root, ch.path) ?? Buffer.alloc(0);
    if (isBinary(a) || isBinary(bb)) { files.push({ path: ch.path, status: ch.status, diff: null, note: 'binary file' }); continue; }
    const d = unifiedDiff(a.toString('utf8'), bb.toString('utf8'), ch.status === 'added' ? '/dev/null' : `a/${ch.path}`, ch.status === 'deleted' ? '/dev/null' : `b/${ch.path}`);
    files.push({ path: ch.path, status: ch.status, diff: d, note: d ? undefined : 'too different to diff' });
  }
  if (c.o.json) { out(JSON.stringify({ baseline: b, files }, null, 2)); return 0; }
  out(p.dim(`# since baseline ${describe(b)}`));
  for (const f of files) {
    if (!f.diff) { out(p.bold(`${f.path}: ${f.note}`)); continue; }
    for (const line of f.diff) {
      if (line.startsWith('---') || line.startsWith('+++')) out(p.bold(line));
      else if (line.startsWith('@@')) out(p.cyan(line));
      else if (line.startsWith('+')) out(p.green(line));
      else if (line.startsWith('-')) out(p.red(line));
      else out(line);
    }
  }
  if (!files.length) out(p.dim('nothing changed'));
  return 0;
}

function cmdList(c: Ctx): number {
  const p = paint(c.o);
  const list = c.store.readIndex().reverse().slice(0, c.o.limit || undefined);
  const chosen = chooseBaseline(c.store.readIndex(), c.o.mode, c.o.baseline, c.store.readReviewed());
  if (c.o.json) { out(JSON.stringify({ project: c.root, baselines: list, review: chosen?.id ?? null }, null, 2)); return 0; }
  if (!list.length) { out('No baselines yet. Install the hooks (agent-diff-review install-hooks) or run agent-diff-review baseline.'); return 0; }
  out(p.bold(`Baselines for ${c.root}`) + p.dim('  (newest first; > is the one reviewed by default)'));
  for (const b of list) {
    const mark = b.id === chosen?.id ? p.green('>') : ' ';
    out(`${mark} ${String('#' + b.id).padStart(5)}  ${time(b.time)}  ${b.source.padEnd(11)} ${b.kind.padEnd(6)}  ${b.label}`);
  }
  return 0;
}

function cmdBaseline(c: Ctx): number {
  const b = c.store.withLock(() => takeBaseline(c.root, c.store, { source: 'cli', kind: 'manual', label: c.o.label ?? 'started by hand', limits: c.o.limits }), 10_000);
  if (c.o.json) out(JSON.stringify({ baseline: b }, null, 2));
  else out(`Saved baseline #${b.id} (${b.files} files). Changes from now on show in the Agent Changes view and in agent-diff-review status.`);
  return 0;
}

function cmdWhere(c: Ctx): number {
  const info = { project: c.root, store: c.store.dir, baselines: c.store.readIndex().length, bytes: c.store.diskUsage() };
  if (c.o.json) out(JSON.stringify(info, null, 2));
  else out(`Project: ${info.project}\nStore:   ${info.store}\nBaselines: ${info.baselines}, ${(info.bytes / 1048576).toFixed(1)} MB`);
  return 0;
}

function cmdPrune(c: Ctx): number {
  if (c.o.keep === undefined) throw new UsageError('prune needs --keep N');
  const removed = pruneBaselines(c.store, Math.max(1, c.o.keep));
  if (c.o.json) out(JSON.stringify({ removed }, null, 2));
  else out(removed.length ? `Deleted ${removed.length} baseline(s): ${removed.map(i => '#' + i).join(' ')}` : 'Nothing to delete.');
  return 0;
}

function cmdInstall(o: Opts): number {
  const p = paint(o);
  const agents: ('claude-code' | 'codex')[] = o.agent === 'claude-code' ? ['claude-code'] : o.agent === 'codex' ? ['codex'] : ['claude-code', 'codex'];
  const root = findProjectRoot(o.cwd);
  const results: InstallResult[] = [];
  for (const agent of agents) {
    const home = o.codexHome ?? codexHome();
    const path = agent === 'codex' ? join(home, 'hooks.json') : (o.claudeSettings ?? join(root, '.claude', 'settings.local.json'));
    results.push(installHooks({
      agent, path, write: o.write, remove: o.remove,
      command: o.command ?? defaultCommand(agent),
      notes: agent === 'codex' ? codexNotes(home) : [],
    }));
  }
  if (o.json) { out(JSON.stringify(results, null, 2)); return 0; }
  for (const r of results) {
    const name = r.agent === 'codex' ? 'Codex' : 'Claude Code';
    out(p.bold(`${name}: ${r.path}`));
    if (o.remove) out(r.wrote ? `  Removed ${r.removed} hook group(s).${r.backup ? ' Backup: ' + r.backup : ''}` : r.removed ? `  Would remove ${r.removed} hook group(s). Add --write to do it.` : '  No agent-diff-review hooks there.');
    else if (r.already) out('  Already installed; nothing to add.');
    else if (r.wrote) out(`  Added ${r.added.join(' and ')}.${r.backup ? ' Backup: ' + r.backup : ''}`);
    else {
      out(`  Would add ${r.added.join(' and ')}. The file would then read:`);
      for (const line of JSON.stringify(r.config, null, 2).split('\n')) out('    ' + line);
    }
    for (const n of r.notes) out(p.yellow('  Note: ' + n));
    if (r.agent === 'codex' && !o.remove && (r.wrote || r.already)) out('  Start Codex and run /hooks to review and trust the new hooks; Codex skips untrusted hooks.');
  }
  if (!o.write) out(p.dim('Nothing was changed. Run again with --write to apply (a backup copy is made first).'));
  return 0;
}

function readStdin(): string {
  if (process.stdin.isTTY) return '';
  try { return readFileSync(0, 'utf8'); } catch { return ''; }
}

function cmdHook(o: Opts): number {
  const keep = envNum('AGENT_DIFF_REVIEW_KEEP', 300);
  try {
    const r = runHook(parseHookInput(readStdin()), { agent: o.agent === 'both' ? 'auto' : o.agent, storeRoot: o.store, limits: o.limits, keep, env: process.env });
    if (o.verbose) process.stderr.write(`agent-diff-review hook: ${r.action}${r.id ? ' #' + r.id : ''}${r.reason ? ' (' + r.reason + ')' : ''}\n`);
  } catch (e) {
    if (o.verbose) process.stderr.write(`agent-diff-review hook: ${(e as Error).message}\n`);
  }
  // Never block the agent and never print to stdout: UserPromptSubmit stdout is added to the model's context.
  return 0;
}

export async function main(argv: string[]): Promise<number> {
  let o: Opts;
  try { o = parseArgs(argv); } catch (e) {
    if (argv.includes('hook')) return 0;
    process.stderr.write(`agent-diff-review: ${(e as Error).message}\nRun agent-diff-review --help for usage.\n`);
    return 2;
  }
  if (o.cmd === 'help') { process.stdout.write(HELP); return 0; }
  if (o.cmd === 'version') { out(VERSION); return 0; }
  if (o.cmd === 'hook') return cmdHook(o);
  try {
    if (o.cmd === 'install-hooks') return cmdInstall(o);
    if(process.stderr.isTTY && !o.json) process.stderr.write('Reading the shared snapshot store...\n');
    const c = context(o);
    switch (o.cmd) {
      case 'status': return cmdStatus(c);
      case 'diff': return cmdDiff(c);
      case 'list': case 'ls': return cmdList(c);
      case 'baseline': return cmdBaseline(c);
      case 'prompt': throw new UsageError('Review comments and prompt export are deferred from 0.1.');
      case 'where': return cmdWhere(c);
      case 'prune': return cmdPrune(c);
      default: throw new UsageError(`unknown command "${o.cmd}"`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    process.stderr.write(`agent-diff-review: ${msg}\n${e instanceof UsageError ? 'Run agent-diff-review --help for usage.\n' : ''}`);
    return e instanceof LimitError ? 3 : 2;
  }
}
