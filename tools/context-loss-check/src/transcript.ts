// Parse a Claude Code session transcript (JSONL) into a tolerant, normalized form.
// Unknown line shapes are kept with minimal fields; lines that are not valid JSON are counted and skipped.

export interface Block {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: unknown;
  is_error?: boolean;
}

export interface Entry {
  /** 0-based line number in the file (including blank and bad lines). */
  line: number;
  type: string;
  subtype?: string;
  uuid?: string;
  timestamp?: string;
  sessionId?: string;
  cwd?: string;
  isSidechain: boolean;
  isMeta: boolean;
  isCompactSummary: boolean;
  role?: string;
  blocks: Block[];
  compactMetadata?: { trigger?: string; preTokens?: number };
  hookEvent?: string;
  compactSummary?: string;
  origin?: string;
}

export interface Transcript {
  entries: Entry[];
  badLines: number;
  sessionId?: string;
  cwd?: string;
  unknownShapes: number;
  duplicateEntries: number;
  conflictingIds: number;
}

export interface Compaction {
  /** 1-based index among the session's compactions. */
  index: number;
  total: number;
  boundary: Entry;
  trigger: string;
  preTokens?: number;
  /** Summary entry, if one was found after the boundary. */
  summary?: Entry;
  summaryText: string;
  /** False when the summary could not be isolated from the analysis and the whole text was used. */
  summarySeparated?: boolean;
  /** Entries before this boundary and after the previous one (or the start). */
  segment: Entry[];
  captureSource?: 'PostCompact' | 'transcript-fallback' | 'handoff';
  completed?: boolean;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

export function normalizeContent(content: unknown): Block[] {
  if (typeof content === 'string') return [{ type: 'text', text: content }];
  if (!Array.isArray(content)) return [];
  const out: Block[] = [];
  for (const b of content) {
    if (typeof b === 'string') {
      out.push({ type: 'text', text: b });
      continue;
    }
    if (!isObj(b) || typeof b.type !== 'string') continue;
    const block: Block = { type: b.type };
    if (typeof b.text === 'string') block.text = b.text;
    if (typeof b.id === 'string') block.id = b.id;
    if (typeof b.name === 'string') block.name = b.name;
    if (isObj(b.input)) block.input = b.input;
    if (typeof b.tool_use_id === 'string') block.tool_use_id = b.tool_use_id;
    if ('content' in b) block.content = b.content;
    if (typeof b.is_error === 'boolean') block.is_error = b.is_error;
    out.push(block);
  }
  return out;
}

/** Flatten a tool_result content (string or blocks) into plain text. */
export function resultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => (typeof c === 'string' ? c : isObj(c) && typeof c.text === 'string' ? c.text : ''))
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

export function textOf(entry: Entry): string {
  return entry.blocks
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('\n');
}

