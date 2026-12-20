// Planning and applying a restore. A restore never follows symlinks, never writes outside the
// project folder, and never touches files that are gitignored now.
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, realpathSync, renameSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { computeState, takeSnapshot, latestManifest, type State } from './snapshot.js';
import { DEFAULT_LIMITS, type Limits } from './scan.js';
import type { Manifest, Store, IndexEntry, TurnMarker } from './store.js';

export type OpKind = 'restore' | 'recreate' | 'remove' | 'chmod';

export interface Op {
  op: OpKind;
  path: string;
  /** For restore/recreate/chmod: the target mode. */
  mode?: number;
}

export interface Plan {
  target: number;
  ops: Op[];
  /** Paths left alone, with the reason. */
  blocked: { path: string; reason: string }[];
}

function isInside(root: string, p: string): boolean {
  const r = resolve(root);
  const x = resolve(p);
  return x === r || x.startsWith(r.endsWith(sep) ? r : r + sep);
}

/** Is any part of the path below root a symlink (or not inside root once resolved)? */
function unsafePath(root: string, rel: string): string | undefined {
  if (rel.split('/').some(s => s === '..' || s === '' || s === '.')) return 'unsafe path';
  const abs = join(root, ...rel.split('/'));
  if (!isInside(root, abs)) return 'outside the project';
  let cur = resolve(root);
  for (const part of rel.split('/')) {
    cur = join(cur, part);
    let st;
    try { st = lstatSync(cur); } catch { return undefined; } // the rest does not exist yet
    if (st.isSymbolicLink()) return 'a symlink is in the way';
  }
  try {
    const realRoot = realpathSync(root);
    const parent = dirname(abs);
    if (existsSync(parent) && !isInside(realRoot, realpathSync(parent))) return 'outside the project';
  } catch { /* ignore */ }
  return undefined;
}

