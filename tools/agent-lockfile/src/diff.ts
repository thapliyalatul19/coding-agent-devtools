import { Change, newHosts, newRisks, versionText } from './check.js';
import { loadSnapshot } from './snapshot.js';
import { RiskFinding } from './risk.js';
import { redact, truncate } from './util.js';

const MAX_LINES = 2000;

/** Line diff (longest common subsequence) with `context` lines around each change. Returns undefined when a file is too long. */
export function lineDiff(a: string, b: string, context = 2): string[] | undefined {
  const A = a.split('\n');
  const B = b.split('\n');
  if (A.length > MAX_LINES || B.length > MAX_LINES) return undefined;
  const n = A.length, m = B.length;
  const dp = new Uint32Array((n + 1) * (m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i * (m + 1) + j] = A[i] === B[j] ? dp[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(dp[(i + 1) * (m + 1) + j], dp[i * (m + 1) + j + 1]);
    }
  }
  const ops: { t: ' ' | '-' | '+'; s: string; ai: number; bi: number }[] = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { ops.push({ t: ' ', s: A[i], ai: i, bi: j }); i++; j++; }
    else if (i < n && (j >= m || dp[(i + 1) * (m + 1) + j] >= dp[i * (m + 1) + j + 1])) { ops.push({ t: '-', s: A[i], ai: i, bi: j }); i++; }
    else { ops.push({ t: '+', s: B[j], ai: i, bi: j }); j++; }
  }
  const keep = new Array(ops.length).fill(false);
  ops.forEach((o, k) => {
    if (o.t === ' ') return;
    for (let d = Math.max(0, k - context); d <= Math.min(ops.length - 1, k + context); d++) keep[d] = true;
  });
  const out: string[] = [];
  let prev = -2;
  ops.forEach((o, k) => {
    if (!keep[k]) return;
    if (k !== prev + 1) out.push(`@@ line ${o.bi + 1} @@`);
    out.push(`${o.t} ${o.s}`);
    prev = k;
  });
  return out;
}

export interface ItemDiff {
  id: string;
  status: Change['status'];
  kind?: string;
  path?: string;
  version?: { from?: string; to?: string };
  launch?: { from?: string; to?: string };
  files: { added: string[]; removed: string[]; changed: string[] };
  risks: RiskFinding[];
  hosts: string[];
  hooks: { added: string[]; removed: string[] };
  allowedTools: { added: string[]; removed: string[] };
  mcpServers: { added: string[]; removed: string[] };
  textDiffs: { file: string; lines: string[] | null; note?: string }[];
}

const TEXT_DIFF_MAX_BYTES = 64 * 1024;
const TEXT_DIFF_MAX_LINES = 60;

export function diffItem(c: Change, cacheDir: string | undefined): ItemDiff {
  const item = c.item;
  const entry = c.entry;
  const oldFiles = entry?.files ?? {};
  const newFiles = item?.files ?? {};
  const files = { added: [] as string[], removed: [] as string[], changed: [] as string[] };
  if (c.status !== 'removed') {
    for (const k of Object.keys(newFiles).sort()) if (!(k in oldFiles)) files.added.push(k); else if (oldFiles[k] !== newFiles[k]) files.changed.push(k);
  }
  for (const k of Object.keys(oldFiles).sort()) if (!(k in newFiles) && c.status !== 'new') files.removed.push(k);

  const capDiff = (a: string[] = [], b: string[] = [], details: Record<string, string> = {}) => ({
    added: b.filter(x => !a.includes(x)).map(x => details[x] ?? x),
    removed: a.filter(x => !b.includes(x)).map(x => x.replace(/#[0-9a-f]{12}$/, '')),
  });
  const oldCaps = entry?.capabilities ?? { hooks: [], allowedTools: [], mcpServers: [] };
  const newCaps = item?.capabilities ?? { hooks: [], allowedTools: [], mcpServers: [] };
  const d: ItemDiff = {
    id: c.id,
    status: c.status,
    kind: item?.kind ?? entry?.kind,
    path: item?.path ?? entry?.path,
    files: c.status === 'removed' ? { added: [], removed: [], changed: [] } : files,
    risks: item ? newRisks(item, entry) : [],
    hosts: item ? newHosts(item, entry) : [],
    hooks: c.status === 'removed' ? { added: [], removed: [] } : capDiff(oldCaps.hooks, newCaps.hooks, item?.details),
    allowedTools: c.status === 'removed' ? { added: [], removed: [] } : capDiff(oldCaps.allowedTools, newCaps.allowedTools),
    mcpServers: c.status === 'removed' ? { added: [], removed: [] } : capDiff(oldCaps.mcpServers, newCaps.mcpServers, item?.details),
    textDiffs: [],
  };
  const vFrom = entry ? versionText(entry.version, entry.ref) : '';
  const vTo = item ? versionText(item.version, item.ref) : '';
  if (vFrom !== vTo && c.status === 'changed') d.version = { from: vFrom || undefined, to: vTo || undefined };
  if (c.status === 'new' && vTo && d.kind !== 'mcp') d.version = { to: vTo };
  if (entry?.launch?.display !== item?.launch?.display && (entry?.launch || item?.launch)) d.launch = { from: entry?.launch?.display, to: item?.launch?.display };

  if (c.status === 'changed' && item?.texts) {
    for (const f of files.changed) {
      const now = item.texts.get(f);
      if (now === undefined) { d.textDiffs.push({ file: f, lines: null, note: 'binary or large file' }); continue; }
      if (Buffer.byteLength(now) > TEXT_DIFF_MAX_BYTES) { d.textDiffs.push({ file: f, lines: null, note: 'too large for a text diff' }); continue; }
      const before = loadSnapshot(cacheDir, oldFiles[f]);
      if (before === undefined) { d.textDiffs.push({ file: f, lines: null, note: 'no earlier copy in the local cache (lock or accept on this machine saves one)' }); continue; }
      const lines = lineDiff(before, now);
      d.textDiffs.push(lines ? { file: f, lines: lines.length > TEXT_DIFF_MAX_LINES ? [...lines.slice(0, TEXT_DIFF_MAX_LINES), `… ${lines.length - TEXT_DIFF_MAX_LINES} more lines`] : lines } : { file: f, lines: null, note: 'too many lines for a text diff' });
    }
  }
  // Short new text files are shown whole: an added script is often the point of an update.
  if (c.status === 'changed' && item?.texts) {
    for (const f of files.added) {
      const now = item.texts.get(f);
      if (now === undefined || Buffer.byteLength(now) > TEXT_DIFF_MAX_BYTES) continue;
      const lines = now.replace(/\n$/, '').split('\n');
      if (lines.length > 40) { d.textDiffs.push({ file: f, lines: null, note: `new file, ${lines.length} lines` }); continue; }
      d.textDiffs.push({ file: f + ' (new)', lines: lines.map(l => `+ ${l}`) });
    }
  }
  return d;
}

/** Diff lines are file content: mask secrets and cut long lines before they are printed. */
export function safeLine(s: string): string {
  return truncate(redact(s), 160);
}
