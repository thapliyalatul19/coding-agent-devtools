// Review comments and the prompt that sends them back to the agent.
import { randomBytes } from 'node:crypto';
import type { ReviewComment } from './store.js';

export type PromptFormat = 'multiLine' | 'singleLine';

/** Removes terminal control characters (ESC and friends) so a comment can't inject keystrokes. */
export function sanitize(text: string, keepNewlines = true, trimStart = true): string {
  // eslint-disable-next-line no-control-regex
  let t = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u0080-\u009f]/g, '');
  if (!keepNewlines) t = t.replace(/\s*\n\s*/g, ' ');
  t = t.replace(/\t/g, '  ');
  return trimStart ? t.trim() : t.replace(/^\n+/, '').trimEnd();
}

export function sortComments(list: ReviewComment[]): ReviewComment[] {
  return [...list].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line));
}

export function newComment(path: string, line: number, text: string, code?: string, endLine?: number, now = new Date()): ReviewComment {
  const c: ReviewComment = { id: randomBytes(6).toString('hex'), path, line: Math.max(1, Math.floor(line)), text: sanitize(text), time: now.toISOString() };
  if (endLine !== undefined && endLine > c.line) c.endLine = Math.floor(endLine);
  if (code) c.code = code.split(/\r?\n/).slice(0, 3).map(l => l.trimEnd()).join('\n');
  return c;
}

export function location(c: ReviewComment): string {
  return c.endLine && c.endLine > c.line ? `${c.path}:${c.line}-${c.endLine}` : `${c.path}:${c.line}`;
}

export const PROMPT_HEADER = 'Please address these review comments:';

/** Builds the prompt for the agent. Returns '' when there are no comments. */
export function buildReviewPrompt(comments: ReviewComment[], format: PromptFormat = 'multiLine'): string {
  const list = sortComments(comments).filter(c => sanitize(c.text));
  if (!list.length) return '';
  if (format === 'singleLine') {
    const items = list.map((c, i) => `(${i + 1}) ${location(c)} — ${sanitize(c.text, false)}`);
    return `${PROMPT_HEADER} ${items.join(' ')}`;
  }
  const lines = [PROMPT_HEADER, ''];
  list.forEach((c, i) => {
    const text = sanitize(c.text).split('\n');
    lines.push(`${i + 1}. ${location(c)} — ${text[0]}`);
    for (const more of text.slice(1)) lines.push(`   ${more}`);
    if (c.code) for (const code of sanitize(c.code, true, false).split('\n')) lines.push(`   > ${code}`);
  });
  return lines.join('\n');
}

/** Wraps text in bracketed-paste markers so a terminal app treats newlines as pasted text, not Enter. */
export function bracketedPaste(text: string): string {
  return `\u001b[200~${text}\u001b[201~`;
}

export type SendFormat = 'singleLine' | 'bracketedPaste';

/** The exact text to write into an agent's terminal (never ends with a newline; Enter is separate). */
export function terminalText(comments: ReviewComment[], format: SendFormat): string {
  if (format === 'bracketedPaste') {
    const p = buildReviewPrompt(comments, 'multiLine');
    return p ? bracketedPaste(p) : '';
  }
  return buildReviewPrompt(comments, 'singleLine');
}

/** Orders terminals for the picker: ones named like an agent (claude, codex) first, then the active one. */
export function rankTerminals(names: string[], activeIndex = -1): number[] {
  const score = (i: number): number => (/claude|codex/i.test(names[i]) ? 2 : 0) + (i === activeIndex ? 1 : 0);
  return names.map((_, i) => i).sort((a, b) => score(b) - score(a) || a - b);
}