export function planRestore(root: string, current: State, target: Manifest, ignoredNow: (p: string) => boolean): Plan {
  const ops: Op[] = [];
  const blocked: Plan['blocked'] = [];
  const keep = new Set(target.skipped);
  for (const [p, e] of Object.entries(target.files)) {
    const cur = current.files[p];
    if (!cur) {
      if (ignoredNow(p)) { blocked.push({ path: p, reason: 'gitignored now' }); continue; }
      if (current.skipped.some(s => s.path === p)) { blocked.push({ path: p, reason: 'skipped now (symlink, too large or unreadable)' }); continue; }
      ops.push({ op: 'recreate', path: p, mode: e.m });
    } else if (cur.h !== e.h) ops.push({ op: 'restore', path: p, mode: e.m });
    else if (cur.m !== e.m) ops.push({ op: 'chmod', path: p, mode: e.m });
  }
  for (const p of Object.keys(current.files)) {
    if (!target.files[p] && !keep.has(p)) ops.push({ op: 'remove', path: p });
  }
  const order: Record<OpKind, number> = { remove: 0, restore: 1, recreate: 2, chmod: 3 };
  ops.sort((a, b) => order[a.op] - order[b.op] || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  for (const op of ops) {
    const why = unsafePath(root, op.path);
    if (why) blocked.push({ path: op.path, reason: why });
  }
  const bad = new Set(blocked.map(b => b.path));
  return { target: target.id, ops: ops.filter(o => !bad.has(o.path)), blocked };
}

function removeEmptyParents(root: string, rel: string, keepDirs: Set<string>): void {
  const parts = rel.split('/');
  for (let i = parts.length - 1; i > 0; i--) {
    const d = parts.slice(0, i).join('/');
    if (keepDirs.has(d)) return;
    const abs = join(root, ...d.split('/'));
    try {
      if (readdirSync(abs).length) return;
      rmdirSync(abs);
    } catch { return; }
  }
}

export interface ApplyResult {
  safetyId: number;
  done: Op[];
  failed: { op: Op; error: string }[];
}

/** Applies a plan: first a safety snapshot (so the restore can be undone), then the file changes. */
export function applyPlan(root: string, store: Store, plan: Plan, target: Manifest, limits: Limits, label: string): ApplyResult {
  const safety = takeSnapshot(root, store, { source: 'safety', kind: 'safety', label, force: true, limits });
  store.addTurn({ time: new Date().toISOString(), source: 'codex-undo', restore: true, target: target.id, snap: safety.id, label });
  const done: Op[] = [];
  const failed: ApplyResult['failed'] = [];
  const keepDirs = new Set<string>();
  for (const p of Object.keys(target.files)) {
    const parts = p.split('/');
    for (let i = 1; i < parts.length; i++) keepDirs.add(parts.slice(0, i).join('/'));
  }
  const chmodOk = process.platform !== 'win32';
  for (const op of plan.ops) {
    const abs = join(root, ...op.path.split('/'));
    try {
      if (op.op === 'remove') {
        rmSync(abs, { force: true });
        removeEmptyParents(root, op.path, keepDirs);
      } else if (op.op === 'chmod') {
        if (chmodOk) chmodSync(abs, op.mode!);
      } else {
        const e = target.files[op.path];
        const buf = store.getBlob(e.h);
        // A folder may stand where the file was; it is replaced only if empty.
        if (existsSync(abs) && lstatSync(abs).isDirectory()) {
          if (readdirSync(abs).length) throw new Error('a folder with other files is in the way');
          rmdirSync(abs);
        }
        mkdirSync(dirname(abs), { recursive: true });
        const tmp = `${abs}.codex-undo-${randomBytes(4).toString('hex')}.tmp`;
        writeFileSync(tmp, buf, { mode: e.m });
        if (chmodOk) chmodSync(tmp, e.m);
        renameSync(tmp, abs);
      }
      done.push(op);
    } catch (err) {
      failed.push({ op, error: err instanceof Error ? err.message : String(err) });
    }
  }
  return { safetyId: safety.id, done, failed };
}

export interface RestorePoint {
  id: number;
  time: string;
  label: string;
  source: string;
  kind: string;
}

/**
 * Restore points for `undo`, newest first: the state at the start of each agent turn (from turn markers).
 * Points with the same content as a newer one, or as the working tree now, are dropped, so `undo 1`
 * always changes something. Without turn markers, every non-safety snapshot is a point.
 * Restore records rewind the list: after an undo to a turn, later turns are out of the list (so the
 * next undo goes further back); after a redo, the list is as it was before the undo.
 */
export function undoPoints(store: Store, currentFp: string): { points: RestorePoint[]; byTurn: boolean } {
  const idx = store.readIndex();
  const byId = new Map<number, IndexEntry>(idx.map(e => [e.id, e]));
  const records: TurnMarker[] = store.readTurns().filter(t => byId.has(t.snap));
  const restores = records.filter(t => t.restore);
  const turns = records.filter(t => !t.restore);
  const byTurn = turns.length > 0;
  type Ev = { point?: RestorePoint; restore?: TurnMarker };
  let events: Ev[];
  if (byTurn) {
    events = records.map(t => {
      if (t.restore) return { restore: t };
      const e = byId.get(t.snap)!;
      return { point: { id: e.id, time: t.time, label: t.label || e.label, source: t.source, kind: 'turn' } };
    });
  } else {
    const seq: { order: number; ev: Ev }[] = idx.filter(e => e.kind !== 'safety')
      .map(e => ({ order: e.id, ev: { point: { id: e.id, time: e.time, label: e.label, source: e.source, kind: e.kind } } }));
    for (const r of restores) seq.push({ order: r.snap - 0.5, ev: { restore: r } });
    events = seq.sort((a, b) => a.order - b.order).map(x => x.ev);
  }
  let list: RestorePoint[] = [];
  const listAt = new Map<number, RestorePoint[]>();
  for (const ev of events) {
    if (ev.point) {
      list = [...list, ev.point];
      listAt.set(ev.point.id, list);
    } else if (ev.restore) {
      listAt.set(ev.restore.snap, list);
      const t = ev.restore.target ?? Infinity;
      list = listAt.get(t) ?? list.filter(p => p.id <= t);
    }
  }
  const seen = new Set<string>([currentFp]);
  const points: RestorePoint[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const fp = byId.get(list[i].id)!.fp;
    if (seen.has(fp)) continue;
    seen.add(fp);
    points.push(list[i]);
  }
  return { points, byTurn };
}

export function currentState(root: string, store: Store, limits: Limits = DEFAULT_LIMITS): State {
  return computeState(root, store.exists() ? latestManifest(store) : undefined, limits, undefined, store.root);
}
