// Walks the project folder: honours .gitignore and .codex-undo-ignore, never follows symlinks,
// always skips .git, node_modules and similar, and enforces size limits.
import { lstatSync, readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve, parse as parsePath } from 'node:path';
import { homedir } from 'node:os';
import { Ignorer, parseIgnore } from './gitignore.js';
/** Folder names that are never snapshotted, wherever they are. */
export const ALWAYS_SKIP = new Set([
    '.git', '.hg', '.svn', '.jj', '.bzr', 'node_modules', '__pycache__', '.venv', '.tox',
    '.mypy_cache', '.pytest_cache', '.ruff_cache', '.gradle', '.terraform', '.codex-undo',
]);
export const EXTRA_IGNORE_FILE = '.codex-undo-ignore';
export const DEFAULT_LIMITS = {
    maxFileBytes: 5 * 1024 * 1024,
    maxTotalBytes: 500 * 1024 * 1024,
    maxFiles: 50_000,
};
export class LimitError extends Error {
}
function readText(p) {
    try {
        return readFileSync(p, 'utf8');
    }
    catch {
        return undefined;
    }
}
/** Builds the ignore rules for one folder chain without walking the tree (used to check single paths). */
export function loadIgnorer(root) {
    const ig = new Ignorer();
    const extra = readText(join(root, EXTRA_IGNORE_FILE));
    if (extra)
        ig.addExtra(parseIgnore(extra));
    return ig;
}
/** Checks single paths against .codex-undo-ignore and every .gitignore on the way down (no tree walk). */
export function ignoreChecker(root) {
    const base = loadIgnorer(root);
    const cache = new Map();
    const rulesFor = (dir) => {
        let r = cache.get(dir);
        if (!r) {
            const text = readText(join(root, ...(dir ? dir.split('/') : []), '.gitignore'));
            r = text ? parseIgnore(text, dir) : [];
            cache.set(dir, r);
        }
        return r;
    };
    return (path) => {
        const parts = path.split('/');
        if (parts.slice(0, -1).some(p => ALWAYS_SKIP.has(p)))
            return true;
        const ig = new Ignorer();
        ig.extraRules = base.extraRules;
        for (let i = 0; i < parts.length; i++)
            ig.addGit(rulesFor(parts.slice(0, i).join('/')));
        return ig.ignores(path);
    };
}
export function scanTree(root, limits = DEFAULT_LIMITS, storeDir) {
    const ignorer = loadIgnorer(root);
    const files = new Map();
    const skipped = [];
    let totalBytes = 0;
    const storeAbs = storeDir ? resolve(storeDir) : undefined;
    const walk = (abs, rel) => {
        const gi = readText(join(abs, '.gitignore'));
        if (gi)
            ignorer.addGit(parseIgnore(gi, rel));
        let entries;
        try {
            entries = readdirSync(abs, { withFileTypes: true });
        }
        catch {
            skipped.push({ path: rel || '.', reason: 'unreadable' });
            return;
        }
        entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
        for (const e of entries) {
            const childRel = rel ? `${rel}/${e.name}` : e.name;
            const childAbs = join(abs, e.name);
            if (e.isSymbolicLink()) {
                if (!ignorer.matchesSelf(childRel, false))
                    skipped.push({ path: childRel, reason: 'symlink' });
                continue;
            }
            if (e.isDirectory()) {
                if (ALWAYS_SKIP.has(e.name))
                    continue;
                if (storeAbs && resolve(childAbs) === storeAbs)
                    continue;
                if (ignorer.matchesSelf(childRel, true))
                    continue;
                walk(childAbs, childRel);
                continue;
            }
            if (!e.isFile()) {
                if (!ignorer.matchesSelf(childRel, false))
                    skipped.push({ path: childRel, reason: 'special' });
                continue;
            }
            if (ignorer.matchesSelf(childRel, false))
                continue;
            let st;
            try {
                st = lstatSync(childAbs);
            }
            catch {
                skipped.push({ path: childRel, reason: 'unreadable' });
                continue;
            }
            if (st.size > limits.maxFileBytes) {
                skipped.push({ path: childRel, reason: 'too-large' });
                continue;
            }
            files.set(childRel, { size: st.size, mtimeMs: st.mtimeMs, mode: st.mode & 0o777 });
            totalBytes += st.size;
            if (files.size > limits.maxFiles) {
                throw new LimitError(`more than ${limits.maxFiles} files to snapshot (raise --max-files or CODEX_UNDO_MAX_FILES, or ignore folders in ${EXTRA_IGNORE_FILE})`);
            }
            if (totalBytes > limits.maxTotalBytes) {
                throw new LimitError(`project is over ${Math.round(limits.maxTotalBytes / 1048576)} MB (raise --max-total-mb or CODEX_UNDO_MAX_TOTAL_MB, or ignore folders in ${EXTRA_IGNORE_FILE})`);
            }
        }
    };
    walk(root, '');
    return { files, skipped, totalBytes, ignorer };
}
/** Finds the project root: the nearest folder above `start` holding .git, else `start` itself. */
export function findProjectRoot(start) {
    let dir = resolve(start);
    for (;;) {
        if (existsSync(join(dir, '.git')))
            return dir;
        const up = dirname(dir);
        if (up === dir)
            return resolve(start);
        dir = up;
    }
}
/** Folders too broad to snapshot safely. */
export function isTooBroad(root) {
    const r = resolve(root);
    return r === resolve(homedir()) || r === parsePath(r).root;
}
export function isDirectory(p) {
    try {
        return statSync(p).isDirectory();
    }
    catch {
        return false;
    }
}
