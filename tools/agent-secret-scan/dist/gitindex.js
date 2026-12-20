// Tells whether a file is tracked by git without running git: finds the repository by walking up
// to a .git folder (or a .git file that points elsewhere, as in worktrees and submodules) and reads
// the paths listed in .git/index (formats v2, v3 and v4). Read-only.
import { readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, isAbsolute, sep } from 'node:path';
export function findRepo(start) {
    let dir = resolve(start);
    for (let i = 0; i < 64; i++) {
        const dotgit = join(dir, '.git');
        try {
            const st = statSync(dotgit);
            if (st.isDirectory())
                return { root: dir, gitDir: dotgit };
            if (st.isFile()) {
                const m = /^gitdir:\s*(.+)\s*$/m.exec(readFileSync(dotgit, 'utf8'));
                if (m) {
                    const g = m[1].trim();
                    return { root: dir, gitDir: isAbsolute(g) ? g : resolve(dir, g) };
                }
            }
        }
        catch { /* keep walking */ }
        const up = dirname(dir);
        if (up === dir)
            break;
        dir = up;
    }
    return null;
}
function readOffsetVarint(buf, pos) {
    let c = buf[pos++];
    let value = c & 0x7f;
    while (c & 0x80) {
        value += 1;
        c = buf[pos++];
        value = (value * 128) + (c & 0x7f);
    }
    return [value, pos];
}
/** Paths (relative to the repo root, forward slashes) listed in a git index file. */
export function parseIndex(buf) {
    const paths = new Set();
    if (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'DIRC')
        throw new Error('not a git index');
    const version = buf.readUInt32BE(4);
    const count = buf.readUInt32BE(8);
    if (version < 2 || version > 4)
        throw new Error(`unsupported index version ${version}`);
    let pos = 12;
    let prev = '';
    for (let i = 0; i < count; i++) {
        const start = pos;
        const flags = buf.readUInt16BE(pos + 60);
        pos += 62;
        if (version >= 3 && (flags & 0x4000))
            pos += 2;
        let name;
        if (version === 4) {
            const [strip, p2] = readOffsetVarint(buf, pos);
            pos = p2;
            const end = buf.indexOf(0, pos);
            name = prev.slice(0, prev.length - strip) + buf.toString('utf8', pos, end);
            pos = end + 1;
        }
        else {
            const end = buf.indexOf(0, pos);
            name = buf.toString('utf8', pos, end);
            const entryLen = end - start;
            pos = start + Math.ceil((entryLen + 1) / 8) * 8; // NUL padding to a multiple of 8
        }
        paths.add(name);
        prev = name;
    }
    return paths;
}
export class TrackedFiles {
    cache = new Map();
    repoFor(path) { return findRepo(dirname(path)); }
    /** true / false when known; undefined when there is no repo or the index can't be read. */
    isTracked(path) {
        const repo = this.repoFor(path);
        if (!repo)
            return undefined;
        let set = this.cache.get(repo.gitDir);
        if (set === undefined) {
            try {
                set = parseIndex(readFileSync(join(repo.gitDir, 'index')));
            }
            catch {
                set = null;
            }
            this.cache.set(repo.gitDir, set);
        }
        if (!set)
            return undefined;
        return set.has(relative(repo.root, path).split(sep).join('/'));
    }
}
