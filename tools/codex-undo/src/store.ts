// The snapshot store: content-addressed gzip blobs plus one JSON manifest per snapshot,
// under ~/.codex-undo/<hash of project path>/ (or $CODEX_UNDO_HOME, or --store).
import { createHash, randomBytes } from 'node:crypto';
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, rmdirSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

export type Source = 'codex' | 'claude-code' | 'manual' | 'safety' | string;
export type Kind = 'turn' | 'tool' | 'manual' | 'safety';

export interface FileEntry {
  /** sha256 of the content */
  h: string;
  s: number;
  t: number;
  m: number;
}

export interface Manifest {
  v: 1;
  id: number;
  time: string;
  label: string;
  source: Source;
  kind: Kind;
  session?: string;
  turn?: string;
  fp: string;
  files: Record<string, FileEntry>;
  /** Paths left out because they were too large; undo never deletes these. */
  skipped: string[];
}

export interface IndexEntry {
  id: number;
  time: string;
  label: string;
  source: Source;
  kind: Kind;
  session?: string;
  turn?: string;
  fp: string;
  files: number;
  bytes: number;
  added: number;
  modified: number;
  deleted: number;
}

export interface TurnMarker {
  time: string;
  source: Source;
  session?: string;
  turn?: string;
  label?: string;
  /** Snapshot holding the state at the start of this turn (for a restore record: the safety snapshot). */
  snap: number;
  /** Set on records written by undo/redo/restore: the files were put back to snapshot `target`. */
  restore?: boolean;
  target?: number;
}

export interface Note {
  time: string;
  snap: number;
  label: string;
}

export function defaultStoreRoot(): string {
  return process.env.CODEX_UNDO_HOME ? resolve(process.env.CODEX_UNDO_HOME) : join(homedir(), '.codex-undo');
}

export function projectKey(projectRoot: string): string {
  let p = resolve(projectRoot);
  if (process.platform === 'win32' || process.platform === 'darwin') p = p.toLowerCase();
  return createHash('sha256').update(p).digest('hex').slice(0, 16);
}

export function sha256(buf: Buffer | string): string {
  return createHash('sha256').update(buf).digest('hex');
}

function atomicWrite(path: string, data: Buffer | string): void {
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, path);
}

