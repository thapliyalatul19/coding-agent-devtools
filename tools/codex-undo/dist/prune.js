export const DEFAULT_STORE_BYTES = 1024 * 1024 * 1024;
export const DEFAULT_KEEP = 300;
/** Automatic retention preserves the newest snapshot and last redo safety point. */
export function enforceRetention(store, options = {}) {
    const keep = options.keep ?? DEFAULT_KEEP, maxBytes = options.maxBytes ?? DEFAULT_STORE_BYTES;
    if (!Number.isInteger(keep) || keep < 1 || !Number.isFinite(maxBytes) || maxBytes < 1)
        throw new Error('Retention needs keep >=1 and a positive byte budget.');
    return store.withLock(() => {
        const index = store.readIndex(), usage = store.diskUsage();
        if (index.length <= keep && usage.bytes <= maxBytes)
            return { removed: [], bytes: usage.bytes, withinBudget: true };
        const protectedIds = new Set();
        if (index.length)
            protectedIds.add(index[index.length - 1].id);
        const redo = store.readTurns().filter(t => t.restore).at(-1);
        if (redo)
            protectedIds.add(redo.snap);
        let estimated = usage.bytes, remaining = index.length;
        const removed = [];
        const removedIds = new Set();
        for (const entry of index) {
            if (remaining <= keep && estimated <= maxBytes)
                break;
            if (protectedIds.has(entry.id))
                continue;
            removed.push(entry.id);
            remaining--;
            removedIds.add(entry.id);
            // removeSnapshots also rewrites index/turn/note logs, so project that exact
            // post-removal footprint instead of retaining metadata in the estimate.
            estimated = store.projectedDiskUsage(removedIds).bytes;
        }
        if (removed.length)
            store.removeSnapshots(new Set(removed));
        const bytes = store.diskUsage().bytes;
        return { removed, bytes, withinBudget: bytes <= maxBytes && remaining <= keep };
    }, 10_000);
}
/** Parses "7d", "12h", "30m", "2w" or a plain number of days. */
export function parseAge(s) {
    const m = /^(\d+(?:\.\d+)?)\s*([smhdw]?)$/i.exec(s.trim());
    if (!m)
        return undefined;
    const unit = { s: 1e3, m: 60e3, h: 3600e3, d: 86400e3, w: 7 * 86400e3, '': 86400e3 }[m[2].toLowerCase()];
    return Number(m[1]) * unit;
}
export function pruneStore(store, o) {
    const idx = store.readIndex();
    const now = o.now ?? Date.now();
    const remove = new Set();
    if (o.keep !== undefined && idx.length > o.keep)
        for (const e of idx.slice(0, idx.length - Math.max(0, o.keep)))
            remove.add(e.id);
    if (o.olderThanMs !== undefined)
        for (const e of idx)
            if (now - Date.parse(e.time) > o.olderThanMs)
                remove.add(e.id);
    // The newest snapshot always stays: it is the base for the next one.
    if (idx.length)
        remove.delete(idx[idx.length - 1].id);
    const ids = [...remove].sort((a, b) => a - b);
    if (o.dryRun || ids.length === 0)
        return { remove: ids, kept: idx.length - ids.length, blobs: 0, bytes: 0 };
    const r = store.withLock(() => store.removeSnapshots(new Set(ids)), 10_000);
    return { remove: ids, kept: idx.length - ids.length, blobs: r.blobs, bytes: r.bytes };
}
