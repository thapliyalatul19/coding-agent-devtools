// ../codex-undo/src/prune.ts
var DEFAULT_STORE_BYTES = 1024 * 1024 * 1024;
var DEFAULT_KEEP = 300;
function enforceRetention(store, options = {}) {
  const keep = options.keep ?? DEFAULT_KEEP, maxBytes = options.maxBytes ?? DEFAULT_STORE_BYTES;
  if (!Number.isInteger(keep) || keep < 1 || !Number.isFinite(maxBytes) || maxBytes < 1) throw new Error("Retention needs keep >=1 and a positive byte budget.");
  return store.withLock(() => {
    const index = store.readIndex(), usage = store.diskUsage();
    if (index.length <= keep && usage.bytes <= maxBytes) return { removed: [], bytes: usage.bytes, withinBudget: true };
    const protectedIds = /* @__PURE__ */ new Set();
    if (index.length) protectedIds.add(index[index.length - 1].id);
    const redo = store.readTurns().filter((t) => t.restore).at(-1);
    if (redo) protectedIds.add(redo.snap);
    let estimated = usage.bytes, remaining = index.length;
    const removed = [];
    const removedIds = /* @__PURE__ */ new Set();
    for (const entry of index) {
      if (remaining <= keep && estimated <= maxBytes) break;
      if (protectedIds.has(entry.id)) continue;
      removed.push(entry.id);
      remaining--;
      removedIds.add(entry.id);
      estimated = store.projectedDiskUsage(removedIds).bytes;
    }
    if (removed.length) store.removeSnapshots(new Set(removed));
    const bytes = store.diskUsage().bytes;
    return { removed, bytes, withinBudget: bytes <= maxBytes && remaining <= keep };
  }, 1e4);
}

export {
  DEFAULT_STORE_BYTES,
  enforceRetention
};
