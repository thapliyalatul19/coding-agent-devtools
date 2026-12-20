// src/review.ts
import { randomBytes } from "node:crypto";
function sanitize(text, keepNewlines = true, trimStart = true) {
  let t = text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f\u0080-\u009f]/g, "");
  if (!keepNewlines) t = t.replace(/\s*\n\s*/g, " ");
  t = t.replace(/\t/g, "  ");
  return trimStart ? t.trim() : t.replace(/^\n+/, "").trimEnd();
}
function sortComments(list) {
  return [...list].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line);
}
function newComment(path, line, text, code, endLine, now = /* @__PURE__ */ new Date()) {
  const c = { id: randomBytes(6).toString("hex"), path, line: Math.max(1, Math.floor(line)), text: sanitize(text), time: now.toISOString() };
  if (endLine !== void 0 && endLine > c.line) c.endLine = Math.floor(endLine);
  if (code) c.code = code.split(/\r?\n/).slice(0, 3).map((l) => l.trimEnd()).join("\n");
  return c;
}
function location(c) {
  return c.endLine && c.endLine > c.line ? `${c.path}:${c.line}-${c.endLine}` : `${c.path}:${c.line}`;
}
var PROMPT_HEADER = "Please address these review comments:";
function buildReviewPrompt(comments, format = "multiLine") {
  const list = sortComments(comments).filter((c) => sanitize(c.text));
  if (!list.length) return "";
  if (format === "singleLine") {
    const items = list.map((c, i) => `(${i + 1}) ${location(c)} \u2014 ${sanitize(c.text, false)}`);
    return `${PROMPT_HEADER} ${items.join(" ")}`;
  }
  const lines = [PROMPT_HEADER, ""];
  list.forEach((c, i) => {
    const text = sanitize(c.text).split("\n");
    lines.push(`${i + 1}. ${location(c)} \u2014 ${text[0]}`);
    for (const more of text.slice(1)) lines.push(`   ${more}`);
    if (c.code) for (const code of sanitize(c.code, true, false).split("\n")) lines.push(`   > ${code}`);
  });
  return lines.join("\n");
}
function bracketedPaste(text) {
  return `\x1B[200~${text}\x1B[201~`;
}
function terminalText(comments, format) {
  if (format === "bracketedPaste") {
    const p = buildReviewPrompt(comments, "multiLine");
    return p ? bracketedPaste(p) : "";
  }
  return buildReviewPrompt(comments, "singleLine");
}
function rankTerminals(names, activeIndex = -1) {
  const score = (i) => (/claude|codex/i.test(names[i]) ? 2 : 0) + (i === activeIndex ? 1 : 0);
  return names.map((_, i) => i).sort((a, b) => score(b) - score(a) || a - b);
}
export {
  PROMPT_HEADER,
  bracketedPaste,
  buildReviewPrompt,
  location,
  newComment,
  rankTerminals,
  sanitize,
  sortComments,
  terminalText
};
