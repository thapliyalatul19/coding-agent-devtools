// src/model.ts
import { isAbsolute, relative, resolve, sep } from "node:path";
var SCHEME = "agent-diff-review";
function encodeBaselineQuery(root, id) {
  return new URLSearchParams({ root, b: String(id) }).toString();
}
function decodeBaselineQuery(query) {
  const q = new URLSearchParams(query);
  const root = q.get("root");
  const b = q.get("b");
  if (!root || !b) return void 0;
  if (b === "empty") return { root, id: "empty" };
  const id = Number(b);
  return Number.isInteger(id) && id > 0 ? { root, id } : void 0;
}
function relPath(root, abs) {
  const r = relative(resolve(root), resolve(abs));
  if (!r || r.startsWith("..") || isAbsolute(r)) return void 0;
  return r.split(sep).join("/");
}
function decodeText(buf) {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const bom = b.length >= 3 && b[0] === 239 && b[1] === 187 && b[2] === 191;
  const body = bom ? b.subarray(3) : b;
  const text = body.toString("utf8");
  return { text, bom, utf8: Buffer.from(text, "utf8").equals(body) };
}
function encodeText(text, bom) {
  const body = Buffer.from(text, "utf8");
  return bom ? Buffer.concat([Buffer.from([239, 187, 191]), body]) : body;
}
function planFileUndo(status, base, tooLarge = false) {
  if (tooLarge) return { action: "unavailable", reason: "the file is over the size limit, so no baseline copy was saved" };
  if (status === "added") return { action: "delete" };
  if (!base) return { action: "unavailable", reason: "the baseline copy is missing (it may have been pruned)" };
  return status === "deleted" ? { action: "create", content: base } : { action: "replace", content: base };
}
function statusBarText(count, hasBaseline) {
  if (!hasBaseline) return "$(diff) no agent baseline";
  return `$(diff) ${count} agent change${count === 1 ? "" : "s"}`;
}
function statusLetter(s) {
  return s === "added" ? "A" : s === "deleted" ? "D" : "M";
}
function changeDescription(path, status, stat, note) {
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  const parts = [statusLetter(status)];
  if (dir) parts.push(dir);
  if (note) parts.push(note);
  else if (stat) parts.push(`+${stat.added} -${stat.removed}`);
  return parts.join("  ");
}
function baselinePickLabel(b, now = Date.now()) {
  const t = Date.parse(b.time);
  const mins = Number.isNaN(t) ? 0 : Math.max(0, Math.round((now - t) / 6e4));
  const ago = mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
  return `#${b.id} ${ago} \xB7 ${b.source}${b.label ? " \xB7 " + b.label : ""}`;
}
export {
  SCHEME,
  baselinePickLabel,
  changeDescription,
  decodeBaselineQuery,
  decodeText,
  encodeBaselineQuery,
  encodeText,
  planFileUndo,
  relPath,
  statusBarText,
  statusLetter
};
