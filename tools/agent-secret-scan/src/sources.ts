// Finds the files to scan. Read-only: only stat/readdir calls.
import { existsSync, readdirSync, statSync, readFileSync, openSync, readSync, closeSync } from 'node:fs';
import { homedir } from 'node:os';
import * as zlib from 'node:zlib';
import { join, resolve, basename, dirname, posix, win32 } from 'node:path';

export type Agent = 'claude' | 'codex' | 'cursor' | 'mcp' | 'other';
export type Format = 'json' | 'jsonl' | 'toml' | 'rules' | 'text';

export interface Source {
  path: string;
  agent: Agent;
  /** short label for the report, e.g. "Claude Code allow/ask/deny rules" */
  label: string;
  format: Format;
  scope: 'project' | 'user';
  /** which subtrees of a JSON file to scan (default: all) */
  jsonScope?: 'claude-json';
  /** codex/claude transcripts: may be big, read line by line */
  transcript?: boolean;
  /** Claude history.jsonl lines are filtered by project when --project-only */
  history?: boolean;
  compressed?: boolean;
}

export interface DiscoverOptions {
  cwd: string;
  home: string;
  /** the CLI explicitly supplied --home; bound implicit user roots to it */
  homeExplicit?: boolean;
  /** skip everything under the user's home (CI) */
  noHome: boolean;
  projectOnly: boolean;
  days: number; // 0 = all
  include: string[];
  /** also find agent config files in sub-folders of cwd (monorepos, CI) */
  recursive?: boolean;
  env: NodeJS.ProcessEnv;
}

export interface Discovery {
  sources: Source[];
  claudeDir: string;
  codexHome: string;
  notes: string[];
  /** backup copies written by `redact` (file.bak, file.bak.N): not scanned, reported so the user can delete them */
  backups: string[];
}

/** The exact names redact writes for its backups. */
export const REDACT_BACKUP = /\.bak(\.\d+)?$/;

/** Claude Code names a project's transcript folder after its absolute path with non-alphanumerics replaced by "-". */
export function projectFolderName(cwd: string): string {
  // Claude derives this folder name from the path in its own platform syntax.
  // `path.resolve` on the current OS would reinterpret a Windows path on POSIX
  // (and vice versa), so recognize absolute paths before normalizing them.
  const windowsAbsolute = /^[A-Za-z]:[\\/]/.test(cwd) || /^\\\\/.test(cwd);
  const absolute = windowsAbsolute ? win32.resolve(cwd)
    : posix.isAbsolute(cwd) ? posix.normalize(cwd)
      : resolve(cwd);
  return absolute.replace(/[^A-Za-z0-9]/g, '-');
}

function isFile(p: string): boolean {
  try { return statSync(p).isFile(); } catch { return false; }
}

function walk(dir: string, accept: (name: string) => boolean, out: string[], depth = 0): void {
  if (depth > 8) return;
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, accept, out, depth + 1);
    else if (e.isFile() && accept(e.name)) out.push(p);
  }
}

const isBak = (p: string) => /\.bak(\.\d+)?$/.test(p);

function backups(dir: string, re: RegExp): string[] {
  try { return readdirSync(dir).filter(n => re.test(n)).map(n => join(dir, n)); } catch { return []; }
}

function recentEnough(p: string, days: number): boolean {
  if (!days) return true;
  try { return statSync(p).mtimeMs >= Date.now() - days * 86_400_000; } catch { return false; }
}

/** First line of a file, without reading the whole file. */
export function firstLine(p: string, max = 65536): string {
  let fd: number | undefined;
  try {
    fd = openSync(p, 'r');
    const buf = Buffer.alloc(max);
    const n = readSync(fd, buf, 0, max, 0);
    const s = buf.subarray(0, n).toString('utf8');
    const i = s.indexOf('\n');
    return i < 0 ? s : s.slice(0, i);
  } catch { return ''; } finally { if (fd !== undefined) closeSync(fd); }
}

