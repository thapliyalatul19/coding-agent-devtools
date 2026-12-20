import { lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { sha256 } from './util.js';
/** Folders that are never part of an extension's own content. */
export const SKIP_DIRS = new Set(['.git', 'node_modules', '.hg', '.svn', '__pycache__', '.venv', '.in_use', '.staging']);
// Markers Claude Code writes into plugin folders while they are in use or being cleaned up.
const SKIP_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini', '.orphaned_at', '.in_use', '.last-complete-round']);
const MAX_FILES = 5000;
const MAX_BYTES = 50 * 1024 * 1024;
export function isBinary(buf) {
    const n = Math.min(buf.length, 8000);
    for (let i = 0; i < n; i++)
        if (buf[i] === 0)
            return true;
    return false;
}
/** Text files are hashed with CRLF/CR turned into LF and a leading BOM removed, so a checkout on Windows hashes the same. */
export function normalizeContent(buf) {
    if (isBinary(buf))
        return buf;
    let s = buf.toString('utf8');
    if (s.charCodeAt(0) === 0xfeff)
        s = s.slice(1);
    return Buffer.from(s.replace(/\r\n?/g, '\n'), 'utf8');
}
export function hashContent(buf) {
    return sha256(normalizeContent(buf));
}
export function hashFiles(files) {
    const lines = Object.keys(files).sort().map(p => `${p}\0${files[p]}\n`).join('');
    return sha256(lines);
}
let onFile;
/** Registers a callback fired once per file visited while hashing (used for slow-run progress). Pass undefined to clear. */
export function setHashProgress(fn) { onFile = fn; }
/** Hashes a folder: every file under it except VCS folders, node_modules and OS clutter. Symlinks are recorded by target, never followed. */
export function hashTree(root) {
    const files = {};
    let newestMtime = 0;
    let count = 0;
    let truncated = false;
    const walk = (dir, rel) => {
        let entries;
        try {
            entries = readdirSync(dir);
        }
        catch {
            return;
        }
        entries.sort();
        for (const name of entries) {
            if (count >= MAX_FILES) {
                truncated = true;
                return;
            }
            onFile?.();
            const abs = join(dir, name);
            const r = rel ? `${rel}/${name}` : name;
            let st;
            try {
                st = lstatSync(abs);
            }
            catch {
                continue;
            }
            if (st.isSymbolicLink()) {
                let target = '';
                try {
                    target = readlinkSync(abs);
                }
                catch { /* unreadable link */ }
                files[r] = sha256('symlink:' + target.split('\\').join('/'));
                count++;
                continue;
            }
            if (st.isDirectory()) {
                if (SKIP_DIRS.has(name))
                    continue;
                walk(abs, r);
                continue;
            }
            if (!st.isFile() || SKIP_FILES.has(name))
                continue;
            newestMtime = Math.max(newestMtime, st.mtimeMs);
            count++;
            if (st.size > MAX_BYTES) {
                files[r] = sha256(`large-file:${st.size}`);
                continue;
            }
            try {
                files[r] = hashContent(readFileSync(abs));
            }
            catch {
                files[r] = sha256('unreadable');
            }
        }
    };
    walk(root, '');
    return { hash: hashFiles(files), files, newestMtime, truncated };
}
/** Hashes one file as a one-entry tree, keyed by its base name. */
export function hashSingleFile(abs, name) {
    try {
        const st = lstatSync(abs);
        const files = { [name]: hashContent(readFileSync(abs)) };
        return { hash: hashFiles(files), files, newestMtime: st.mtimeMs, truncated: false };
    }
    catch {
        return { hash: sha256('missing'), files: {}, newestMtime: 0, truncated: false };
    }
}
/** Lists text files of a tree with their content (for pattern checks and snapshots). Skips binaries and files over maxBytes. */
export function readTextFiles(root, files, maxBytes = 1024 * 1024) {
    const out = new Map();
    for (const rel of files) {
        const abs = join(root, ...rel.split('/'));
        try {
            const st = lstatSync(abs);
            if (!st.isFile() || st.size > maxBytes)
                continue;
            const buf = readFileSync(abs);
            if (isBinary(buf))
                continue;
            out.set(rel, normalizeContent(buf).toString('utf8'));
        }
        catch { /* skip */ }
    }
    return out;
}
