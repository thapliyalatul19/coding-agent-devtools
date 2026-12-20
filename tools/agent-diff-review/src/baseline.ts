// Taking baselines, choosing which one to review against, and listing what changed since it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertLegacyIgnoreSafe, DEFAULT_LIMITS, type Limits, type Skipped } from './scan.js';
import { sha256, Store, type Baseline, type FileEntry, type KeptEntry, type Kind, type Manifest, type Source } from './store.js';

import { computeState as snapshotState, takeSnapshot } from '../../codex-undo/src/snapshot.js';

export interface State { files:Record<string,FileEntry>; skipped:Skipped[] }
export function computeState(root:string,prev:Manifest|undefined,limits:Limits,store?:Store):State {
  assertLegacyIgnoreSafe(root);
  const canonical=prev?{...prev,kind:prev.kind==='prompt'?'turn' as const:'manual' as const}:undefined;
  return snapshotState(root,canonical,limits,store?.core,store?.root);
}
export function latestManifest(store:Store):Manifest|undefined { const e=store.readIndex().at(-1);return e?store.readManifest(e.id):undefined; }
export interface BaselineOptions {label?:string;source:Source;kind:Kind;session?:string;turn?:string;limits?:Limits}
/** Capture through the sole canonical snapshot implementation, under its lock. */
export function takeBaseline(root:string,store:Store,o:BaselineOptions):Baseline {
  assertLegacyIgnoreSafe(root);
  const r=takeSnapshot(root,store.core,{...o,kind:o.kind==='prompt'?'turn':'manual',force:true});
  if(o.kind==='prompt') store.core.addTurn({time:new Date().toISOString(),source:o.source,session:o.session,turn:o.turn,label:o.label,snap:r.id});
  return store.readIndex().find(e=>e.id===r.id)!;
}

export type BaselineMode = 'unreviewed' | 'latestPrompt' | 'sessionStart' | 'latestManual' | 'oldest';

/**
 * Which baseline to review against.
 * unreviewed (default): the baseline saved when you last finished a review (every change kept or
 *   undone), so changes from several prompts add up until you review them, as in Copilot Edits.
 *   Before the first finished review: the start of the newest agent session.
 * latestPrompt: the newest baseline. sessionStart: the first baseline of the newest baseline's agent
 * session. latestManual: the newest one started by hand (else the newest). oldest: the oldest one kept.
 * `pinned` (an id the user picked) wins while it still exists.
 */
export function chooseBaseline(list: Baseline[], mode: BaselineMode = 'unreviewed', pinned?: number, reviewed = 0): Baseline | undefined {
  if (!list.length) return undefined;
  if (pinned !== undefined) {
    const p = list.find(b => b.id === pinned);
    if (p) return p;
  }
  const sorted = [...list].sort((a, b) => a.id - b.id);
  const newest = sorted[sorted.length - 1];
  switch (mode) {
    case 'oldest': return sorted[0];
    case 'latestManual': return [...sorted].reverse().find(b => b.kind === 'manual') ?? newest;
    case 'unreviewed':
      if (reviewed > 0) return sorted.find(b => b.id >= reviewed) ?? newest;
      return chooseBaseline(sorted, 'sessionStart');
    case 'sessionStart': {
      if (!newest.session) return newest;
      let first = newest;
      for (let i = sorted.length - 1; i >= 0; i--) {
        if (sorted[i].session !== newest.session) break;
        first = sorted[i];
      }
      return first;
    }
    default: return newest;
  }
}

/** The baseline's files with the user's kept hunks and files applied. Values are content hashes. */
export function effectiveFiles(m: Manifest, kept: Record<string, KeptEntry> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [p, e] of Object.entries(m.files)) out[p] = e.h;
  for (const [p, k] of Object.entries(kept ?? {})) {
    if ('deleted' in k) delete out[p]; else out[p] = k.h;
  }
  return out;
}

export type ChangeStatus = 'added' | 'modified' | 'deleted';
export interface FileChange {
  path: string;
  status: ChangeStatus;
  /** Over the size limit: shown, but cannot be diffed or kept/undone hunk by hunk. */
  tooLarge?: boolean;
}

export interface ChangeSet {
  baseline: Baseline;
  changes: FileChange[];
  /** Current content hashes (for paths that exist and were read). */
  current: Record<string, string>;
  /** Effective baseline hashes. */
  base: Record<string, string>;
}