/** First line of a .zst file: decode a growing prefix of the compressed bytes. '' when it cannot be read. */
export function firstLineZst(p: string): string {
  const z = zlib as unknown as { zstdDecompressSync?: (b: Buffer, o?: object) => Buffer; constants: Record<string, number> };
  if (typeof z.zstdDecompressSync !== 'function') return '';
  let fd: number | undefined;
  try {
    fd = openSync(p, 'r');
    for (const max of [64 * 1024, 1024 * 1024]) {
      const buf = Buffer.alloc(max);
      const n = readSync(fd, buf, 0, max, 0);
      let out: Buffer;
      try { out = z.zstdDecompressSync(buf.subarray(0, n), { finishFlush: z.constants.ZSTD_e_flush }); } catch { return ''; }
      const i = out.indexOf(10);
      if (i >= 0) return out.subarray(0, i).toString('utf8');
      if (n < max) return out.toString('utf8');   // whole file was read
    }
    return '';
  } catch { return ''; } finally { if (fd !== undefined) closeSync(fd); }
}

export function discover(o: DiscoverOptions): Discovery {
  const sources: Source[] = [];
  const notes: string[] = [];
  const cwd = resolve(o.cwd);
  const home = o.home || homedir();
  const configuredClaudeDir = !o.homeExplicit && o.env.CLAUDE_CONFIG_DIR ? resolve(o.env.CLAUDE_CONFIG_DIR) : undefined;
  const configuredCodexHome = !o.homeExplicit && o.env.CODEX_HOME ? resolve(o.env.CODEX_HOME) : undefined;
  const claudeDir = configuredClaudeDir ?? join(home, '.claude');
  const codexHome = configuredCodexHome ?? join(home, '.codex');
  const seen = new Set<string>();
  const backupList: string[] = [];
  const add = (s: Source) => {
    const key = resolve(s.path);
    if (o.projectOnly && s.scope === 'user' && !s.transcript && !s.label.startsWith('Extra file')) return;
    if (seen.has(key) || !isFile(key)) return;
    seen.add(key);
    // redact's own backups hold the pre-redaction originals; they are listed for deletion, not counted as findings
    if (s.label.startsWith('Backup left by redact') && REDACT_BACKUP.test(key)) { backupList.push(key); return; }
    sources.push({ ...s, path: key });
    for (const name of readdirSync(dirname(key))) {
      if (name === basename(key) + '.bak' || (name.startsWith(basename(key) + '.bak.') && /^\d+$/.test(name.slice((basename(key) + '.bak.').length)))) {
        const copy = join(dirname(key), name);
        if (isFile(copy) && !backupList.includes(copy)) backupList.push(copy);
      }
    }
  };

  // ---- project files (these are the ones that end up in git) ----
  add({ path: join(cwd, '.claude', 'settings.local.json'), agent: 'claude', label: 'Claude Code local settings (allow/ask/deny rules)', format: 'json', scope: 'project' });
  add({ path: join(cwd, '.claude', 'settings.json'), agent: 'claude', label: 'Claude Code project settings', format: 'json', scope: 'project' });
  add({ path: join(cwd, '.mcp.json'), agent: 'mcp', label: 'MCP servers (project .mcp.json)', format: 'json', scope: 'project' });
  add({ path: join(cwd, '.cursor', 'mcp.json'), agent: 'cursor', label: 'Cursor MCP servers (project)', format: 'json', scope: 'project' });
  add({ path: join(cwd, '.cursor', 'cli.json'), agent: 'cursor', label: 'Cursor CLI project config', format: 'json', scope: 'project' });
  add({ path: join(cwd, '.vscode', 'mcp.json'), agent: 'mcp', label: 'VS Code MCP servers (project)', format: 'json', scope: 'project' });
  add({ path: join(cwd, '.codex', 'config.toml'), agent: 'codex', label: 'Codex project config', format: 'toml', scope: 'project' });
  const projRules: string[] = [];
  walk(join(cwd, '.codex', 'rules'), n => n.endsWith('.rules'), projRules);
  for (const p of projRules) add({ path: p, agent: 'codex', label: 'Codex project rules', format: 'rules', scope: 'project' });
  for (const p of backups(join(cwd, '.claude'), /^settings(\.local)?\.json\.bak(\.\d+)?$/)) add({ path: p, agent: 'claude', label: 'Backup left by redact (holds the original)', format: 'json', scope: 'project' });

  if (o.recursive) for (const s of findProjectFiles(cwd)) add(s);

  if (!o.noHome) {
    // ---- Claude Code ----
    add({ path: join(claudeDir, 'settings.json'), agent: 'claude', label: 'Claude Code user settings', format: 'json', scope: 'user' });
    add({ path: join(claudeDir, 'settings.local.json'), agent: 'claude', label: 'Claude Code user local settings', format: 'json', scope: 'user' });
    const claudeJson = configuredClaudeDir && isFile(join(claudeDir, '.claude.json')) ? join(claudeDir, '.claude.json') : join(home, '.claude.json');
    add({ path: claudeJson, agent: 'claude', label: 'Claude Code MCP servers and legacy allowedTools (~/.claude.json)', format: 'json', scope: 'user', jsonScope: 'claude-json' });
    add({ path: join(claudeDir, 'history.jsonl'), agent: 'claude', label: 'Claude Code prompt history', format: 'jsonl', scope: 'user', history: true, transcript: true });
    const tdir = o.projectOnly ? join(claudeDir, 'projects', projectFolderName(cwd)) : join(claudeDir, 'projects');
    const transcripts: string[] = [];
    walk(tdir, n => /\.jsonl(\.bak(\.\d+)?)?$/.test(n), transcripts);
    for (const p of transcripts) if (recentEnough(p, o.days)) add({ path: p, agent: 'claude', label: isBak(p) ? 'Backup left by redact (holds the original)' : 'Claude Code transcript', format: 'jsonl', scope: 'user', transcript: true });

    // ---- Codex ----
    add({ path: join(codexHome, 'config.toml'), agent: 'codex', label: 'Codex config (MCP servers, env)', format: 'toml', scope: 'user' });
    const rules: string[] = [];
    walk(join(codexHome, 'rules'), n => n.endsWith('.rules'), rules);
    walk(join(codexHome, 'rules'), n => /\.rules\.bak(\.\d+)?$/.test(n), rules);
    for (const p of rules) add({ path: p, agent: 'codex', label: isBak(p) ? 'Backup left by redact (holds the original)' : 'Codex saved approval rules', format: 'rules', scope: 'user' });
    for (const p of backups(claudeDir, /^settings(\.local)?\.json\.bak(\.\d+)?$/)) add({ path: p, agent: 'claude', label: 'Backup left by redact (holds the original)', format: 'json', scope: 'user' });
    add({ path: join(codexHome, 'history.jsonl'), agent: 'codex', label: 'Codex prompt history', format: 'jsonl', scope: 'user', transcript: true, history: true });
    const rollouts: string[] = [];
    for (const sub of ['sessions', 'archived_sessions']) walk(join(codexHome, sub), n => /^rollout-.*\.jsonl(\.zst|\.bak(\.\d+)?)?$/.test(n), rollouts);
    let zst = 0;
    for (const p of rollouts) {
      if (!recentEnough(p, o.days)) continue;
      const compressed = p.endsWith('.zst');
      if (o.projectOnly) {
        // the first line of a rollout is session_meta with the session's working directory
        try {
          const meta = JSON.parse(compressed ? firstLineZst(p) : firstLine(p));
          const scwd = meta?.payload?.cwd ?? meta?.cwd;
          if (typeof scwd !== 'string') {
            notes.push(`Skipped session ${p}: session header has no project; project scope cannot be established.`);
            continue;
          }
          if (resolve(scwd) !== cwd) continue;
        } catch {
          notes.push(`Skipped session ${p}: unreadable session header; project scope cannot be established.`);
          continue; // Never widen the scope when a project cannot be established.
        }
      }
      add({ path: p, agent: 'codex', label: isBak(p) ? 'Backup left by redact (holds the original)' : 'Codex session log', format: 'jsonl', scope: 'user', transcript: true, compressed });
    }
    if (zst && o.projectOnly) notes.push(`${zst} compressed Codex session log${zst === 1 ? '' : 's'} could not be matched to a project and ${zst === 1 ? 'was' : 'were'} scanned anyway.`);

    // ---- Cursor ----
    add({ path: join(home, '.cursor', 'mcp.json'), agent: 'cursor', label: 'Cursor MCP servers (user)', format: 'json', scope: 'user' });
    add({ path: join(home, '.cursor', 'cli-config.json'), agent: 'cursor', label: 'Cursor CLI config (permissions)', format: 'json', scope: 'user' });

    // ---- other MCP clients ----
    for (const p of [
      join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
      join(home, '.config', 'Claude', 'claude_desktop_config.json'),
      !o.homeExplicit && o.env.APPDATA ? join(o.env.APPDATA, 'Claude', 'claude_desktop_config.json') : '',
    ]) if (p) add({ path: p, agent: 'mcp', label: 'Claude Desktop MCP servers', format: 'json', scope: 'user' });
    add({ path: join(home, '.codeium', 'windsurf', 'mcp_config.json'), agent: 'mcp', label: 'Windsurf MCP servers', format: 'json', scope: 'user' });
  }

  for (const inc of o.include) {
    const p = resolve(cwd, inc);
    const name = basename(p);
    const format: Format = name.endsWith('.jsonl') || name.endsWith('.jsonl.zst') ? 'jsonl' : name.endsWith('.json') ? 'json' : name.endsWith('.toml') ? 'toml' : name.endsWith('.rules') ? 'rules' : 'text';
    if (!isFile(p)) { notes.push(`--include ${inc}: not a file, skipped.`); continue; }
    add({ path: p, agent: 'other', label: 'Extra file (--include)', format, scope: p.startsWith(cwd) ? 'project' : 'user', transcript: format === 'jsonl', compressed: name.endsWith('.zst') });
  }

  return { sources, claudeDir, codexHome, notes, backups: [...new Set(backupList)] };
}