export function parseTranscript(text: string): Transcript {
  const entries: Entry[] = [];
  let badLines = 0;
  let sessionId: string | undefined;
  let cwd: string | undefined;
  let duplicateEntries = 0, conflictingIds = 0;
  const identities = new Map<string, { signature: string; entry: Entry }>();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) continue;
    let obj: unknown;
    try {
      obj = JSON.parse(raw);
    } catch {
      badLines++;
      continue;
    }
    if (!isObj(obj)) {
      badLines++;
      continue;
    }
    const msg = isObj(obj.message) ? obj.message : undefined;
    const meta = isObj(obj.compactMetadata) ? obj.compactMetadata : undefined;
    const entry: Entry = {
      line: i,
      type: str(obj.type) ?? 'unknown',
      subtype: str(obj.subtype),
      uuid: str(obj.uuid),
      timestamp: str(obj.timestamp),
      sessionId: str(obj.sessionId),
      cwd: str(obj.cwd),
      isSidechain: obj.isSidechain === true,
      isMeta: obj.isMeta === true,
      isCompactSummary: obj.isCompactSummary === true,
      role: msg ? str(msg.role) : undefined,
      blocks: msg ? normalizeContent(msg.content) : typeof obj.content === 'string' ? normalizeContent(obj.content) : [],
      hookEvent: str(obj.hook_event_name),
      compactSummary: str(obj.compact_summary),
      origin: str(obj.source) ?? str(obj.origin),
    };
    if (meta) {
      entry.compactMetadata = {
        trigger: str(meta.trigger),
        preTokens: typeof meta.preTokens === 'number' ? meta.preTokens : undefined,
      };
    }
    if (!sessionId && entry.sessionId) sessionId = entry.sessionId;
    if (!cwd && entry.cwd) cwd = entry.cwd;
    if (entry.uuid && ['user', 'assistant'].includes(entry.type) && !entry.isCompactSummary && !entry.isMeta) {
      const key = `${entry.type}:${entry.uuid}`;
      const signature = JSON.stringify([entry.role, entry.blocks, entry.isSidechain, entry.origin]);
      const previous = identities.get(key);
      if (previous?.signature === signature) { duplicateEntries++; continue; }
      if (previous) {
        // Conflicting copies cannot establish a trusted instruction; retain warning/count, exclude both.
        conflictingIds++; previous.entry.isMeta = true; entry.isMeta = true;
      } else identities.set(key, { signature, entry });
    }
    entries.push(entry);
  }
  const known = new Set(['user', 'assistant', 'system', 'summary', 'progress', 'file-history-snapshot', 'queue-operation']);
  return { entries, badLines, sessionId, cwd, duplicateEntries, conflictingIds, unknownShapes: entries.filter(e => !known.has(e.type) && !e.hookEvent).length };
}

export function isBoundary(e: Entry): boolean {
  return e.type === 'system' && e.subtype === 'compact_boundary';
}

/**
 * Find compactions. By default each compaction's segment is the lines after the previous boundary (or the
 * start). With `cumulative`, the segment is everything from the start of the file, so facts from earlier
 * segments are also checked against this compaction's summary.
 */
export function findCompactions(t: Transcript, opts: { cumulative?: boolean } = {}): Compaction[] {
  type Cycle = { pos: number; boundary: Entry; native: boolean; post?: Entry; fallback?: Entry };
  const cycles: Cycle[] = [];
  let current: Cycle | undefined;
  for (let i = 0; i < t.entries.length; i++) {
    const e = t.entries[i];
    if (isBoundary(e)) {
      current = { pos: i, boundary: e, native: true };
      cycles.push(current);
    } else if (e.hookEvent === 'PostCompact') {
      if (current?.native) {
        // Multiple notifications tied to the same persisted boundary represent one completed cycle.
        if (!current.post) current.post = e;
      } else {
        current = { pos: i, boundary: e, native: false, post: e };
        cycles.push(current);
      }
    } else if (e.isCompactSummary && current?.native && !current.fallback) current.fallback = e;
  }
  return cycles.map((cycle, k) => {
    const start = k === 0 || opts.cumulative ? 0 : cycles[k - 1].pos + 1;
    const summary = cycle.post ?? cycle.fallback;
    const sepResult = separateSummary(cycle.post ? cycle.post.compactSummary ?? '' : cycle.fallback ? textOf(cycle.fallback) : '');
    const summaryText = sepResult.summary;
    return { index: k + 1, total: cycles.length, boundary: cycle.boundary,
      trigger: cycle.boundary.compactMetadata?.trigger ?? cycle.post?.origin ?? 'unknown',
      preTokens: cycle.boundary.compactMetadata?.preTokens, summary: summaryText ? summary : undefined, summaryText, summarySeparated: sepResult.separated,
      segment: t.entries.slice(start, cycle.pos).filter(e => !e.isCompactSummary && !e.hookEvent && !isBoundary(e)),
      captureSource: cycle.post ? 'PostCompact' as const : 'transcript-fallback' as const,
      completed: !!cycle.post || !!summaryText };
  });
}

