import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Item } from './inventory.js';
import { sha256 } from './util.js';

const MAX_SNAPSHOT_BYTES = 256 * 1024;

/** Default cache folder for text snapshots (used by `diff` to show line changes). */
export function defaultCacheDir(home: string, env: NodeJS.ProcessEnv, homeGiven: boolean): string {
  if (!homeGiven && env.XDG_CACHE_HOME) return join(env.XDG_CACHE_HOME, 'agent-lockfile');
  if (!homeGiven && process.platform === 'win32' && env.LOCALAPPDATA) return join(env.LOCALAPPDATA, 'agent-lockfile', 'cache');
  return join(home, '.cache', 'agent-lockfile');
}

function objectPath(dir: string, hash: string): string {
  return join(dir, 'objects', hash.slice(0, 2), hash);
}

/** Saves the text files of an item, content-addressed by their hash, so a later diff can show what changed. Returns files written. */
export function saveSnapshots(item: Item, dir: string): number {
  let n = 0;
  for (const [, text] of item.texts ?? []) {
    const buf = Buffer.from(text, 'utf8');
    if (buf.length > MAX_SNAPSHOT_BYTES) continue;
    const h = sha256(buf);
    const p = objectPath(dir, h);
    if (existsSync(p)) continue;
    try {
      mkdirSync(join(dir, 'objects', h.slice(0, 2)), { recursive: true });
      writeFileSync(p, buf);
      n++;
    } catch { /* cache is best effort */ }
  }
  return n;
}

export function loadSnapshot(dir: string | undefined, hash: string | undefined): string | undefined {
  if (!dir || !hash || !/^[0-9a-f]{64}$/.test(hash)) return undefined;
  try {
    const buf = readFileSync(objectPath(dir, hash));
    return sha256(buf) === hash ? buf.toString('utf8') : undefined;
  } catch {
    return undefined;
  }
}