function sleepMs(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export class Store {
  readonly root: string;
  readonly dir: string;
  readonly blobs: string;
  readonly snaps: string;
  readonly indexFile: string;
  readonly turnsFile: string;
  readonly notesFile: string;
  readonly lockDir: string;

  constructor(readonly projectRoot: string, storeRoot = defaultStoreRoot()) {
    this.root = resolve(storeRoot);
    this.dir = join(this.root, projectKey(projectRoot));
    this.blobs = join(this.dir, 'blobs');
    this.snaps = join(this.dir, 'snapshots');
    this.indexFile = join(this.dir, 'index.jsonl');
    this.turnsFile = join(this.dir, 'turns.jsonl');
    this.notesFile = join(this.dir, 'notes.jsonl');
    this.lockDir = join(this.dir, 'lock');
  }

  exists(): boolean { return existsSync(this.indexFile); }

  init(): void {
    mkdirSync(this.blobs, { recursive: true });
    mkdirSync(this.snaps, { recursive: true });
    const pj = join(this.dir, 'project.json');
    if (!existsSync(pj)) atomicWrite(pj, JSON.stringify({ path: resolve(this.projectRoot), created: new Date().toISOString() }, null, 2) + '\n');
  }

  /** Runs fn while holding a lock folder; waits up to waitMs. Stale locks (over 60 s) are broken. */
  withLock<T>(fn: () => T, waitMs = 5000): T {
    this.init();
    const start = Date.now();
    for (;;) {
      try { mkdirSync(this.lockDir); break; } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        try {
          if (Date.now() - statSync(this.lockDir).mtimeMs > 60_000) { rmSync(this.lockDir, { recursive: true, force: true }); continue; }
        } catch { continue; }
        if (Date.now() - start > waitMs) throw new Error('the snapshot store is busy (another codex-undo is running)');
        sleepMs(50);
      }
    }
    try { return fn(); } finally { try { rmdirSync(this.lockDir); } catch { /* already gone */ } }
  }

  blobPath(hash: string): string { return join(this.blobs, hash.slice(0, 2), hash); }

  hasBlob(hash: string): boolean { return existsSync(this.blobPath(hash)); }

  putBlob(content: Buffer, hash = sha256(content)): string {
    const p = this.blobPath(hash);
    if (!existsSync(p)) {
      mkdirSync(join(this.blobs, hash.slice(0, 2)), { recursive: true });
      atomicWrite(p, gzipSync(content, { level: 6 }));
    }
    return hash;
  }

  getBlob(hash: string): Buffer {
    const buf = gunzipSync(readFileSync(this.blobPath(hash)));
    if (sha256(buf) !== hash) throw new Error(`stored copy ${hash.slice(0, 12)} is damaged`);
    return buf;
  }

  manifestPath(id: number): string { return join(this.snaps, `${String(id).padStart(6, '0')}.json`); }

  readManifest(id: number): Manifest {
    return JSON.parse(readFileSync(this.manifestPath(id), 'utf8')) as Manifest;
  }

  hasManifest(id: number): boolean { return existsSync(this.manifestPath(id)); }

  readIndex(): IndexEntry[] {
    if (!existsSync(this.indexFile)) return [];
    const out: IndexEntry[] = [];
    for (const line of readFileSync(this.indexFile, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { out.push(JSON.parse(line) as IndexEntry); } catch { /* skip a damaged line */ }
    }
    return out.sort((a, b) => a.id - b.id);
  }

  recordHookObservation(observation: { time: string; source: string }): void {
    this.init();
    atomicWrite(join(this.dir, 'hook-observation.json'), JSON.stringify(observation) + '\n');
  }

  readHookObservation(): { time: string; source: string } | undefined {
    try {
      const observation = JSON.parse(readFileSync(join(this.dir, 'hook-observation.json'), 'utf8'));
      if (typeof observation.source === 'string' && Number.isFinite(Date.parse(observation.time))) return observation;
    } catch { /* Older stores have no observation file. */ }
    return undefined;
  }

  readTurns(): TurnMarker[] {
    if (!existsSync(this.turnsFile)) return [];
    const out: TurnMarker[] = [];
    for (const line of readFileSync(this.turnsFile, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { out.push(JSON.parse(line) as TurnMarker); } catch { /* skip */ }
    }
    return out;
  }

  nextId(): number {
    const idx = this.readIndex();
    let max = idx.length ? idx[idx.length - 1].id : 0;
    if (existsSync(this.snaps)) {
      for (const f of readdirSync(this.snaps)) {
        const n = parseInt(f, 10);
        if (Number.isFinite(n) && n > max) max = n;
      }
    }
    return max + 1;
  }

  writeSnapshot(m: Manifest, entry: IndexEntry): void {
    atomicWrite(this.manifestPath(m.id), JSON.stringify(m));
    appendFileSync(this.indexFile, JSON.stringify(entry) + '\n');
  }

  addTurn(t: TurnMarker): void {
    this.init();
    appendFileSync(this.turnsFile, JSON.stringify(t) + '\n');
  }

  /** Records a tool call that changed nothing since snapshot `snap` (so list can show it). */
  addNote(n: Note): void {
    this.init();
    appendFileSync(this.notesFile, JSON.stringify(n) + '\n');
    // Unchanged hook calls can otherwise grow this log without new snapshots.
    const limit = 256 * 1024;
    if (statSync(this.notesFile).size > limit) {
      const recent: string[] = []; let bytes = 0;
      for (const line of readFileSync(this.notesFile, 'utf8').split('\n').filter(Boolean).reverse()) {
        const size = Buffer.byteLength(line + '\n');
        if (bytes + size > limit) break;
        recent.push(line); bytes += size;
      }
      atomicWrite(this.notesFile, recent.reverse().join('\n') + (recent.length ? '\n' : ''));
    }
  }

  readNotes(): Note[] {
    if (!existsSync(this.notesFile)) return [];
    const out: Note[] = [];
    for (const line of readFileSync(this.notesFile, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { out.push(JSON.parse(line) as Note); } catch { /* skip */ }
    }
    return out;
  }

  /** Deletes snapshots, rewrites the index and turn log, and removes blobs no snapshot uses. */
  removeSnapshots(ids: Set<number>): { snapshots: number; blobs: number; bytes: number } {
    const idx = this.readIndex();
    for (const id of ids) rmSync(this.manifestPath(id), { force: true });
    const keep = idx.filter(e => !ids.has(e.id));
    atomicWrite(this.indexFile, keep.map(e => JSON.stringify(e)).join('\n') + (keep.length ? '\n' : ''));
    const turns = this.readTurns().filter(t => !ids.has(t.snap));
    atomicWrite(this.turnsFile, turns.map(t => JSON.stringify(t)).join('\n') + (turns.length ? '\n' : ''));
    const notes = this.readNotes().filter(n => !ids.has(n.snap));
    atomicWrite(this.notesFile, notes.map(n => JSON.stringify(n)).join('\n') + (notes.length ? '\n' : ''));
    const gc = this.gcBlobs(keep.map(e => e.id));
    return { snapshots: ids.size, ...gc };
  }

  gcBlobs(liveIds: number[]): { blobs: number; bytes: number } {
    const live = new Set<string>();
    for (const id of liveIds) {
      if (!this.hasManifest(id)) continue;
      for (const f of Object.values(this.readManifest(id).files)) live.add(f.h);
    }
    let blobs = 0, bytes = 0;
    if (!existsSync(this.blobs)) return { blobs, bytes };
    for (const sub of readdirSync(this.blobs)) {
      const d = join(this.blobs, sub);
      for (const f of readdirSync(d)) {
        if (f.endsWith('.tmp') || !live.has(f)) {
          const p = join(d, f);
          try { bytes += statSync(p).size; rmSync(p, { force: true }); blobs++; } catch { /* ignore */ }
        }
      }
      try { rmdirSync(d); } catch { /* not empty */ }
    }
    return { blobs, bytes };
  }

  /** Bytes used by this project's store. */
  diskUsage(): { bytes: number; blobs: number } {
    let bytes = 0, blobs = 0;
    const walk = (d: string, countBlobs: boolean): void => {
      if (!existsSync(d)) return;
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p, countBlobs);
        else { try { bytes += statSync(p).size; if (countBlobs) blobs++; } catch { /* ignore */ } }
      }
    };
    walk(this.blobs, true);
    for (const f of [this.snaps]) walk(f, false);
    for (const f of [this.indexFile, this.turnsFile, this.notesFile]) { try { bytes += statSync(f).size; } catch { /* none */ } }
    return { bytes, blobs };
  }

  /** Bytes that removeSnapshots would leave without mutating the store. */
  projectedDiskUsage(remove: Set<number>): { bytes: number; blobs: number } {
    const index = this.readIndex();
    const keep = index.filter(e => !remove.has(e.id));
    const writeBytes = (rows: unknown[]): number => rows.length
      ? Buffer.byteLength(rows.map(row => JSON.stringify(row)).join('\n') + '\n')
      : 0;

    let bytes = 0;
    const removedManifests = new Set([...remove].map(id => resolve(this.manifestPath(id))));
    const snapshotBytes = (dir: string): number => {
      if (!existsSync(dir)) return 0;
      let total = 0;
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) total += snapshotBytes(path);
        else if (!removedManifests.has(resolve(path))) {
          try { total += statSync(path).size; } catch { /* file disappeared */ }
        }
      }
      return total;
    };
    bytes += snapshotBytes(this.snaps);

    const live = new Set<string>();
    for (const entry of keep) {
      if (!this.hasManifest(entry.id)) continue;
      for (const file of Object.values(this.readManifest(entry.id).files)) live.add(file.h);
    }
    let blobs = 0;
    if (existsSync(this.blobs)) {
      for (const sub of readdirSync(this.blobs, { withFileTypes: true })) {
        if (!sub.isDirectory()) continue;
        const dir = join(this.blobs, sub.name);
        for (const file of readdirSync(dir, { withFileTypes: true })) {
          if (!file.isFile() || !live.has(file.name)) continue;
          try { bytes += statSync(join(dir, file.name)).size; blobs++; } catch { /* file disappeared */ }
        }
      }
    }

    bytes += writeBytes(keep);
    bytes += writeBytes(this.readTurns().filter(t => !remove.has(t.snap)));
    bytes += writeBytes(this.readNotes().filter(n => !remove.has(n.snap)));
    return { bytes, blobs };
  }

  logError(msg: string): void {
    try {
      this.init();
      const p = join(this.dir, 'hook-errors.log');
      let prev = '';
      try { prev = readFileSync(p, 'utf8'); } catch { /* none */ }
      const lines = (prev + `${new Date().toISOString()} ${msg}\n`).split('\n').filter(Boolean).slice(-50);
      atomicWrite(p, lines.join('\n') + '\n');
    } catch { /* never fail on logging */ }
  }
}
