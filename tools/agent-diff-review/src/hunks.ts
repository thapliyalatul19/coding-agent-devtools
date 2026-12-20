// Hunks between a baseline text and the current text, and the two per-hunk actions:
// Keep (the baseline takes the hunk's new lines) and Undo (the working text gets the baseline lines back).
import { createHash } from 'node:crypto';
import { diffLines, splitKeep, type Edit } from './diff.js';

export interface Hunk {
  /** Position in the list, from 0. */
  index: number;
  /** Stable id: hash of the removed and added lines, plus which repeat of identical content it is. */
  id: string;
  /** First baseline line (0-based) and number of baseline lines replaced. */
  aStart: number;
  aLen: number;
  /** First current line (0-based) and number of current lines. */
  bStart: number;
  bLen: number;
  removed: string[];
  added: string[];
}

/** Groups a diff into hunks of consecutive changed lines (no context lines). */
export function hunksFromEdits(edits: Edit[]): Hunk[] {
  const hunks: Hunk[] = [];
  const seen = new Map<string, number>();
  let a = 0, b = 0, i = 0;
  while (i < edits.length) {
    if (edits[i].op === ' ') { a++; b++; i++; continue; }
    const aStart = a, bStart = b;
    const removed: string[] = [], added: string[] = [];
    while (i < edits.length && edits[i].op !== ' ') {
      if (edits[i].op === '-') { removed.push(edits[i].line); a++; } else { added.push(edits[i].line); b++; }
      i++;
    }
    const key = createHash('sha256').update(removed.join('') + '\u0000' + added.join('')).digest('hex').slice(0, 16);
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    hunks.push({ index: hunks.length, id: `${key}-${n}`, aStart, aLen: removed.length, bStart, bLen: added.length, removed, added });
  }
  return hunks;
}

/** Hunks from baseline text to current text, or null when the texts are too large or different to diff. */
export function computeHunks(baseText: string, curText: string, maxCost?: number): Hunk[] | null {
  const edits = diffLines(splitKeep(baseText), splitKeep(curText), maxCost);
  return edits ? hunksFromEdits(edits) : null;
}

export function findHunk(hunks: Hunk[], id: string): Hunk | undefined {
  return hunks.find(h => h.id === id);
}

/** Keep: the new baseline text, with this hunk's current lines in place of its baseline lines. */
export function keepHunk(baseText: string, h: Hunk): string {
  const lines = splitKeep(baseText);
  return [...lines.slice(0, h.aStart), ...h.added, ...lines.slice(h.aStart + h.aLen)].join('');
}

export interface TextEdit {
  /** Character offsets in the current text (UTF-16 units, as VS Code's document offsets). */
  start: number;
  end: number;
  text: string;
}

/** Undo: the edit that puts this hunk's baseline lines back into the current text. */
export function undoHunkEdit(curText: string, h: Hunk): TextEdit {
  const lines = splitKeep(curText);
  let start = 0;
  for (let i = 0; i < h.bStart && i < lines.length; i++) start += lines[i].length;
  let end = start;
  for (let i = h.bStart; i < h.bStart + h.bLen && i < lines.length; i++) end += lines[i].length;
  return { start, end, text: h.removed.join('') };
}

export function applyEdit(text: string, e: TextEdit): string {
  return text.slice(0, e.start) + e.text + text.slice(e.end);
}

/** The 0-based line in the current text where a hunk's lens or comment belongs. */
export function hunkLine(h: Hunk, lineCount: number): number {
  return Math.max(0, Math.min(h.bStart, Math.max(0, lineCount - 1)));
}

export function hunkStat(h: Hunk): string {
  return `+${h.bLen} -${h.aLen}`;
}

/** Counts added and removed lines between two texts (for the tree view). */
export function lineStat(baseText: string, curText: string): { added: number; removed: number } | null {
  const hunks = computeHunks(baseText, curText);
  if (!hunks) return null;
  return hunks.reduce((s, h) => ({ added: s.added + h.bLen, removed: s.removed + h.aLen }), { added: 0, removed: 0 });
}

/** A unified diff of two texts with `context` lines around each change (for the CLI). */
export function unifiedDiff(baseText: string, curText: string, oldName: string, newName: string, context = 3): string[] | null {
  const a = splitKeep(baseText), b = splitKeep(curText);
  const edits = diffLines(a, b);
  if (!edits) return null;
  const out = [`--- ${oldName}`, `+++ ${newName}`];
  const changed = edits.map(e => e.op !== ' ');
  const aNo: number[] = [], bNo: number[] = [];
  let ai = 1, bi = 1;
  for (const e of edits) { aNo.push(ai); bNo.push(bi); if (e.op !== '+') ai++; if (e.op !== '-') bi++; }
  let i = 0;
  while (i < edits.length) {
    if (!changed[i]) { i++; continue; }
    const start = Math.max(0, i - context);
    let end = i;
    for (;;) {
      while (end < edits.length && changed[end]) end++;
      let j = end;
      while (j < edits.length && !changed[j] && j - end < 2 * context) j++;
      if (j < edits.length && changed[j] && j - end < 2 * context) { end = j; continue; }
      break;
    }
    const stop = Math.min(edits.length, end + context);
    const slice = edits.slice(start, stop);
    const aLen = slice.filter(e => e.op !== '+').length;
    const bLen = slice.filter(e => e.op !== '-').length;
    out.push(`@@ -${aLen ? aNo[start] : aNo[start] - 1},${aLen} +${bLen ? bNo[start] : bNo[start] - 1},${bLen} @@`);
    for (const e of slice) {
      const noEol = !e.line.endsWith('\n');
      out.push(e.op + e.line.replace(/\r?\n$/, ''));
      if (noEol) out.push('\\ No newline at end of file');
    }
    i = stop;
  }
  return out;
}