/** Compares two path->hash maps. Paths in `tooLargeNow` exist but were not read. */
export function compareHashes(base: Record<string, string>, cur: Record<string, string>, tooLargeNow: Set<string> = new Set(), tooLargeBase: Set<string> = new Set()): FileChange[] {
  const out: FileChange[] = [];
  for (const [p, h] of Object.entries(cur)) {
    if (!(p in base)) out.push(tooLargeBase.has(p) ? { path: p, status: 'modified', tooLarge: true } : { path: p, status: 'added' });
    else if (base[p] !== h) out.push({ path: p, status: 'modified' });
  }
  for (const p of Object.keys(base)) {
    if (p in cur) continue;
    if (tooLargeNow.has(p)) out.push({ path: p, status: 'modified', tooLarge: true });
    else out.push({ path: p, status: 'deleted' });
  }
  for (const p of tooLargeNow) if (!(p in base) && !tooLargeBase.has(p)) out.push({ path: p, status: 'added', tooLarge: true });
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** Everything that changed since baseline `id` (with kept entries applied). Reads, never writes. */
export function changesSince(root: string, store: Store, id: number, limits: Limits = DEFAULT_LIMITS): ChangeSet {
  assertLegacyIgnoreSafe(root);
  const m = store.readManifest(id);
  const base = effectiveFiles(m, store.readKept()[String(id)]);
  const canonical={...m,kind:m.kind==='prompt'?'turn' as const:'manual' as const};
  const state = snapshotState(root, canonical, limits, undefined, store.root);
  const current: Record<string, string> = {};
  for (const [p, e] of Object.entries(state.files)) current[p] = e.h;
  const tooLargeNow = new Set(state.skipped.filter(s => s.reason === 'too-large').map(s => s.path));
  const changes = compareHashes(base, current, tooLargeNow, new Set(m.skipped));
  const baseline = store.readIndex().find(b => b.id === id) ?? { id, time: m.time, label: m.label, source: m.source, kind: m.kind, session: m.session, turn: m.turn, files: Object.keys(m.files).length };
  return { baseline, changes, current, base };
}

/** The baseline copy of one file (kept hunks applied), or undefined if the file did not exist then. */
export function baselineContent(store: Store, id: number, path: string): Buffer | undefined {
  const m = store.readManifest(id);
  const accepted=store.readKept()[String(id)]?.[path];
  if(accepted && 'h' in accepted && accepted.content!==undefined) {
    const b=Buffer.from(accepted.content,'base64');
    if(sha256(b)!==accepted.h)throw new Error('stored kept content is damaged');
    return b;
  }
  const h = effectiveFiles(m, store.readKept()[String(id)])[path];
  return h === undefined ? undefined : store.getBlob(h);
}

/** Records that `path` in baseline `id` should now read as `content` (undefined: the file is absent). */
export function keepContent(store: Store, id: number, path: string, content: Buffer | undefined): void {
  store.withLock(() => {
    const kept = store.readKept();
    const per = kept[String(id)] ?? (kept[String(id)] = {});
    per[path] = content === undefined ? { deleted: true } : { h: sha256(content), content: content.toString('base64') };
    store.writeKept(kept);
  });
}

/** Forgets every kept entry for baseline `id` (the review starts over). */
export function resetKept(store: Store, id: number): void {
  store.withLock(() => {
    const kept = store.readKept();
    delete kept[String(id)];
    store.writeKept(kept);
  });
}

/**
 * After a refresh in 'unreviewed' mode: when nothing is left to review against baseline `id`, remember
 * the reviewed state so the next prompts' changes start a new review. If kept hunks or files make the
 * reviewed state differ from the saved baseline, a new baseline of the current files is saved for it.
 * Returns the id now marked as reviewed, or undefined when nothing was written.
 */
export function markReviewedIfClean(root: string, store: Store, o: { mode: BaselineMode; pinned?: number; changes: number; id: number; limits?: Limits }): number | undefined {
  if (o.mode !== 'unreviewed' || o.pinned !== undefined || o.changes > 0) return undefined;
  const kept = store.readKept()[String(o.id)];
  if (!kept || !Object.keys(kept).length) {
    if (store.readReviewed() === o.id) return undefined;
    store.withLock(() => store.writeReviewed(o.id));
    return o.id;
  }
  const b = store.withLock(() => {
    const nb = takeBaseline(root, store, { source: 'review', kind: 'manual', label: 'review finished', limits: o.limits });
    store.writeReviewed(nb.id);
    return nb;
  }, 10_000);
  return b.id;
}

/** Deletes all but the newest `keep` baselines (never the reviewed one). */
export function pruneBaselines(store: Store, keep: number): number[] {
  const idx = store.readIndex();
  if (idx.length <= keep) return [];
  const reviewed = store.readReviewed();
  const redo = store.core.readTurns().filter(t => t.restore).at(-1)?.snap;
  const ids = idx.slice(0, idx.length - Math.max(1, keep)).map(b => b.id).filter(id => id !== reviewed && id !== redo);
  if (!ids.length) return [];
  store.withLock(() => store.removeBaselines(new Set(ids)), 10_000);
  return ids;
}
