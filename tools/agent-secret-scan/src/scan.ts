// Scans the discovered files and turns detector hits into findings. Read-only.
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable, type Transform } from 'node:stream';
import * as zlib from 'node:zlib';
import { basename, resolve } from 'node:path';
import { detect, headerValueConfidence, secretAssignmentConfidence, maskedSnippet, mask, confidenceRank, type Confidence, type Hit } from './detect.js';
import type { Agent, Source } from './sources.js';
import { TrackedFiles } from './gitindex.js';

export interface Finding {
  kind: string;
  confidence: Confidence;
  agent: Agent;
  source: string;
  file: string;
  scope: 'project' | 'user' | 'git-history';
  /** 1-based line in the file, when known */
  line?: number;
  /** where inside the file: "permissions.allow[2]", "line 120", "mcpServers.github.env.GITHUB_TOKEN" */
  location: string;
  /** JSON path of the field, for JSONL records */
  field?: string;
  sessionId?: string;
  masked: string;
  length: number;
  /** the matched text with every secret masked */
  snippet: string;
  occurrences: number;
  gitTracked?: boolean;
  commit?: string;
  /** internal: the raw value, used for de-duplication and redaction; never printed */
  value: string;
}

export interface ScanOptions {
  projectCwd?: string;
  /** Claude history.jsonl / Codex history.jsonl: only lines for this project */
  historyProject?: string;
}

export interface ScanStats { files: number; lines: number; bytes: number; skipped: { file: string; reason: string }[]; cacheHits?: number }

const SECRET_KEY_NAME = /(?:API_?KEY|ACCESS_?KEY|SECRET_?KEY|_KEY|^KEY$|SECRET|TOKEN|PASSWORD|PASSWD|PASSPHRASE|_PWD|_PASS|CREDENTIALS?|AUTH)$/i;
const HEADER_NAME = /^(authorization|proxy-authorization|x-api-key|api-key|apikey|x-auth-token|private-token|x-access-token)$/i;
const MAX_BYTES = 512 * 1024 * 1024;

export type Visit = (text: string, path: (string | number)[], hits: Hit[]) => void;

/** Walks every string in a JSON value and reports detector hits, including key-aware ones. */
export function scanJsonValue(value: unknown, onHits: Visit, path: (string | number)[] = [], depth = 0): void {
  if (depth > 64) return;
  if (typeof value === 'string') {
    if (value.length < 8) return;
    // a JSON document stored as a string (tool arguments): walk the parsed value instead
    if (/^\s*[{[]/.test(value) && value.length < 2_000_000) {
      try { scanJsonValue(JSON.parse(value), onHits, path, depth + 1); return; } catch { /* not JSON */ }
    }
    let hits = detect(value);
    const key = path[path.length - 1];
    if (typeof key === 'string' && !hits.length) {
      let conf: Confidence | null = null;
      let kind = 'secret-assignment';
      if (HEADER_NAME.test(key)) { conf = headerValueConfidence(key, value); kind = /authorization/i.test(key) ? 'bearer-token' : 'api-key-header'; }
      else if (SECRET_KEY_NAME.test(key)) conf = secretAssignmentConfidence(key, value);
      if (conf) {
        const tok = kind === 'bearer-token' ? value.replace(/^(?:Bearer|Token|Basic|Bot)\s+/i, '') : value;
        const start = value.length - tok.length;
        hits = [{ kind, confidence: conf, value: tok, start, end: value.length }];
      }
    }
    if (hits.length) onHits(value, path, hits);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => scanJsonValue(v, onHits, [...path, i], depth + 1));
    // argv arrays like ["mysql", "-u", "root", "-pS3cret"]: check the joined command as well
    if (value.length > 1 && value.length < 200 && value.every(v => typeof v === 'string' && !/\s/.test(v))) {
      const joined = (value as string[]).join(' ');
      const own = new Set((value as string[]).flatMap(v => detect(v).map(h => h.value)));
      const hits = detect(joined).filter(h => !own.has(h.value));
      if (hits.length) onHits(joined, path, hits);
    }
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      scanJsonValue(v, onHits, [...path, k], depth + 1);
    }
  }
}

