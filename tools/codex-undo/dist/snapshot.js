// Taking snapshots: only files whose size, time or mode changed are read and hashed again,
// and only new content is written to the store.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_LIMITS, scanTree } from './scan.js';
import { sha256 } from './store.js';
export function fingerprint(files) {
    const lines = Object.keys(files).sort().map(p => `${p}\0${files[p].h}\0${files[p].m.toString(8)}`);
    return sha256(lines.join('\n'));
}
export function compareFiles(from, to) {
    const c = { added: [], modified: [], deleted: [], modeOnly: [] };
    for (const [p, e] of Object.entries(to)) {
        const old = from[p];
        if (!old)
            c.added.push(p);
        else if (old.h !== e.h)
            c.modified.push(p);
        else if (old.m !== e.m)
            c.modeOnly.push(p);
    }
    for (const p of Object.keys(from))
        if (!to[p])
            c.deleted.push(p);
    for (const k of ['added', 'modified', 'deleted', 'modeOnly'])
        c[k].sort();
    return c;
}
export function countChanges(c) {
    return c.added.length + c.modified.length + c.deleted.length + c.modeOnly.length;
}
/**
 * Reads the working tree. Files whose size, mtime and mode match `prev` keep their old hash, unless
 * they changed within 2 seconds of `prev` being taken (a same-size edit could share the old mtime).
 * With `store`, new content is written as blobs.
 */
export function computeState(root, prev, limits, store, storeRoot = store?.root) {
    const scan = scanTree(root, limits, storeRoot);
    const files = {};
    const prevTime = prev ? Date.parse(prev.time) : 0;
    const skipped = [...scan.skipped];
    for (const [p, st] of scan.files) {
        const old = prev?.files[p];
        if (old && old.s === st.size && old.t === st.mtimeMs && old.m === st.mode && st.mtimeMs < prevTime - 2000
            && (!store || store.hasBlob(old.h))) {
            files[p] = { ...old };
            continue;
        }
        let buf;
        try {
            buf = readFileSync(join(root, p));
        }
        catch {
            skipped.push({ path: p, reason: 'unreadable' });
            continue;
        }
        const h = sha256(buf);
        if (store)
            store.putBlob(buf, h);
        files[p] = { h, s: buf.length, t: st.mtimeMs, m: st.mode };
    }
    return { files, skipped, fp: fingerprint(files), bytes: scan.totalBytes };
}
export function latestManifest(store) {
    const idx = store.readIndex();
    for (let i = idx.length - 1; i >= 0; i--) {
        if (store.hasManifest(idx[i].id))
            return store.readManifest(idx[i].id);
    }
    return undefined;
}
/** Takes a snapshot. Call inside store.withLock. Skips (dedupes) when nothing changed, unless forced. */
export function takeSnapshot(root, store, o) {
    store.init();
    const prev = latestManifest(store);
    const state = computeState(root, prev, o.limits ?? DEFAULT_LIMITS, store);
    const tooLarge = state.skipped.filter(s => s.reason === 'too-large').map(s => s.path).sort();
    const changes = compareFiles(prev?.files ?? {}, state.files);
    const sameSkipped = prev ? JSON.stringify(prev.skipped) === JSON.stringify(tooLarge) : false;
    if (prev && !o.force && countChanges(changes) === 0 && sameSkipped) {
        return { id: prev.id, created: false, changes, skipped: state.skipped };
    }
    const id = store.nextId();
    const time = new Date().toISOString();
    const m = {
        v: 1, id, time, label: o.label ?? '', source: o.source, kind: o.kind, session: o.session, turn: o.turn,
        fp: state.fp, files: state.files, skipped: tooLarge,
    };
    const entry = {
        id, time, label: m.label, source: o.source, kind: o.kind, session: o.session, turn: o.turn, fp: state.fp,
        files: Object.keys(state.files).length, bytes: state.bytes,
        added: changes.added.length, modified: changes.modified.length + changes.modeOnly.length, deleted: changes.deleted.length,
    };
    store.writeSnapshot(m, entry);
    return { id, created: true, changes, entry, skipped: state.skipped };
}
