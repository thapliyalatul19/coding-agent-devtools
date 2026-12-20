// Opt-in metadata cache. Positive files are always rescanned: no credential or
// credential digest needs to be stored to preserve cross-file deduplication.
import { readFileSync, writeFileSync, mkdirSync, realpathSync, statSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { VERSION } from './version.js';
const FILE = 'agent-secret-scan-v1.json';
export class ScanCache {
    dir;
    state = { schema: 1, version: VERSION, entries: Object.create(null) };
    constructor(dir) {
        this.dir = dir;
        try {
            const data = JSON.parse(readFileSync(join(dir, FILE), 'utf8'));
            if (data.schema === 1 && data.version === VERSION && data.entries && typeof data.entries === 'object' && !Array.isArray(data.entries))
                this.state = data;
        }
        catch { /* absent or corrupt cache is a cold scan */ }
    }
    identity(src, project) {
        const path = realpathSync(src.path), stat = statSync(path);
        return { key: JSON.stringify([path, src.format, src.jsonScope ?? '', src.compressed === true, src.history === true, project ?? '']), stat };
    }
    get(src, project) {
        try {
            const { key, stat } = this.identity(src, project), e = this.state.entries[key];
            if (e?.clear === true && e.size === stat.size && e.mtime === stat.mtimeMs && e.ctime === stat.ctimeMs && Number.isSafeInteger(e.lines) && e.lines >= 0)
                return e;
        }
        catch { /* a missing source still goes through the scanner */ }
    }
    stamp(src, project) {
        try {
            const { key, stat } = this.identity(src, project);
            return JSON.stringify([key, stat.size, stat.mtimeMs, stat.ctimeMs]);
        }
        catch {
            return undefined;
        }
    }
    set(src, lines, clear, project, before) {
        try {
            if (!before || before !== this.stamp(src, project))
                return;
            const { key, stat } = this.identity(src, project);
            this.state.entries[key] = { size: stat.size, mtime: stat.mtimeMs, ctime: stat.ctimeMs, lines, clear };
        }
        catch { /* never mask scan results with a cache error */ }
    }
    save() {
        mkdirSync(this.dir, { recursive: true });
        const file = join(this.dir, FILE), tmp = file + '.' + process.pid + '.tmp';
        try {
            writeFileSync(tmp, JSON.stringify(this.state), { mode: 0o600 });
            renameSync(tmp, file);
        }
        finally {
            if (existsSync(tmp))
                unlinkSync(tmp);
        }
    }
}
export function clearScanCache(dir) {
    const file = join(dir, FILE);
    if (!existsSync(file))
        return 0;
    const state = JSON.parse(readFileSync(file, 'utf8'));
    if (state.schema !== 1 || typeof state.version !== 'string' || !state.entries || typeof state.entries !== 'object')
        throw new Error('Unrecognized cache file; nothing removed.');
    unlinkSync(file);
    return 1;
}