/** Shown to the human (and in --json) when the summary could not be told apart from the analysis. */
export const NOT_SEPARATED_NOTE = 'Note: the summary could not be separated from the analysis; the whole compaction text was scored.';

/** Same-length copy of `text` with tag brackets inside fenced code and inline backticks hidden, so code mentions are text. */
function maskCode(text: string): string {
  const hide = (m: string, ticks: boolean) => m.replace(/</g, '\u0001').replace(ticks ? /`/g : /$^/g, '\u0002');
  const fenced = text.replace(/(^|\n)([ \t]*)(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?)?(?:\n[ \t]*\3[`~]*[ \t]*(?=\n|$)|$)/g, (m) => hide(m, true));
  return fenced.replace(/`[^`\n]*`/g, (m) => hide(m, false));
}

/**
 * Isolate the retained summary. Analysis regions are excluded when they can be separated; tag names inside code are
 * text; the LAST well-formed <summary> block wins. Never returns empty for non-empty input: when no summary can be
 * isolated the whole raw text is returned with separated=false.
 */
export function separateSummary(text: string): { summary: string; separated: boolean } {
  const raw = text.trim();
  if (!raw) return { summary: '', separated: true };
  const masked = maskCode(text);
  // Remove analysis regions from the original and masked text in lockstep.
  const cuts: Array<[number, number]> = [];
  const closedRe = /<analysis\b[^>]*>[\s\S]*?<\/analysis>/gi;
  let m: RegExpExecArray | null, last = 0;
  while ((m = closedRe.exec(masked))) { cuts.push([m.index, m.index + m[0].length]); last = closedRe.lastIndex; }
  const open = /<analysis\b[^>]*>/i.exec(masked.slice(last));
  if (open) cuts.push([last + open.index, masked.length]);
  let keep = '', keepMasked = '', at = 0;
  for (const [from, to] of cuts) { keep += text.slice(at, from); keepMasked += masked.slice(at, from); at = to; }
  keep += text.slice(at); keepMasked += masked.slice(at);
  if (/<\/?analysis\b/i.test(keepMasked)) return { summary: raw, separated: false }; // ambiguous wrapper
  const tags = [...keepMasked.matchAll(/<(\/?)summary\b[^>]*>/gi)];
  let block: { from: number; to: number } | undefined;
  for (let i = 0; i + 1 < tags.length; i++) {
    if (!tags[i][1] && tags[i + 1][1]) block = { from: tags[i].index! + tags[i][0].length, to: tags[i + 1].index! };
  }
  if (block) {
    const body = keep.slice(block.from, block.to).trim();
    return body ? { summary: body, separated: true } : { summary: raw, separated: false };
  }
  if (tags.length) return { summary: raw, separated: false }; // summary tags present but never well-formed
  const rest = keep.trim();
  if (!rest) return { summary: raw, separated: false }; // analysis only
  return { summary: rest, separated: true };
}

/** Score retained summary text only; analysis blocks are never part of retention evidence. */
export function summaryOnly(text: string): string {
  return separateSummary(text).summary;
}

/** Number of conversation messages (user/assistant, main chain) in a segment. */
export function messageCount(segment: Entry[]): number {
  const sub = isSubagentOnly(segment);
  return segment.filter((e) => (e.type === 'user' || e.type === 'assistant') && (sub || !e.isSidechain)).length;
}

/**
 * True when the entries hold conversation messages but none on the main chain: a subagent's own transcript file.
 * One shared rule: such entries are treated as the main chain. Files with any main-chain message keep skipping sidechain entries.
 */
export function isSubagentOnly(entries: Entry[]): boolean {
  const conv = entries.filter((e) => (e.type === 'user' || e.type === 'assistant') && !e.isCompactSummary && !e.hookEvent);
  return conv.length > 0 && conv.every((e) => e.isSidechain);
}
