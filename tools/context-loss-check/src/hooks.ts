// Optional local capture/restore cycle. No hooks are registered by default.
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { extractFacts } from './extract.js';
import { restorePreview } from './report.js';
import { findCompactions, isBoundary, parseTranscript, summaryOnly, textOf } from './transcript.js';

interface Payload { hook_event_name?: string; session_id?: string; transcript_path?: string; source?: string; compact_summary?: string; }
interface Capture { schema: 1; session: string; transcript: string; boundary: string; ordinal: number; summary: string; consumed: boolean; restoredKeys: string[]; }
function payload(input: string): Payload | undefined {
  try {
    const p = JSON.parse(input);
    if (!p || typeof p !== 'object' || typeof p.session_id !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(p.session_id) || typeof p.transcript_path !== 'string') return undefined;
    return p;
  } catch { return undefined; }
}
function statePath(dir: string, session: string, create: boolean): string | undefined {
  const root = resolve(dir);
  if (!existsSync(root)) {
    if (!create) return undefined;
    mkdirSync(root, { recursive: true });
  }
  if (!lstatSync(root).isDirectory() || lstatSync(root).isSymbolicLink()) return undefined;
  const file = join(root, session + '.json');
  if (existsSync(file) && (!lstatSync(file).isFile() || lstatSync(file).isSymbolicLink())) return undefined;
  return file;
}
function save(file: string, value: Capture): void {
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify(value), { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    renameSync(temp, file);
  } finally { if (existsSync(temp)) unlinkSync(temp); }
}
function locked(file: string, action: () => string): string {
  const lock = file + '.lock';
  let fd: number;
  try { fd = openSync(lock, 'wx', 0o600); } catch { return ''; }
  try { return action(); } finally { closeSync(fd); unlinkSync(lock); }
}

/** Capture only an explicitly supplied PostCompact payload into an explicitly chosen local directory. */
export function captureHook(input: string, dir: string): void {
  const p = payload(input);
  if (!p || p.hook_event_name !== 'PostCompact' || typeof p.compact_summary !== 'string') return;
  const summary = summaryOnly(p.compact_summary);
  if (!summary || !existsSync(p.transcript_path!)) return;
  const transcript = realpathSync(p.transcript_path!);
  const parsed = parseTranscript(readFileSync(transcript, 'utf8'));
  if (parsed.sessionId && parsed.sessionId !== p.session_id) return;
  const boundaries = parsed.entries.filter(isBoundary);
  const boundary = boundaries.at(-1);
  // Do not guess which compaction completed if the transcript has not recorded an identity yet.
  if (!boundary?.uuid) return;
  const file = statePath(dir, p.session_id!, true);
  if (!file) return;
  locked(file, () => {
    let restoredKeys: string[] = [];
    if (existsSync(file)) {
      try {
        const prior = JSON.parse(readFileSync(file, 'utf8')) as Capture;
        if (prior.schema === 1 && prior.transcript === transcript && prior.boundary === boundary.uuid && prior.consumed) return '';
        if (prior.schema === 1 && prior.transcript === transcript && Array.isArray(prior.restoredKeys)) restoredKeys = prior.restoredKeys.filter(x => typeof x === 'string');
      } catch { /* replace only this tool's explicitly selected corrupt state */ }
    }
    save(file, { schema: 1, session: p.session_id!, transcript, boundary: boundary.uuid!, ordinal: boundaries.length, summary, consumed: false, restoredKeys });
    return '';
  });
}

/** At-most-once output for an exact captured cycle; uncertainty or interruption emits nothing. */
export function restoreHook(input: string, dir: string, includePartial: boolean): string {
  const p = payload(input);
  if (!p || p.hook_event_name !== 'SessionStart' || p.source !== 'compact' || !existsSync(p.transcript_path!)) return '';
  const file = statePath(dir, p.session_id!, false);
  if (!file || !existsSync(file)) return '';
  return locked(file, () => {
    let state: Capture;
    try { state = JSON.parse(readFileSync(file, 'utf8')); } catch { return ''; }
    const transcript = realpathSync(p.transcript_path!);
    if (state.schema !== 1 || state.consumed || state.session !== p.session_id || state.transcript !== transcript || typeof state.summary !== 'string') return '';
    const t = parseTranscript(readFileSync(transcript, 'utf8'));
    if (t.sessionId && t.sessionId !== p.session_id) return '';
    const boundaries = t.entries.filter(isBoundary), boundary = boundaries.at(-1);
    if (!boundary?.uuid || boundary.uuid !== state.boundary || boundaries.length !== state.ordinal) return '';
    const c = findCompactions(t, { cumulative: true }).at(-1);
    // Persisted transcript text and the PostCompact payload must agree; stale or absent summaries never inject.
    if (!c?.summary || c.boundary.uuid !== state.boundary || !c.summaryText || c.summaryText !== state.summary) return '';
    if (t.entries.some(e => e.line > boundary.line && textOf(e).includes('<context-loss-check-restore>'))) return '';
    const restoredKeys = Array.isArray(state.restoredKeys) ? state.restoredKeys : [];
    const key = (f: ReturnType<typeof extractFacts>['facts'][number]) => `${f.sourceMessageId}:${f.sourceOffset}:${f.kind}`;
    const facts = extractFacts(c, t.cwd).facts.filter(f => !restoredKeys.includes(key(f)));
    const report = { index: c.index, total: c.total, trigger: c.trigger, summaryFound: true,
      summaryWords: c.summaryText.split(/\s+/).length, segmentMessages: c.segment.length, facts };
    const result = restorePreview(report, { includePartial, hook: true });
    // Consume before printing: a crash may omit a preview, but must not repeat an old instruction block.
    // Mark only emitted facts. Omitted facts remain eligible in a later cycle.
    save(file, { ...state, consumed: true, restoredKeys: [...new Set([...restoredKeys, ...result.selected.map(key)])] });
    return result.text;
  });
}
