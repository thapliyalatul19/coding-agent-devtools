import {
  diffLines,
  splitKeep
} from "./chunk-SSGDEVJO.js";

// src/hunks.ts
import { createHash } from "node:crypto";
function hunksFromEdits(edits) {
  const hunks = [];
  const seen = /* @__PURE__ */ new Map();
  let a = 0, b = 0, i = 0;
  while (i < edits.length) {
    if (edits[i].op === " ") {
      a++;
      b++;
      i++;
      continue;
    }
    const aStart = a, bStart = b;
    const removed = [], added = [];
    while (i < edits.length && edits[i].op !== " ") {
      if (edits[i].op === "-") {
        removed.push(edits[i].line);
        a++;
      } else {
        added.push(edits[i].line);
        b++;
      }
      i++;
    }
    const key = createHash("sha256").update(removed.join("") + "\0" + added.join("")).digest("hex").slice(0, 16);
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    hunks.push({ index: hunks.length, id: `${key}-${n}`, aStart, aLen: removed.length, bStart, bLen: added.length, removed, added });
  }
  return hunks;
}
function computeHunks(baseText, curText, maxCost) {
  const edits = diffLines(splitKeep(baseText), splitKeep(curText), maxCost);
  return edits ? hunksFromEdits(edits) : null;
}
function findHunk(hunks, id) {
  return hunks.find((h) => h.id === id);
}
function keepHunk(baseText, h) {
  const lines = splitKeep(baseText);
  return [...lines.slice(0, h.aStart), ...h.added, ...lines.slice(h.aStart + h.aLen)].join("");
}
function undoHunkEdit(curText, h) {
  const lines = splitKeep(curText);
  let start = 0;
  for (let i = 0; i < h.bStart && i < lines.length; i++) start += lines[i].length;
  let end = start;
  for (let i = h.bStart; i < h.bStart + h.bLen && i < lines.length; i++) end += lines[i].length;
  return { start, end, text: h.removed.join("") };
}
function applyEdit(text, e) {
  return text.slice(0, e.start) + e.text + text.slice(e.end);
}
function hunkLine(h, lineCount) {
  return Math.max(0, Math.min(h.bStart, Math.max(0, lineCount - 1)));
}
function hunkStat(h) {
  return `+${h.bLen} -${h.aLen}`;
}
function lineStat(baseText, curText) {
  const hunks = computeHunks(baseText, curText);
  if (!hunks) return null;
  return hunks.reduce((s, h) => ({ added: s.added + h.bLen, removed: s.removed + h.aLen }), { added: 0, removed: 0 });
}
function unifiedDiff(baseText, curText, oldName, newName, context = 3) {
  const a = splitKeep(baseText), b = splitKeep(curText);
  const edits = diffLines(a, b);
  if (!edits) return null;
  const out = [`--- ${oldName}`, `+++ ${newName}`];
  const changed = edits.map((e) => e.op !== " ");
  const aNo = [], bNo = [];
  let ai = 1, bi = 1;
  for (const e of edits) {
    aNo.push(ai);
    bNo.push(bi);
    if (e.op !== "+") ai++;
    if (e.op !== "-") bi++;
  }
  let i = 0;
  while (i < edits.length) {
    if (!changed[i]) {
      i++;
      continue;
    }
    const start = Math.max(0, i - context);
    let end = i;
    for (; ; ) {
      while (end < edits.length && changed[end]) end++;
      let j = end;
      while (j < edits.length && !changed[j] && j - end < 2 * context) j++;
      if (j < edits.length && changed[j] && j - end < 2 * context) {
        end = j;
        continue;
      }
      break;
    }
    const stop = Math.min(edits.length, end + context);
    const slice = edits.slice(start, stop);
    const aLen = slice.filter((e) => e.op !== "+").length;
    const bLen = slice.filter((e) => e.op !== "-").length;
    out.push(`@@ -${aLen ? aNo[start] : aNo[start] - 1},${aLen} +${bLen ? bNo[start] : bNo[start] - 1},${bLen} @@`);
    for (const e of slice) {
      const noEol = !e.line.endsWith("\n");
      out.push(e.op + e.line.replace(/\r?\n$/, ""));
      if (noEol) out.push("\\ No newline at end of file");
    }
    i = stop;
  }
  return out;
}

export {
  hunksFromEdits,
  computeHunks,
  findHunk,
  keepHunk,
  undoHunkEdit,
  applyEdit,
  hunkLine,
  hunkStat,
  lineStat,
  unifiedDiff
};
