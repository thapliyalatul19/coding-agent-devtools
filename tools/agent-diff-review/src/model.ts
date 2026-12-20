// Small vscode-free helpers the extension uses, kept here so they can be tested with node --test.
import { isAbsolute, relative, resolve, sep } from 'node:path';
import type { ChangeStatus } from './baseline.js';

export const SCHEME = 'agent-diff-review';

/** Query string for a baseline document URI: which project and baseline it belongs to. */
export function encodeBaselineQuery(root: string, id: number | 'empty'): string {
  return new URLSearchParams({ root, b: String(id) }).toString();
}

export function decodeBaselineQuery(query: string): { root: string; id: number | 'empty' } | undefined {
  const q = new URLSearchParams(query);
  const root = q.get('root');
  const b = q.get('b');
  if (!root || !b) return undefined;
  if (b === 'empty') return { root, id: 'empty' };
  const id = Number(b);
  return Number.isInteger(id) && id > 0 ? { root, id } : undefined;
}

/** A path relative to the project root, with forward slashes; undefined if outside the project. */
export function relPath(root: string, abs: string): string | undefined {
  const r = relative(resolve(root), resolve(abs));
  if (!r || r.startsWith('..') || isAbsolute(r)) return undefined;
  return r.split(sep).join('/');
}

export interface DecodedText {
  text: string;
  /** The file started with a UTF-8 byte order mark (VS Code hides it from document text). */
  bom: boolean;
  /** Decoding as UTF-8 and encoding again gives the same bytes: safe for hunk-level Keep/Undo. */
  utf8: boolean;
}

export function decodeText(buf: Uint8Array): DecodedText {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const bom = b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf;
  const body = bom ? b.subarray(3) : b;
  const text = body.toString('utf8');
  return { text, bom, utf8: Buffer.from(text, 'utf8').equals(body) };
}

export function encodeText(text: string, bom: boolean): Buffer {
  const body = Buffer.from(text, 'utf8');
  return bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body;
}

export type UndoPlan =
  | { action: 'delete' }
  | { action: 'create'; content: Buffer }
  | { action: 'replace'; content: Buffer }
  | { action: 'unavailable'; reason: string };

/** What undoing a whole file means for each kind of change. */
export function planFileUndo(status: ChangeStatus, base: Buffer | undefined, tooLarge = false): UndoPlan {
  if (tooLarge) return { action: 'unavailable', reason: 'the file is over the size limit, so no baseline copy was saved' };
  if (status === 'added') return { action: 'delete' };
  if (!base) return { action: 'unavailable', reason: 'the baseline copy is missing (it may have been pruned)' };
  return status === 'deleted' ? { action: 'create', content: base } : { action: 'replace', content: base };
}

export function statusBarText(count: number, hasBaseline: boolean): string {
  if (!hasBaseline) return '$(diff) no agent baseline';
  return `$(diff) ${count} agent change${count === 1 ? '' : 's'}`;
}

export function statusLetter(s: ChangeStatus): string {
  return s === 'added' ? 'A' : s === 'deleted' ? 'D' : 'M';
}

/** Tree item description: folder, status letter and line counts. */
export function changeDescription(path: string, status: ChangeStatus, stat?: { added: number; removed: number } | null, note?: string): string {
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
  const parts = [statusLetter(status)];
  if (dir) parts.push(dir);
  if (note) parts.push(note);
  else if (stat) parts.push(`+${stat.added} -${stat.removed}`);
  return parts.join('  ');
}

export function baselinePickLabel(b: { id: number; time: string; label: string; source: string; kind: string }, now = Date.now()): string {
  const t = Date.parse(b.time);
  const mins = Number.isNaN(t) ? 0 : Math.max(0, Math.round((now - t) / 60000));
  const ago = mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
  return `#${b.id} ${ago} · ${b.source}${b.label ? ' · ' + b.label : ''}`;
}