const SKIP_DIRS = new Set(['node_modules', '.git', '.hg', '.svn', '.venv', 'venv', '__pycache__', '.next', '.turbo', '.cache', 'target']);

/** Agent config files anywhere under root, as they would be committed to a repository. */
export function findProjectFiles(root: string): Source[] {
  const out: Source[] = [];
  const visit = (dir: string, depth: number) => {
    if (depth > 12) return;
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const parent = basename(dir);
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) visit(p, depth + 1); continue; }
      if (!e.isFile()) continue;
      const n = e.name;
      if (parent === '.claude' && (n === 'settings.json' || n === 'settings.local.json')) out.push({ path: p, agent: 'claude', label: n === 'settings.local.json' ? 'Claude Code local settings (allow/ask/deny rules)' : 'Claude Code project settings', format: 'json', scope: 'project' });
      else if (n === '.mcp.json') out.push({ path: p, agent: 'mcp', label: 'MCP servers (project .mcp.json)', format: 'json', scope: 'project' });
      else if (parent === '.cursor' && n === 'mcp.json') out.push({ path: p, agent: 'cursor', label: 'Cursor MCP servers (project)', format: 'json', scope: 'project' });
      else if (parent === '.cursor' && n === 'cli.json') out.push({ path: p, agent: 'cursor', label: 'Cursor CLI project config', format: 'json', scope: 'project' });
      else if (parent === '.vscode' && n === 'mcp.json') out.push({ path: p, agent: 'mcp', label: 'VS Code MCP servers (project)', format: 'json', scope: 'project' });
      else if (parent === '.codex' && n === 'config.toml') out.push({ path: p, agent: 'codex', label: 'Codex project config', format: 'toml', scope: 'project' });
      else if (n.endsWith('.rules') && basename(dirname(dir)) === '.codex') out.push({ path: p, agent: 'codex', label: 'Codex project rules', format: 'rules', scope: 'project' });
      else if (n.endsWith('.jsonl') && /[\\/]\.(claude|codex)[\\/]/.test(p)) out.push({ path: p, agent: p.includes('.codex') ? 'codex' : 'claude', label: 'Committed agent transcript', format: 'jsonl', scope: 'project', transcript: true });
    }
  };
  visit(root, 0);
  return out;
}

export function readText(p: string): string | null {
  try { return readFileSync(p, 'utf8'); } catch { return null; }
}

export { existsSync };