export function formatPath(path: (string | number)[]): string {
  let s = '';
  for (const p of path) {
    if (typeof p === 'number') s += `[${p}]`;
    else s += (s ? '.' : '') + (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(p) ? p : JSON.stringify(p));
  }
  return s;
}

function lineOf(text: string, index: number): number {
  let n = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

/** Strings of the ~/.claude.json file worth scanning: MCP server configs and legacy allowedTools, not the account blob. */
function claudeJsonParts(obj: any, projectCwd?: string): [unknown, (string | number)[]][] {
  const parts: [unknown, (string | number)[]][] = [];
  if (obj?.mcpServers) parts.push([obj.mcpServers, ['mcpServers']]);
  if (obj?.projects && typeof obj.projects === 'object') {
    for (const [dir, p] of Object.entries<any>(obj.projects)) {
      if (projectCwd && resolve(dir) !== resolve(projectCwd)) continue;
      for (const key of ['mcpServers', 'allowedTools']) if (p?.[key]) parts.push([p[key], ['projects', dir, key]]);
    }
  }
  return parts;
}

export class Scanner {
  findings: Finding[] = [];
  stats: ScanStats = { files: 0, lines: 0, bytes: 0, skipped: [] };
  private byKey = new Map<string, Finding>();
  private tracked = new TrackedFiles();
  constructor(private opts: ScanOptions = {}) {}

  record(src: Source, text: string, hits: Hit[], where: { location: string; line?: number; field?: string; sessionId?: string; scope?: Finding['scope']; commit?: string; file?: string }) {
    const file = where.file ?? src.path;
    for (const h of hits) {
      const key = `${where.scope ?? src.scope}\u0000${file}\u0000${h.value}`;
      const prev = this.byKey.get(key);
      if (prev) {
        prev.occurrences++;
        if (confidenceRank(h.confidence) > confidenceRank(prev.confidence)) prev.confidence = h.confidence;
        continue;
      }
      const f: Finding = {
        kind: h.kind, confidence: h.confidence, agent: src.agent, source: src.label, file, scope: where.scope ?? src.scope,
        line: where.line, location: where.location, field: where.field, sessionId: where.sessionId,
        masked: mask(h.value), length: h.value.length, snippet: maskedSnippet(text, hits, h), occurrences: 1, commit: where.commit, value: h.value,
      };
      this.byKey.set(key, f);
      this.findings.push(f);
    }
  }

  async scanSource(src: Source, content?: Buffer): Promise<void> {
    let size = 0;
    try { size = content?.length ?? statSync(src.path).size; } catch { this.stats.skipped.push({ file: src.path, reason: 'cannot read' }); return; }
    if (size > MAX_BYTES) { this.stats.skipped.push({ file: src.path, reason: `larger than ${MAX_BYTES / 1048576} MB` }); return; }
    this.stats.files++;
    this.stats.bytes += size;
    const before = this.findings.length;
    try {
      if (src.format === 'jsonl') await this.scanJsonl(src, content);
      else {
        const text = content === undefined ? readFileSync(src.path, 'utf8') : content.toString('utf8');
        if (src.format === 'json') this.scanJson(src, text);
        else if (src.format === 'rules') this.scanRules(src, text);
        else this.scanText(src, text);
      }
    } catch (e) {
      this.stats.skipped.push({ file: src.path, reason: (e as Error).message.split('\n')[0] });
    }
    if (this.findings.length > before && src.format !== 'jsonl') {
      const t = this.tracked.isTracked(src.path);
      for (const f of this.findings.slice(before)) f.gitTracked = t;
    }
  }

  scanJson(src: Source, text: string): void {
    let obj: unknown;
    try { obj = JSON.parse(text); } catch { this.scanText(src, text); return; }
    const parts: [unknown, (string | number)[]][] = src.jsonScope === 'claude-json' ? claudeJsonParts(obj, this.opts.historyProject) : [[obj, []]];
    for (const [value, base] of parts) {
      scanJsonValue(value, (str, path, hits) => {
        const idx = text.indexOf(JSON.stringify(str).slice(1, -1));
        const line = idx >= 0 ? lineOf(text, idx) : undefined;
        const loc = formatPath(path);
        const m = /^permissions\.(allow|ask|deny)\[(\d+)\]/.exec(loc);
        const location = m ? `${m[1]} rule #${Number(m[2]) + 1}` : loc || 'value';
        this.record(src, str, hits, { location, line, field: loc });
      }, base);
    }
  }

  scanText(src: Source, text: string): void {
    const lines = text.split(/\r?\n/);
    lines.forEach((l, i) => {
      const hits = detect(l);
      if (hits.length) this.record(src, l, hits, { location: `line ${i + 1}`, line: i + 1 });
    });
  }

  /** Codex .rules files: prefix_rule(pattern=["mysql", "-pX"], ...). Check each line and each pattern joined as a command. */
  scanRules(src: Source, text: string): void {
    const lines = text.split(/\r?\n/);
    lines.forEach((l, i) => {
      const pat = /pattern\s*=\s*\[([^\]]*)\]/.exec(l);
      let cmd = l;
      if (pat) {
        const words = [...pat[1].matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/g)].map(m => m[1] ?? m[2]);
        if (words.length) cmd = words.join(' ');
      }
      let hits = detect(cmd);
      let shown = cmd;
      if (!hits.length && cmd !== l) { hits = detect(l); shown = l; }
      if (hits.length) this.record(src, shown, hits, { location: `rule on line ${i + 1}`, line: i + 1 });
    });
  }

  private async *lineStream(src: Source, content?: Buffer): AsyncIterable<string> {
    let decode: (() => Transform) | undefined;
    if (src.compressed) {
      decode = (zlib as unknown as { createZstdDecompress?: () => Transform }).createZstdDecompress;
      if (!decode) throw new Error('compressed (.zst): this Node runtime has no streaming zstd decoder; use a Node build with createZstdDecompress');
    }
    const input = content === undefined ? createReadStream(src.path) : Readable.from([content]);
    const stream = decode ? input.pipe(decode()) : input;
    if (stream !== input) input.on('error', (error: Error) => stream.destroy(error));
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    let bytes = 0;
    try {
      for await (const line of lines) {
        bytes += Buffer.byteLength(line, 'utf8') + 1;
        if (bytes > MAX_BYTES) throw new Error('decoded transcript larger than 512 MB');
        yield line;
      }
    } finally { lines.close(); stream.destroy(); input.destroy(); }
  }

  async scanJsonl(src: Source, content?: Buffer): Promise<void> {
    const fileSession = basename(src.path).replace(/\.jsonl(\.zst)?$/, '');
    const uuid = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(fileSession)?.[1];
    let n = 0;
    for await (const line of this.lineStream(src, content)) {
      n++;
      this.stats.lines++;
      if (line.length < 8) continue;
      let obj: any;
      try { obj = JSON.parse(line); } catch {
        const hits = detect(line);
        if (hits.length) this.record(src, line, hits, { location: `line ${n}`, line: n, sessionId: src.history ? undefined : (uuid ?? fileSession) });
        continue;
      }
      if (src.history && this.opts.historyProject && (typeof obj?.project !== 'string' || resolve(obj.project) !== resolve(this.opts.historyProject))) continue;
      const sessionId = src.history ? (obj?.sessionId ?? obj?.session_id) : (obj?.sessionId ?? uuid ?? fileSession);
      scanJsonValue(obj, (str, path, hits) => {
        this.record(src, str, hits, { location: `line ${n}`, line: n, field: formatPath(path), sessionId });
      });
    }
  }
}

export function sortFindings(f: Finding[]): Finding[] {
  const scopeRank = { project: 0, 'git-history': 1, user: 2 } as const;
  return [...f].sort((a, b) =>
    (b.gitTracked ? 1 : 0) - (a.gitTracked ? 1 : 0)
    || scopeRank[a.scope] - scopeRank[b.scope]
    || a.file.localeCompare(b.file)
    || confidenceRank(b.confidence) - confidenceRank(a.confidence)
    || (a.line ?? 0) - (b.line ?? 0));
}
