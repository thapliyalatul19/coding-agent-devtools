// Opt-in metadata cache. Positive files are always rescanned: no credential or
// credential digest needs to be stored to preserve cross-file deduplication.
import { readFileSync, writeFileSync, mkdirSync, realpathSync, statSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Source } from './sources.js';
import { VERSION } from './version.js';

interface Entry { size: number; mtime: number; ctime: number; lines: number; clear: boolean }
interface State { schema: number; version: string; entries: Record<string, Entry> }
const FILE = 'agent-secret-scan-v1.json';
export class ScanCache {
  private state: State = { schema: 1, version: VERSION, entries: Object.create(null) };
  constructor(private dir: string) {
    try {
      const data = JSON.parse(readFileSync(join(dir, FILE), 'utf8'));
      if (data.schema === 1 && data.version === VERSION && data.entries && typeof data.entries === 'object' && !Array.isArray(data.entries)) this.state = data;
    } catch { /* absent or corrupt cache is a cold scan */ }
  }
  private identity(src: Source, project?: string) {
    const path = realpathSync(src.path), stat = statSync(path);
    return { key: JSON.stringify([path, src.format, src.jsonScope ?? '', src.compressed === true, src.history === true, project ?? '']), stat };
  }
  get(src: Source, project?: string): Entry | undefined {
    try {
      const { key, stat } = this.identity(src, project), e = this.state.entries[key];
      if (e?.clear === true && e.size === stat.size && e.mtime === stat.mtimeMs && e.ctime === stat.ctimeMs && Number.isSafeInteger(e.lines) && e.lines >= 0) return e;
    } catch { /* a missing source still goes through the scanner */ }
  }
  stamp(src: Source, project?: string): string | undefined {
    try { const { key, stat } = this.identity(src, project); return JSON.stringify([key, stat.size, stat.mtimeMs, stat.ctimeMs]); } catch { return undefined; }
  }
  set(src: Source, lines: number, clear: boolean, project: string | undefined, before: string | undefined): void {
    try {
      if (!before || before !== this.stamp(src, project)) return;
      const { key, stat } = this.identity(src, project);
      this.state.entries[key] = { size: stat.size, mtime: stat.mtimeMs, ctime: stat.ctimeMs, lines, clear };
    } catch { /* never mask scan results with a cache error */ }
  }
  save(): void {
    mkdirSync(this.dir, { recursive: true });
    const file = join(this.dir, FILE), tmp = file + '.' + process.pid + '.tmp';
    try { writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 }); renameSync(tmp, file); }
    finally { if (existsSync(tmp)) unlinkSync(tmp); }
  }
}
export function clearScanCache(dir: string): number {
  const file = join(dir, FILE);
  if (!existsSync(file)) return 0;
  const state = JSON.parse(readFileSync(file, 'utf8'));
  if (state.schema !== 1 || typeof state.version !== 'string' || !state.entries || typeof state.entries !== 'object') throw new Error('Unrecognized cache file; nothing removed.');
  unlinkSync(file); return 1;
}
