// Evidence from the user's own Claude Code transcripts: how many real tool calls each hook would have matched.
// Privacy: only tool NAMES (and tool_use ids, to count each call once) are taken from the files. Prompt text,
// tool inputs and outputs are never kept, stored or printed.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export interface Evidence {
  days: number;
  projects: string[];
  files: number;
  bytes: number;
  calls: number;
  /** Real tool calls by tool name. */
  byTool: Map<string, number>;
  ms: number;
  /** Folder(s) that were looked for and not found. */
  missing: string[];
  /** Files whose counts came from the cache. */
  cached: number;
  cacheFile?: string;
}

/** Claude Code's folder name for a project: every character other than a letter or digit becomes "-". */
export function projectSlug(cwd: string): string {
  return cwd.replace(/[^A-Za-z0-9]/g, '-');
}

const NEEDLE = Buffer.from('"type":"tool_use","id":"', 'latin1');
const NAME = Buffer.from('","name":"', 'latin1');
const QUOTE = 0x22;

/** Calls fn(id, name) for each tool_use block; a byte scan, so no text is decoded except ids and names. */
export function scanToolUses(buf: Buffer, fn: (id: string, name: string) => void) {
  let i = 0;
  for (;;) {
    i = buf.indexOf(NEEDLE, i);
    if (i < 0) return;
    const idStart = i + NEEDLE.length;
    const idEnd = buf.indexOf(QUOTE, idStart);
    if (idEnd < 0 || idEnd - idStart > 200) { i = idStart; continue; }
    if (buf.compare(NAME, 0, NAME.length, idEnd, idEnd + NAME.length) !== 0) { i = idStart; continue; }
    const nameStart = idEnd + NAME.length;
    const nameEnd = buf.indexOf(QUOTE, nameStart);
    if (nameEnd < 0 || nameEnd - nameStart > 300) { i = idStart; continue; }
    fn(buf.toString('latin1', idStart, idEnd), buf.toString('utf8', nameStart, nameEnd));
    i = nameEnd;
  }
}

function walk(dir: string, since: number, out: { file: string; size: number; mtime: number }[]) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, since, out);
    else if (e.isFile() && e.name.endsWith('.jsonl')) {
      try {
        const st = statSync(p);
        if (st.mtimeMs >= since) out.push({ file: p, size: st.size, mtime: Math.round(st.mtimeMs) });
      } catch { /* vanished */ }
    }
  }
}

export interface EvidenceOptions {
  claudeDir: string;
  cwd: string;
  days: number;
  allProjects: boolean;
  platform: NodeJS.Platform;
  now?: number;
  /** Called about once a second with files done and total. */
  progress?: (done: number, total: number) => void;
  /** Cache file for per-file counts (keyed on path, size and modified time); null turns the cache off. */
  cacheFile?: string | null;
}

/** Default cache file: per-user cache folder, never inside the Claude config folder. */
export function defaultCacheFile(platform: NodeJS.Platform, env: NodeJS.ProcessEnv = process.env): string {
  if (env.AGENT_HOOKS_TEST_CACHE) return env.AGENT_HOOKS_TEST_CACHE;
  const base = platform === 'win32' ? (env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
    : platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
    : (env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'agent-hooks-test', 'evidence-v1.json');
}

type CacheEntry = [size: number, mtime: number, counts: Record<string, number>];

function readCache(file: string): Record<string, CacheEntry> {
  try {
    const d = JSON.parse(readFileSync(file, 'utf8'));
    return d && d.version === 1 && d.files && typeof d.files === 'object' ? d.files : {};
  } catch { return {}; }
}

function writeCache(file: string, files: Record<string, CacheEntry>) {
  try {
    if (!existsSync(dirname(file))) mkdirSync(dirname(file), { recursive: true });
    const tmp = file + '.' + process.pid + '.tmp';
    writeFileSync(tmp, JSON.stringify({ version: 1, note: 'agent-hooks-test evidence cache: tool-name counts per transcript file, no content', files }));
    renameSync(tmp, file);
  } catch { /* a cache that cannot be written only costs time */ }
}

export function gatherEvidence(o: EvidenceOptions): Evidence {
  const t0 = Date.now();
  const root = join(o.claudeDir, 'projects');
  const since = (o.now ?? Date.now()) - o.days * 86400_000;
  const ev: Evidence = { days: o.days, projects: [], files: 0, bytes: 0, calls: 0, byTool: new Map(), ms: 0, missing: [], cached: 0 };
  let dirs: string[] = [];
  try { dirs = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { ev.missing.push(root); }
  if (!o.allProjects) {
    const slug = projectSlug(o.cwd);
    // Windows keeps the drive letter's case as typed, so C--x and c--x are both seen; match without case there
    const same = (a: string) => (o.platform === 'win32' ? a.toLowerCase() === slug.toLowerCase() : a === slug);
    dirs = dirs.filter(same);
    if (!dirs.length) ev.missing.push(join(root, slug));
  }
  ev.projects = dirs;
  const files: { file: string; size: number; mtime: number }[] = [];
  for (const d of dirs) walk(join(root, d), since, files);
  const cacheFile = o.cacheFile === null ? undefined : (o.cacheFile ?? defaultCacheFile(o.platform));
  const cache = cacheFile ? readCache(cacheFile) : {};
  let changed = false;
  let last = Date.now();
  // each call is counted once per file (by tool_use id); measured: no call appears in two files
  files.forEach((f, i) => {
    let counts: Record<string, number>;
    const hit = cache[f.file];
    if (hit && hit[0] === f.size && hit[1] === f.mtime) { counts = hit[2]; ev.cached++; }
    else {
      let buf: Buffer;
      try { buf = readFileSync(f.file); } catch { return; }
      const seen = new Set<string>();
      counts = {};
      scanToolUses(buf, (id, name) => {
        if (seen.has(id)) return;
        seen.add(id);
        counts[name] = (counts[name] ?? 0) + 1;
      });
      cache[f.file] = [f.size, f.mtime, counts];
      changed = true;
    }
    ev.files++;
    ev.bytes += f.size;
    for (const [name, n] of Object.entries(counts)) { ev.calls += n; ev.byTool.set(name, (ev.byTool.get(name) ?? 0) + n); }
    if (o.progress && Date.now() - last > 1000) { last = Date.now(); o.progress(i + 1, files.length); }
  });
  if (cacheFile) {
    ev.cacheFile = cacheFile;
    // drop entries for files that are gone or older than the longest window anyone is likely to ask for
    const live = new Set(files.map(f => f.file));
    for (const k of Object.keys(cache)) if (!live.has(k) && cache[k][1] < since) { delete cache[k]; changed = true; }
    if (changed) writeCache(cacheFile, cache);
  }
  ev.ms = Date.now() - t0;
  return ev;
}
