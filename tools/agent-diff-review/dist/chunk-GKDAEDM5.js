import {
  assertLegacyIgnoreSafe
} from "./chunk-ZWS3H3M5.js";
import {
  computeState,
  takeSnapshot
} from "./chunk-4QJIF4C7.js";
import {
  DEFAULT_LIMITS
} from "./chunk-GLARKLOL.js";
import {
  sha256
} from "./chunk-EYEKMRHZ.js";

// src/baseline.ts
function computeState2(root, prev, limits, store) {
  assertLegacyIgnoreSafe(root);
  const canonical = prev ? { ...prev, kind: prev.kind === "prompt" ? "turn" : "manual" } : void 0;
  return computeState(root, canonical, limits, store?.core, store?.root);
}
function latestManifest(store) {
  const e = store.readIndex().at(-1);
  return e ? store.readManifest(e.id) : void 0;
}
function takeBaseline(root, store, o) {
  assertLegacyIgnoreSafe(root);
  const r = takeSnapshot(root, store.core, { ...o, kind: o.kind === "prompt" ? "turn" : "manual", force: true });
  if (o.kind === "prompt") store.core.addTurn({ time: (/* @__PURE__ */ new Date()).toISOString(), source: o.source, session: o.session, turn: o.turn, label: o.label, snap: r.id });
  return store.readIndex().find((e) => e.id === r.id);
}
function chooseBaseline(list, mode = "unreviewed", pinned, reviewed = 0) {
  if (!list.length) return void 0;
  if (pinned !== void 0) {
    const p = list.find((b) => b.id === pinned);
    if (p) return p;
  }
  const sorted = [...list].sort((a, b) => a.id - b.id);
  const newest = sorted[sorted.length - 1];
  switch (mode) {
    case "oldest":
      return sorted[0];
    case "latestManual":
      return [...sorted].reverse().find((b) => b.kind === "manual") ?? newest;
    case "unreviewed":
      if (reviewed > 0) return sorted.find((b) => b.id >= reviewed) ?? newest;
      return chooseBaseline(sorted, "sessionStart");
    case "sessionStart": {
      if (!newest.session) return newest;
      let first = newest;
      for (let i = sorted.length - 1; i >= 0; i--) {
        if (sorted[i].session !== newest.session) break;
        first = sorted[i];
      }
      return first;
    }
    default:
      return newest;
  }
}
function effectiveFiles(m, kept) {
  const out = {};
  for (const [p, e] of Object.entries(m.files)) out[p] = e.h;
  for (const [p, k] of Object.entries(kept ?? {})) {
    if ("deleted" in k) delete out[p];
    else out[p] = k.h;
  }
  return out;
}
function compareHashes(base, cur, tooLargeNow = /* @__PURE__ */ new Set(), tooLargeBase = /* @__PURE__ */ new Set()) {
  const out = [];
  for (const [p, h] of Object.entries(cur)) {
    if (!(p in base)) out.push(tooLargeBase.has(p) ? { path: p, status: "modified", tooLarge: true } : { path: p, status: "added" });
    else if (base[p] !== h) out.push({ path: p, status: "modified" });
  }
  for (const p of Object.keys(base)) {
    if (p in cur) continue;
    if (tooLargeNow.has(p)) out.push({ path: p, status: "modified", tooLarge: true });
    else out.push({ path: p, status: "deleted" });
  }
  for (const p of tooLargeNow) if (!(p in base) && !tooLargeBase.has(p)) out.push({ path: p, status: "added", tooLarge: true });
  return out.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}
function changesSince(root, store, id, limits = DEFAULT_LIMITS) {
  assertLegacyIgnoreSafe(root);
  const m = store.readManifest(id);
  const base = effectiveFiles(m, store.readKept()[String(id)]);
  const canonical = { ...m, kind: m.kind === "prompt" ? "turn" : "manual" };
  const state = computeState(root, canonical, limits, void 0, store.root);
  const current = {};
  for (const [p, e] of Object.entries(state.files)) current[p] = e.h;
  const tooLargeNow = new Set(state.skipped.filter((s) => s.reason === "too-large").map((s) => s.path));
  const changes = compareHashes(base, current, tooLargeNow, new Set(m.skipped));
  const baseline = store.readIndex().find((b) => b.id === id) ?? { id, time: m.time, label: m.label, source: m.source, kind: m.kind, session: m.session, turn: m.turn, files: Object.keys(m.files).length };
  return { baseline, changes, current, base };
}
function baselineContent(store, id, path) {
  const m = store.readManifest(id);
  const accepted = store.readKept()[String(id)]?.[path];
  if (accepted && "h" in accepted && accepted.content !== void 0) {
    const b = Buffer.from(accepted.content, "base64");
    if (sha256(b) !== accepted.h) throw new Error("stored kept content is damaged");
    return b;
  }
  const h = effectiveFiles(m, store.readKept()[String(id)])[path];
  return h === void 0 ? void 0 : store.getBlob(h);
}
function keepContent(store, id, path, content) {
  store.withLock(() => {
    const kept = store.readKept();
    const per = kept[String(id)] ?? (kept[String(id)] = {});
    per[path] = content === void 0 ? { deleted: true } : { h: sha256(content), content: content.toString("base64") };
    store.writeKept(kept);
  });
}
function resetKept(store, id) {
  store.withLock(() => {
    const kept = store.readKept();
    delete kept[String(id)];
    store.writeKept(kept);
  });
}
function markReviewedIfClean(root, store, o) {
  if (o.mode !== "unreviewed" || o.pinned !== void 0 || o.changes > 0) return void 0;
  const kept = store.readKept()[String(o.id)];
  if (!kept || !Object.keys(kept).length) {
    if (store.readReviewed() === o.id) return void 0;
    store.withLock(() => store.writeReviewed(o.id));
    return o.id;
  }
  const b = store.withLock(() => {
    const nb = takeBaseline(root, store, { source: "review", kind: "manual", label: "review finished", limits: o.limits });
    store.writeReviewed(nb.id);
    return nb;
  }, 1e4);
  return b.id;
}
function pruneBaselines(store, keep) {
  const idx = store.readIndex();
  if (idx.length <= keep) return [];
  const reviewed = store.readReviewed();
  const redo = store.core.readTurns().filter((t) => t.restore).at(-1)?.snap;
  const ids = idx.slice(0, idx.length - Math.max(1, keep)).map((b) => b.id).filter((id) => id !== reviewed && id !== redo);
  if (!ids.length) return [];
  store.withLock(() => store.removeBaselines(new Set(ids)), 1e4);
  return ids;
}

export {
  computeState2 as computeState,
  latestManifest,
  takeBaseline,
  chooseBaseline,
  effectiveFiles,
  compareHashes,
  changesSince,
  baselineContent,
  keepContent,
  resetKept,
  markReviewedIfClean,
  pruneBaselines
};
