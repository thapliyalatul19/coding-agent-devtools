import {
  Ignorer,
  parseIgnore
} from "./chunk-SC5RDWJ3.js";

// ../codex-undo/src/scan.ts
import { lstatSync, readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve, parse as parsePath } from "node:path";
import { homedir } from "node:os";
var ALWAYS_SKIP = /* @__PURE__ */ new Set([
  ".git",
  ".hg",
  ".svn",
  ".jj",
  ".bzr",
  "node_modules",
  "__pycache__",
  ".venv",
  ".tox",
  ".mypy_cache",
  ".pytest_cache",
  ".ruff_cache",
  ".gradle",
  ".terraform",
  ".codex-undo"
]);
var EXTRA_IGNORE_FILE = ".codex-undo-ignore";
var DEFAULT_LIMITS = {
  maxFileBytes: 5 * 1024 * 1024,
  maxTotalBytes: 500 * 1024 * 1024,
  maxFiles: 5e4
};
var LimitError = class extends Error {
};
function readText(p) {
  try {
    return readFileSync(p, "utf8");
  } catch {
    return void 0;
  }
}
function loadIgnorer(root) {
  const ig = new Ignorer();
  const extra = readText(join(root, EXTRA_IGNORE_FILE));
  if (extra) ig.addExtra(parseIgnore(extra));
  return ig;
}
function ignoreChecker(root) {
  const base = loadIgnorer(root);
  const cache = /* @__PURE__ */ new Map();
  const rulesFor = (dir) => {
    let r = cache.get(dir);
    if (!r) {
      const text = readText(join(root, ...dir ? dir.split("/") : [], ".gitignore"));
      r = text ? parseIgnore(text, dir) : [];
      cache.set(dir, r);
    }
    return r;
  };
  return (path) => {
    const parts = path.split("/");
    if (parts.slice(0, -1).some((p) => ALWAYS_SKIP.has(p))) return true;
    const ig = new Ignorer();
    ig.extraRules = base.extraRules;
    for (let i = 0; i < parts.length; i++) ig.addGit(rulesFor(parts.slice(0, i).join("/")));
    return ig.ignores(path);
  };
}
function scanTree(root, limits = DEFAULT_LIMITS, storeDir) {
  const ignorer = loadIgnorer(root);
  const files = /* @__PURE__ */ new Map();
  const skipped = [];
  let totalBytes = 0;
  const storeAbs = storeDir ? resolve(storeDir) : void 0;
  const walk = (abs, rel) => {
    const gi = readText(join(abs, ".gitignore"));
    if (gi) ignorer.addGit(parseIgnore(gi, rel));
    let entries;
    try {
      entries = readdirSync(abs, { withFileTypes: true });
    } catch {
      skipped.push({ path: rel || ".", reason: "unreadable" });
      return;
    }
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const e of entries) {
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      const childAbs = join(abs, e.name);
      if (e.isSymbolicLink()) {
        if (!ignorer.matchesSelf(childRel, false)) skipped.push({ path: childRel, reason: "symlink" });
        continue;
      }
      if (e.isDirectory()) {
        if (ALWAYS_SKIP.has(e.name)) continue;
        if (storeAbs && resolve(childAbs) === storeAbs) continue;
        if (ignorer.matchesSelf(childRel, true)) continue;
        walk(childAbs, childRel);
        continue;
      }
      if (!e.isFile()) {
        if (!ignorer.matchesSelf(childRel, false)) skipped.push({ path: childRel, reason: "special" });
        continue;
      }
      if (ignorer.matchesSelf(childRel, false)) continue;
      let st;
      try {
        st = lstatSync(childAbs);
      } catch {
        skipped.push({ path: childRel, reason: "unreadable" });
        continue;
      }
      if (st.size > limits.maxFileBytes) {
        skipped.push({ path: childRel, reason: "too-large" });
        continue;
      }
      files.set(childRel, { size: st.size, mtimeMs: st.mtimeMs, mode: st.mode & 511 });
      totalBytes += st.size;
      if (files.size > limits.maxFiles) {
        throw new LimitError(`more than ${limits.maxFiles} files to snapshot (raise --max-files or CODEX_UNDO_MAX_FILES, or ignore folders in ${EXTRA_IGNORE_FILE})`);
      }
      if (totalBytes > limits.maxTotalBytes) {
        throw new LimitError(`project is over ${Math.round(limits.maxTotalBytes / 1048576)} MB (raise --max-total-mb or CODEX_UNDO_MAX_TOTAL_MB, or ignore folders in ${EXTRA_IGNORE_FILE})`);
      }
    }
  };
  walk(root, "");
  return { files, skipped, totalBytes, ignorer };
}
function findProjectRoot(start) {
  let dir = resolve(start);
  for (; ; ) {
    if (existsSync(join(dir, ".git"))) return dir;
    const up = dirname(dir);
    if (up === dir) return resolve(start);
    dir = up;
  }
}
function isTooBroad(root) {
  const r = resolve(root);
  return r === resolve(homedir()) || r === parsePath(r).root;
}
function isDirectory(p) {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export {
  ALWAYS_SKIP,
  EXTRA_IGNORE_FILE,
  DEFAULT_LIMITS,
  LimitError,
  loadIgnorer,
  ignoreChecker,
  scanTree,
  findProjectRoot,
  isTooBroad,
  isDirectory
};
