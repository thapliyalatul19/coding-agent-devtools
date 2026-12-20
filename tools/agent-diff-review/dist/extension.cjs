"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/extension.ts
var extension_exports = {};
__export(extension_exports, {
  activate: () => activate,
  deactivate: () => deactivate
});
module.exports = __toCommonJS(extension_exports);
var vscode = __toESM(require("vscode"), 1);
var import_node_fs6 = require("node:fs");
var import_node_path7 = require("node:path");

// src/scan.ts
var import_node_fs2 = require("node:fs");
var import_node_path2 = require("node:path");

// ../codex-undo/src/scan.ts
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");
var import_node_os = require("node:os");

// ../codex-undo/src/gitignore.ts
function escapeRe(c) {
  return /[\\^$.*+?()[\]{}|\/-]/.test(c) ? "\\" + c : c;
}
function globToRegex(glob) {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        const before = i === 0 || glob[i - 1] === "/";
        const after = i + 2 === glob.length || glob[i + 2] === "/";
        if (before && after) {
          if (i + 2 === glob.length) out += ".*";
          else {
            out += "(?:.*/)?";
            i++;
          }
          i++;
          continue;
        }
        out += "[^/]*";
        i++;
        continue;
      }
      out += "[^/]*";
    } else if (c === "?") {
      out += "[^/]";
    } else if (c === "[") {
      const end = glob.indexOf("]", i + 2);
      if (end === -1) {
        out += "\\[";
        continue;
      }
      let body = glob.slice(i + 1, end);
      let neg = false;
      if (body[0] === "!" || body[0] === "^") {
        neg = true;
        body = body.slice(1);
      }
      body = body.replace(/\\/g, "\\\\").replace(/\]/g, "\\]");
      out += `[${neg ? "^" : ""}${body}]`;
      i = end;
    } else if (c === "\\" && i + 1 < glob.length) {
      out += escapeRe(glob[++i]);
    } else {
      out += escapeRe(c);
    }
  }
  return out;
}
function parseIgnore(text, base = "") {
  const rules = [];
  for (let raw of text.split(/\r?\n/)) {
    raw = raw.replace(/(?<!\\)\s+$/, "");
    if (!raw || raw.startsWith("#")) continue;
    let line = raw;
    let negate = false;
    if (line.startsWith("!")) {
      negate = true;
      line = line.slice(1);
    } else if (line.startsWith("\\!") || line.startsWith("\\#")) line = line.slice(1);
    let dirOnly = false;
    if (line.endsWith("/") && !line.endsWith("\\/")) {
      dirOnly = true;
      line = line.replace(/\/+$/, "");
    }
    if (!line) continue;
    const anchored = line.includes("/");
    if (line.startsWith("/")) line = line.slice(1);
    if (!line) continue;
    const body = globToRegex(line);
    const re = new RegExp(anchored ? `^${body}$` : `^(?:.*/)?${body}$`);
    rules.push({ re, negate, dirOnly, base: base.replace(/^\/+|\/+$/g, ""), pattern: raw });
  }
  return rules;
}
function matchRules(rules, path, isDir) {
  let result;
  for (const r of rules) {
    if (r.dirOnly && !isDir) continue;
    let sub = path;
    if (r.base) {
      if (!path.startsWith(r.base + "/")) continue;
      sub = path.slice(r.base.length + 1);
    }
    if (r.re.test(sub)) result = !r.negate;
  }
  return result;
}
var Ignorer = class {
  /** Rules from .gitignore files, in order from the root down. */
  gitRules = [];
  /** Rules from .codex-undo-ignore at the root; they win over .gitignore. */
  extraRules = [];
  addGit(rules) {
    this.gitRules.push(...rules);
  }
  addExtra(rules) {
    this.extraRules.push(...rules);
  }
  /** Does this one path match (without looking at its parent folders)? */
  matchesSelf(path, isDir) {
    const extra = matchRules(this.extraRules, path, isDir);
    if (extra !== void 0) return extra;
    return matchRules(this.gitRules, path, isDir) ?? false;
  }
  /** Is the path ignored, counting ignored parent folders (which, as in git, cannot be re-included)? */
  ignores(path, isDir = false) {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) {
      if (this.matchesSelf(parts.slice(0, i).join("/"), true)) return true;
    }
    return this.matchesSelf(path, isDir);
  }
};

// ../codex-undo/src/scan.ts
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
    return (0, import_node_fs.readFileSync)(p, "utf8");
  } catch {
    return void 0;
  }
}
function loadIgnorer(root) {
  const ig = new Ignorer();
  const extra = readText((0, import_node_path.join)(root, EXTRA_IGNORE_FILE));
  if (extra) ig.addExtra(parseIgnore(extra));
  return ig;
}
function scanTree(root, limits = DEFAULT_LIMITS, storeDir) {
  const ignorer = loadIgnorer(root);
  const files = /* @__PURE__ */ new Map();
  const skipped = [];
  let totalBytes = 0;
  const storeAbs = storeDir ? (0, import_node_path.resolve)(storeDir) : void 0;
  const walk = (abs, rel) => {
    const gi = readText((0, import_node_path.join)(abs, ".gitignore"));
    if (gi) ignorer.addGit(parseIgnore(gi, rel));
    let entries;
    try {
      entries = (0, import_node_fs.readdirSync)(abs, { withFileTypes: true });
    } catch {
      skipped.push({ path: rel || ".", reason: "unreadable" });
      return;
    }
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const e of entries) {
      const childRel = rel ? `${rel}/${e.name}` : e.name;
      const childAbs = (0, import_node_path.join)(abs, e.name);
      if (e.isSymbolicLink()) {
        if (!ignorer.matchesSelf(childRel, false)) skipped.push({ path: childRel, reason: "symlink" });
        continue;
      }
      if (e.isDirectory()) {
        if (ALWAYS_SKIP.has(e.name)) continue;
        if (storeAbs && (0, import_node_path.resolve)(childAbs) === storeAbs) continue;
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
        st = (0, import_node_fs.lstatSync)(childAbs);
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
  let dir = (0, import_node_path.resolve)(start);
  for (; ; ) {
    if ((0, import_node_fs.existsSync)((0, import_node_path.join)(dir, ".git"))) return dir;
    const up = (0, import_node_path.dirname)(dir);
    if (up === dir) return (0, import_node_path.resolve)(start);
    dir = up;
  }
}
function isTooBroad(root) {
  const r = (0, import_node_path.resolve)(root);
  return r === (0, import_node_path.resolve)((0, import_node_os.homedir)()) || r === (0, import_node_path.parse)(r).root;
}

// src/scan.ts
var LEGACY_IGNORE_FILE = ".agent-diff-review-ignore";
var CANONICAL_IGNORE_FILE = ".codex-undo-ignore";
var LegacyIgnoreMigrationError = class extends Error {
  constructor(root) {
    super(`legacy project ignore file "${(0, import_node_path2.join)(root, LEGACY_IGNORE_FILE)}" is present. Diff Review is fail-closed: merge its intended rules into "${CANONICAL_IGNORE_FILE}", then remove the legacy file before capture or status/diff can continue. Old ~/.agent-diff-review stores are separate and are not migrated automatically.`);
    this.name = "LegacyIgnoreMigrationError";
  }
};
function assertLegacyIgnoreSafe(root) {
  if ((0, import_node_fs2.existsSync)((0, import_node_path2.join)(root, LEGACY_IGNORE_FILE))) throw new LegacyIgnoreMigrationError(root);
}

// src/store.ts
var import_node_crypto2 = require("node:crypto");
var import_node_fs4 = require("node:fs");
var import_node_os3 = require("node:os");
var import_node_path4 = require("node:path");

// ../codex-undo/src/store.ts
var import_node_crypto = require("node:crypto");
var import_node_fs3 = require("node:fs");
var import_node_os2 = require("node:os");
var import_node_path3 = require("node:path");
var import_node_zlib = require("node:zlib");
function defaultStoreRoot() {
  return process.env.CODEX_UNDO_HOME ? (0, import_node_path3.resolve)(process.env.CODEX_UNDO_HOME) : (0, import_node_path3.join)((0, import_node_os2.homedir)(), ".codex-undo");
}
function projectKey(projectRoot) {
  let p = (0, import_node_path3.resolve)(projectRoot);
  if (process.platform === "win32" || process.platform === "darwin") p = p.toLowerCase();
  return (0, import_node_crypto.createHash)("sha256").update(p).digest("hex").slice(0, 16);
}
function sha256(buf) {
  return (0, import_node_crypto.createHash)("sha256").update(buf).digest("hex");
}
function atomicWrite(path, data) {
  const tmp = `${path}.${process.pid}.${(0, import_node_crypto.randomBytes)(4).toString("hex")}.tmp`;
  (0, import_node_fs3.writeFileSync)(tmp, data);
  (0, import_node_fs3.renameSync)(tmp, path);
}
function sleepMs(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
var Store = class {
  constructor(projectRoot, storeRoot = defaultStoreRoot()) {
    this.projectRoot = projectRoot;
    this.root = (0, import_node_path3.resolve)(storeRoot);
    this.dir = (0, import_node_path3.join)(this.root, projectKey(projectRoot));
    this.blobs = (0, import_node_path3.join)(this.dir, "blobs");
    this.snaps = (0, import_node_path3.join)(this.dir, "snapshots");
    this.indexFile = (0, import_node_path3.join)(this.dir, "index.jsonl");
    this.turnsFile = (0, import_node_path3.join)(this.dir, "turns.jsonl");
    this.notesFile = (0, import_node_path3.join)(this.dir, "notes.jsonl");
    this.lockDir = (0, import_node_path3.join)(this.dir, "lock");
  }
  projectRoot;
  root;
  dir;
  blobs;
  snaps;
  indexFile;
  turnsFile;
  notesFile;
  lockDir;
  exists() {
    return (0, import_node_fs3.existsSync)(this.indexFile);
  }
  init() {
    (0, import_node_fs3.mkdirSync)(this.blobs, { recursive: true });
    (0, import_node_fs3.mkdirSync)(this.snaps, { recursive: true });
    const pj = (0, import_node_path3.join)(this.dir, "project.json");
    if (!(0, import_node_fs3.existsSync)(pj)) atomicWrite(pj, JSON.stringify({ path: (0, import_node_path3.resolve)(this.projectRoot), created: (/* @__PURE__ */ new Date()).toISOString() }, null, 2) + "\n");
  }
  /** Runs fn while holding a lock folder; waits up to waitMs. Stale locks (over 60 s) are broken. */
  withLock(fn, waitMs = 5e3) {
    this.init();
    const start = Date.now();
    for (; ; ) {
      try {
        (0, import_node_fs3.mkdirSync)(this.lockDir);
        break;
      } catch (e) {
        if (e.code !== "EEXIST") throw e;
        try {
          if (Date.now() - (0, import_node_fs3.statSync)(this.lockDir).mtimeMs > 6e4) {
            (0, import_node_fs3.rmSync)(this.lockDir, { recursive: true, force: true });
            continue;
          }
        } catch {
          continue;
        }
        if (Date.now() - start > waitMs) throw new Error("the snapshot store is busy (another codex-undo is running)");
        sleepMs(50);
      }
    }
    try {
      return fn();
    } finally {
      try {
        (0, import_node_fs3.rmdirSync)(this.lockDir);
      } catch {
      }
    }
  }
  blobPath(hash) {
    return (0, import_node_path3.join)(this.blobs, hash.slice(0, 2), hash);
  }
  hasBlob(hash) {
    return (0, import_node_fs3.existsSync)(this.blobPath(hash));
  }
  putBlob(content, hash = sha256(content)) {
    const p = this.blobPath(hash);
    if (!(0, import_node_fs3.existsSync)(p)) {
      (0, import_node_fs3.mkdirSync)((0, import_node_path3.join)(this.blobs, hash.slice(0, 2)), { recursive: true });
      atomicWrite(p, (0, import_node_zlib.gzipSync)(content, { level: 6 }));
    }
    return hash;
  }
  getBlob(hash) {
    const buf = (0, import_node_zlib.gunzipSync)((0, import_node_fs3.readFileSync)(this.blobPath(hash)));
    if (sha256(buf) !== hash) throw new Error(`stored copy ${hash.slice(0, 12)} is damaged`);
    return buf;
  }
  manifestPath(id) {
    return (0, import_node_path3.join)(this.snaps, `${String(id).padStart(6, "0")}.json`);
  }
  readManifest(id) {
    return JSON.parse((0, import_node_fs3.readFileSync)(this.manifestPath(id), "utf8"));
  }
  hasManifest(id) {
    return (0, import_node_fs3.existsSync)(this.manifestPath(id));
  }
  readIndex() {
    if (!(0, import_node_fs3.existsSync)(this.indexFile)) return [];
    const out = [];
    for (const line of (0, import_node_fs3.readFileSync)(this.indexFile, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        out.push(JSON.parse(line));
      } catch {
      }
    }
    return out.sort((a, b) => a.id - b.id);
  }
  recordHookObservation(observation) {
    this.init();
    atomicWrite((0, import_node_path3.join)(this.dir, "hook-observation.json"), JSON.stringify(observation) + "\n");
  }
  readHookObservation() {
    try {
      const observation = JSON.parse((0, import_node_fs3.readFileSync)((0, import_node_path3.join)(this.dir, "hook-observation.json"), "utf8"));
      if (typeof observation.source === "string" && Number.isFinite(Date.parse(observation.time))) return observation;
    } catch {
    }
    return void 0;
  }
  readTurns() {
    if (!(0, import_node_fs3.existsSync)(this.turnsFile)) return [];
    const out = [];
    for (const line of (0, import_node_fs3.readFileSync)(this.turnsFile, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        out.push(JSON.parse(line));
      } catch {
      }
    }
    return out;
  }
  nextId() {
    const idx = this.readIndex();
    let max = idx.length ? idx[idx.length - 1].id : 0;
    if ((0, import_node_fs3.existsSync)(this.snaps)) {
      for (const f of (0, import_node_fs3.readdirSync)(this.snaps)) {
        const n = parseInt(f, 10);
        if (Number.isFinite(n) && n > max) max = n;
      }
    }
    return max + 1;
  }
  writeSnapshot(m, entry) {
    atomicWrite(this.manifestPath(m.id), JSON.stringify(m));
    (0, import_node_fs3.appendFileSync)(this.indexFile, JSON.stringify(entry) + "\n");
  }
  addTurn(t) {
    this.init();
    (0, import_node_fs3.appendFileSync)(this.turnsFile, JSON.stringify(t) + "\n");
  }
  /** Records a tool call that changed nothing since snapshot `snap` (so list can show it). */
  addNote(n) {
    this.init();
    (0, import_node_fs3.appendFileSync)(this.notesFile, JSON.stringify(n) + "\n");
    const limit = 256 * 1024;
    if ((0, import_node_fs3.statSync)(this.notesFile).size > limit) {
      const recent = [];
      let bytes = 0;
      for (const line of (0, import_node_fs3.readFileSync)(this.notesFile, "utf8").split("\n").filter(Boolean).reverse()) {
        const size = Buffer.byteLength(line + "\n");
        if (bytes + size > limit) break;
        recent.push(line);
        bytes += size;
      }
      atomicWrite(this.notesFile, recent.reverse().join("\n") + (recent.length ? "\n" : ""));
    }
  }
  readNotes() {
    if (!(0, import_node_fs3.existsSync)(this.notesFile)) return [];
    const out = [];
    for (const line of (0, import_node_fs3.readFileSync)(this.notesFile, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        out.push(JSON.parse(line));
      } catch {
      }
    }
    return out;
  }
  /** Deletes snapshots, rewrites the index and turn log, and removes blobs no snapshot uses. */
  removeSnapshots(ids) {
    const idx = this.readIndex();
    for (const id of ids) (0, import_node_fs3.rmSync)(this.manifestPath(id), { force: true });
    const keep = idx.filter((e) => !ids.has(e.id));
    atomicWrite(this.indexFile, keep.map((e) => JSON.stringify(e)).join("\n") + (keep.length ? "\n" : ""));
    const turns = this.readTurns().filter((t) => !ids.has(t.snap));
    atomicWrite(this.turnsFile, turns.map((t) => JSON.stringify(t)).join("\n") + (turns.length ? "\n" : ""));
    const notes = this.readNotes().filter((n) => !ids.has(n.snap));
    atomicWrite(this.notesFile, notes.map((n) => JSON.stringify(n)).join("\n") + (notes.length ? "\n" : ""));
    const gc = this.gcBlobs(keep.map((e) => e.id));
    return { snapshots: ids.size, ...gc };
  }
  gcBlobs(liveIds) {
    const live = /* @__PURE__ */ new Set();
    for (const id of liveIds) {
      if (!this.hasManifest(id)) continue;
      for (const f of Object.values(this.readManifest(id).files)) live.add(f.h);
    }
    let blobs = 0, bytes = 0;
    if (!(0, import_node_fs3.existsSync)(this.blobs)) return { blobs, bytes };
    for (const sub of (0, import_node_fs3.readdirSync)(this.blobs)) {
      const d = (0, import_node_path3.join)(this.blobs, sub);
      for (const f of (0, import_node_fs3.readdirSync)(d)) {
        if (f.endsWith(".tmp") || !live.has(f)) {
          const p = (0, import_node_path3.join)(d, f);
          try {
            bytes += (0, import_node_fs3.statSync)(p).size;
            (0, import_node_fs3.rmSync)(p, { force: true });
            blobs++;
          } catch {
          }
        }
      }
      try {
        (0, import_node_fs3.rmdirSync)(d);
      } catch {
      }
    }
    return { blobs, bytes };
  }
  /** Bytes used by this project's store. */
  diskUsage() {
    let bytes = 0, blobs = 0;
    const walk = (d, countBlobs) => {
      if (!(0, import_node_fs3.existsSync)(d)) return;
      for (const e of (0, import_node_fs3.readdirSync)(d, { withFileTypes: true })) {
        const p = (0, import_node_path3.join)(d, e.name);
        if (e.isDirectory()) walk(p, countBlobs);
        else {
          try {
            bytes += (0, import_node_fs3.statSync)(p).size;
            if (countBlobs) blobs++;
          } catch {
          }
        }
      }
    };
    walk(this.blobs, true);
    for (const f of [this.snaps]) walk(f, false);
    for (const f of [this.indexFile, this.turnsFile, this.notesFile]) {
      try {
        bytes += (0, import_node_fs3.statSync)(f).size;
      } catch {
      }
    }
    return { bytes, blobs };
  }
  /** Bytes that removeSnapshots would leave without mutating the store. */
  projectedDiskUsage(remove) {
    const index = this.readIndex();
    const keep = index.filter((e) => !remove.has(e.id));
    const writeBytes = (rows) => rows.length ? Buffer.byteLength(rows.map((row) => JSON.stringify(row)).join("\n") + "\n") : 0;
    let bytes = 0;
    const removedManifests = new Set([...remove].map((id) => (0, import_node_path3.resolve)(this.manifestPath(id))));
    const snapshotBytes = (dir) => {
      if (!(0, import_node_fs3.existsSync)(dir)) return 0;
      let total = 0;
      for (const entry of (0, import_node_fs3.readdirSync)(dir, { withFileTypes: true })) {
        const path = (0, import_node_path3.join)(dir, entry.name);
        if (entry.isDirectory()) total += snapshotBytes(path);
        else if (!removedManifests.has((0, import_node_path3.resolve)(path))) {
          try {
            total += (0, import_node_fs3.statSync)(path).size;
          } catch {
          }
        }
      }
      return total;
    };
    bytes += snapshotBytes(this.snaps);
    const live = /* @__PURE__ */ new Set();
    for (const entry of keep) {
      if (!this.hasManifest(entry.id)) continue;
      for (const file of Object.values(this.readManifest(entry.id).files)) live.add(file.h);
    }
    let blobs = 0;
    if ((0, import_node_fs3.existsSync)(this.blobs)) {
      for (const sub of (0, import_node_fs3.readdirSync)(this.blobs, { withFileTypes: true })) {
        if (!sub.isDirectory()) continue;
        const dir = (0, import_node_path3.join)(this.blobs, sub.name);
        for (const file of (0, import_node_fs3.readdirSync)(dir, { withFileTypes: true })) {
          if (!file.isFile() || !live.has(file.name)) continue;
          try {
            bytes += (0, import_node_fs3.statSync)((0, import_node_path3.join)(dir, file.name)).size;
            blobs++;
          } catch {
          }
        }
      }
    }
    bytes += writeBytes(keep);
    bytes += writeBytes(this.readTurns().filter((t) => !remove.has(t.snap)));
    bytes += writeBytes(this.readNotes().filter((n) => !remove.has(n.snap)));
    return { bytes, blobs };
  }
  logError(msg2) {
    try {
      this.init();
      const p = (0, import_node_path3.join)(this.dir, "hook-errors.log");
      let prev = "";
      try {
        prev = (0, import_node_fs3.readFileSync)(p, "utf8");
      } catch {
      }
      const lines = (prev + `${(/* @__PURE__ */ new Date()).toISOString()} ${msg2}
`).split("\n").filter(Boolean).slice(-50);
      atomicWrite(p, lines.join("\n") + "\n");
    } catch {
    }
  }
};

// src/store.ts
function defaultStoreRoot2(env2 = process.env) {
  return (0, import_node_path4.resolve)(env2.CODEX_UNDO_HOME || env2.AGENT_DIFF_REVIEW_HOME || (0, import_node_path4.join)((0, import_node_os3.homedir)(), ".codex-undo"));
}
function atomicWrite2(path, data) {
  const tmp = `${path}.${process.pid}.${(0, import_node_crypto2.randomBytes)(4).toString("hex")}.tmp`;
  (0, import_node_fs4.writeFileSync)(tmp, data);
  (0, import_node_fs4.renameSync)(tmp, path);
}
function readJson(path, fallback) {
  try {
    return JSON.parse((0, import_node_fs4.readFileSync)(path, "utf8"));
  } catch {
    return fallback;
  }
}
var Store2 = class {
  constructor(projectRoot, storeRoot = defaultStoreRoot2()) {
    this.projectRoot = projectRoot;
    this.core = new Store(projectRoot, storeRoot);
    this.root = this.core.root;
    this.dir = this.core.dir;
    this.blobs = this.core.blobs;
    this.manifests = this.core.snaps;
    this.indexFile = this.core.indexFile;
    this.lockDir = this.core.lockDir;
    this.keptFile = (0, import_node_path4.join)(this.dir, "review-kept.json");
    this.commentsFile = (0, import_node_path4.join)(this.dir, "review-comments.json");
    this.reviewedFile = (0, import_node_path4.join)(this.dir, "reviewed.json");
  }
  projectRoot;
  core;
  root;
  dir;
  blobs;
  manifests;
  indexFile;
  lockDir;
  keptFile;
  commentsFile;
  reviewedFile;
  init() {
    this.core.init();
  }
  exists() {
    return this.core.exists();
  }
  withLock(fn, waitMs = 5e3) {
    return this.core.withLock(fn, waitMs);
  }
  blobPath(h) {
    return this.core.blobPath(h);
  }
  hasBlob(h) {
    return this.core.hasBlob(h);
  }
  putBlob(b, h = sha256(b)) {
    return this.core.putBlob(b, h);
  }
  getBlob(h) {
    return this.core.getBlob(h);
  }
  manifestPath(id) {
    return this.core.manifestPath(id);
  }
  hasManifest(id) {
    return this.core.hasManifest(id);
  }
  readManifest(id) {
    const m = this.core.readManifest(id);
    return { ...m, kind: m.kind === "turn" ? "prompt" : "manual" };
  }
  readIndex() {
    const turns = this.core.readTurns().filter((t) => !t.restore);
    const latestTurn = /* @__PURE__ */ new Map();
    for (const turn of turns) latestTurn.set(turn.snap, turn);
    return this.core.readIndex().filter((e) => e.kind !== "safety" && (e.kind !== "tool" || turns.some((t) => t.snap === e.id))).map((e) => {
      const turn = latestTurn.get(e.id);
      return { id: e.id, time: e.time, label: turn?.label ?? e.label, source: turn?.source ?? e.source, kind: turn ? "prompt" : e.kind === "turn" ? "prompt" : "manual", session: turn ? turn.session : e.session, turn: turn ? turn.turn : e.turn, files: e.files };
    });
  }
  readKept() {
    const raw = readJson(this.keptFile, {}), out = {};
    for (const [id, per] of Object.entries(raw)) if (this.hasManifest(Number(id))) out[id] = per;
    return out;
  }
  writeKept(k) {
    this.init();
    atomicWrite2(this.keptFile, JSON.stringify(k));
  }
  readReviewed() {
    const n = readJson(this.reviewedFile, {}).base;
    return typeof n === "number" && n >= 0 ? n : 0;
  }
  writeReviewed(base) {
    this.init();
    atomicWrite2(this.reviewedFile, JSON.stringify({ base, time: (/* @__PURE__ */ new Date()).toISOString() }) + "\n");
  }
  // Legacy helpers retained for internal data tests; no public comment route.
  readComments() {
    const c = readJson(this.commentsFile, []);
    return Array.isArray(c) ? c.filter((x) => x && typeof x.text === "string" && typeof x.path === "string") : [];
  }
  writeComments(c) {
    this.init();
    atomicWrite2(this.commentsFile, JSON.stringify(c) + "\n");
  }
  removeBaselines(ids) {
    const r = this.core.removeSnapshots(ids);
    this.writeKept(this.readKept());
    return { baselines: r.snapshots, blobs: r.blobs, bytes: r.bytes };
  }
  diskUsage() {
    return this.core.diskUsage().bytes;
  }
  logError(msg2) {
    this.core.logError(msg2);
  }
};

// ../codex-undo/src/snapshot.ts
var import_node_fs5 = require("node:fs");
var import_node_path5 = require("node:path");
function fingerprint(files) {
  const lines = Object.keys(files).sort().map((p) => `${p}\0${files[p].h}\0${files[p].m.toString(8)}`);
  return sha256(lines.join("\n"));
}
function compareFiles(from, to) {
  const c = { added: [], modified: [], deleted: [], modeOnly: [] };
  for (const [p, e] of Object.entries(to)) {
    const old = from[p];
    if (!old) c.added.push(p);
    else if (old.h !== e.h) c.modified.push(p);
    else if (old.m !== e.m) c.modeOnly.push(p);
  }
  for (const p of Object.keys(from)) if (!to[p]) c.deleted.push(p);
  for (const k of ["added", "modified", "deleted", "modeOnly"]) c[k].sort();
  return c;
}
function countChanges(c) {
  return c.added.length + c.modified.length + c.deleted.length + c.modeOnly.length;
}
function computeState(root, prev, limits, store, storeRoot = store?.root) {
  const scan = scanTree(root, limits, storeRoot);
  const files = {};
  const prevTime = prev ? Date.parse(prev.time) : 0;
  const skipped = [...scan.skipped];
  for (const [p, st] of scan.files) {
    const old = prev?.files[p];
    if (old && old.s === st.size && old.t === st.mtimeMs && old.m === st.mode && st.mtimeMs < prevTime - 2e3 && (!store || store.hasBlob(old.h))) {
      files[p] = { ...old };
      continue;
    }
    let buf;
    try {
      buf = (0, import_node_fs5.readFileSync)((0, import_node_path5.join)(root, p));
    } catch {
      skipped.push({ path: p, reason: "unreadable" });
      continue;
    }
    const h = sha256(buf);
    if (store) store.putBlob(buf, h);
    files[p] = { h, s: buf.length, t: st.mtimeMs, m: st.mode };
  }
  return { files, skipped, fp: fingerprint(files), bytes: scan.totalBytes };
}
function latestManifest(store) {
  const idx = store.readIndex();
  for (let i = idx.length - 1; i >= 0; i--) {
    if (store.hasManifest(idx[i].id)) return store.readManifest(idx[i].id);
  }
  return void 0;
}
function takeSnapshot(root, store, o) {
  store.init();
  const prev = latestManifest(store);
  const state = computeState(root, prev, o.limits ?? DEFAULT_LIMITS, store);
  const tooLarge = state.skipped.filter((s) => s.reason === "too-large").map((s) => s.path).sort();
  const changes = compareFiles(prev?.files ?? {}, state.files);
  const sameSkipped = prev ? JSON.stringify(prev.skipped) === JSON.stringify(tooLarge) : false;
  if (prev && !o.force && countChanges(changes) === 0 && sameSkipped) {
    return { id: prev.id, created: false, changes, skipped: state.skipped };
  }
  const id = store.nextId();
  const time = (/* @__PURE__ */ new Date()).toISOString();
  const m = {
    v: 1,
    id,
    time,
    label: o.label ?? "",
    source: o.source,
    kind: o.kind,
    session: o.session,
    turn: o.turn,
    fp: state.fp,
    files: state.files,
    skipped: tooLarge
  };
  const entry = {
    id,
    time,
    label: m.label,
    source: o.source,
    kind: o.kind,
    session: o.session,
    turn: o.turn,
    fp: state.fp,
    files: Object.keys(state.files).length,
    bytes: state.bytes,
    added: changes.added.length,
    modified: changes.modified.length + changes.modeOnly.length,
    deleted: changes.deleted.length
  };
  store.writeSnapshot(m, entry);
  return { id, created: true, changes, entry, skipped: state.skipped };
}

// src/baseline.ts
function takeBaseline(root, store, o) {
  assertLegacyIgnoreSafe(root);
  const r = takeSnapshot(root, store.core, { ...o, kind: o.kind === "prompt" ? "turn" : "manual", force: true });
  if (o.kind === "prompt") store.core.addTurn({ time: (/* @__PURE__ */ new Date()).toISOString(), source: o.source, session: o.session, turn: o.turn, label: o.label, snap: r.id });
  return store.readIndex().find((e) => e.id === r.id);
}
function chooseBaseline(list, mode = "unreviewed", pinned, reviewed = 0) {
  if (!list.length) return void 0;
  if (pinned !== void 0) {
    const p = list.find((b) => b.id === pinned);
    if (p) return p;
  }
  const sorted = [...list].sort((a, b) => a.id - b.id);
  const newest = sorted[sorted.length - 1];
  switch (mode) {
    case "oldest":
      return sorted[0];
    case "latestManual":
      return [...sorted].reverse().find((b) => b.kind === "manual") ?? newest;
    case "unreviewed":
      if (reviewed > 0) return sorted.find((b) => b.id >= reviewed) ?? newest;
      return chooseBaseline(sorted, "sessionStart");
    case "sessionStart": {
      if (!newest.session) return newest;
      let first = newest;
      for (let i = sorted.length - 1; i >= 0; i--) {
        if (sorted[i].session !== newest.session) break;
        first = sorted[i];
      }
      return first;
    }
    default:
      return newest;
  }
}
function effectiveFiles(m, kept) {
  const out = {};
  for (const [p, e] of Object.entries(m.files)) out[p] = e.h;
  for (const [p, k] of Object.entries(kept ?? {})) {
    if ("deleted" in k) delete out[p];
    else out[p] = k.h;
  }
  return out;
}
function compareHashes(base, cur, tooLargeNow = /* @__PURE__ */ new Set(), tooLargeBase = /* @__PURE__ */ new Set()) {
  const out = [];
  for (const [p, h] of Object.entries(cur)) {
    if (!(p in base)) out.push(tooLargeBase.has(p) ? { path: p, status: "modified", tooLarge: true } : { path: p, status: "added" });
    else if (base[p] !== h) out.push({ path: p, status: "modified" });
  }
  for (const p of Object.keys(base)) {
    if (p in cur) continue;
    if (tooLargeNow.has(p)) out.push({ path: p, status: "modified", tooLarge: true });
    else out.push({ path: p, status: "deleted" });
  }
  for (const p of tooLargeNow) if (!(p in base) && !tooLargeBase.has(p)) out.push({ path: p, status: "added", tooLarge: true });
  return out.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}
function changesSince(root, store, id, limits = DEFAULT_LIMITS) {
  assertLegacyIgnoreSafe(root);
  const m = store.readManifest(id);
  const base = effectiveFiles(m, store.readKept()[String(id)]);
  const canonical = { ...m, kind: m.kind === "prompt" ? "turn" : "manual" };
  const state = computeState(root, canonical, limits, void 0, store.root);
  const current = {};
  for (const [p, e] of Object.entries(state.files)) current[p] = e.h;
  const tooLargeNow = new Set(state.skipped.filter((s) => s.reason === "too-large").map((s) => s.path));
  const changes = compareHashes(base, current, tooLargeNow, new Set(m.skipped));
  const baseline = store.readIndex().find((b) => b.id === id) ?? { id, time: m.time, label: m.label, source: m.source, kind: m.kind, session: m.session, turn: m.turn, files: Object.keys(m.files).length };
  return { baseline, changes, current, base };
}
function baselineContent(store, id, path) {
  const m = store.readManifest(id);
  const accepted = store.readKept()[String(id)]?.[path];
  if (accepted && "h" in accepted && accepted.content !== void 0) {
    const b = Buffer.from(accepted.content, "base64");
    if (sha256(b) !== accepted.h) throw new Error("stored kept content is damaged");
    return b;
  }
  const h = effectiveFiles(m, store.readKept()[String(id)])[path];
  return h === void 0 ? void 0 : store.getBlob(h);
}
function keepContent(store, id, path, content) {
  store.withLock(() => {
    const kept = store.readKept();
    const per = kept[String(id)] ?? (kept[String(id)] = {});
    per[path] = content === void 0 ? { deleted: true } : { h: sha256(content), content: content.toString("base64") };
    store.writeKept(kept);
  });
}
function resetKept(store, id) {
  store.withLock(() => {
    const kept = store.readKept();
    delete kept[String(id)];
    store.writeKept(kept);
  });
}
function markReviewedIfClean(root, store, o) {
  if (o.mode !== "unreviewed" || o.pinned !== void 0 || o.changes > 0) return void 0;
  const kept = store.readKept()[String(o.id)];
  if (!kept || !Object.keys(kept).length) {
    if (store.readReviewed() === o.id) return void 0;
    store.withLock(() => store.writeReviewed(o.id));
    return o.id;
  }
  const b = store.withLock(() => {
    const nb = takeBaseline(root, store, { source: "review", kind: "manual", label: "review finished", limits: o.limits });
    store.writeReviewed(nb.id);
    return nb;
  }, 1e4);
  return b.id;
}

// src/diff.ts
function isBinary(buf) {
  const n = Math.min(buf.length, 8e3);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}
function splitKeep(text) {
  const out = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      out.push(text.slice(start, i + 1));
      start = i + 1;
    }
  }
  if (start < text.length) out.push(text.slice(start));
  return out;
}
function diffLines(a, b, maxCost = 4e6) {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const A = a.slice(pre, a.length - suf);
  const B = b.slice(pre, b.length - suf);
  const n = A.length, m = B.length, max = n + m;
  const head = a.slice(0, pre).map((line) => ({ op: " ", line }));
  const tail = a.slice(a.length - suf).map((line) => ({ op: " ", line }));
  if (max === 0) return [...head, ...tail];
  const off = max + 1;
  let v = new Int32Array(2 * max + 3);
  const trace = [];
  let cost = 0;
  let found = false;
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    cost += 2 * d + 3;
    if (cost > maxCost) return null;
    for (let k = -d; k <= d; k += 2) {
      let x2 = k === -d || k !== d && v[off + k - 1] < v[off + k + 1] ? v[off + k + 1] : v[off + k - 1] + 1;
      let y2 = x2 - k;
      while (x2 < n && y2 < m && A[x2] === B[y2]) {
        x2++;
        y2++;
      }
      v[off + k] = x2;
      if (x2 >= n && y2 >= m) {
        found = true;
        break;
      }
    }
  }
  const mid = [];
  let x = n, y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const t = trace[d];
    const get = (k2) => t[k2 + d + 1];
    const k = x - y;
    const prevK = k === -d || k !== d && get(k - 1) < get(k + 1) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : get(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      mid.push({ op: " ", line: A[x - 1] });
      x--;
      y--;
    }
    if (d > 0) {
      if (x === prevX) {
        mid.push({ op: "+", line: B[y - 1] });
        y--;
      } else {
        mid.push({ op: "-", line: A[x - 1] });
        x--;
      }
    }
  }
  mid.reverse();
  return [...head, ...mid, ...tail];
}

// src/hunks.ts
var import_node_crypto3 = require("node:crypto");
function hunksFromEdits(edits) {
  const hunks = [];
  const seen = /* @__PURE__ */ new Map();
  let a = 0, b = 0, i = 0;
  while (i < edits.length) {
    if (edits[i].op === " ") {
      a++;
      b++;
      i++;
      continue;
    }
    const aStart = a, bStart = b;
    const removed = [], added = [];
    while (i < edits.length && edits[i].op !== " ") {
      if (edits[i].op === "-") {
        removed.push(edits[i].line);
        a++;
      } else {
        added.push(edits[i].line);
        b++;
      }
      i++;
    }
    const key = (0, import_node_crypto3.createHash)("sha256").update(removed.join("") + "\0" + added.join("")).digest("hex").slice(0, 16);
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    hunks.push({ index: hunks.length, id: `${key}-${n}`, aStart, aLen: removed.length, bStart, bLen: added.length, removed, added });
  }
  return hunks;
}
function computeHunks(baseText, curText, maxCost) {
  const edits = diffLines(splitKeep(baseText), splitKeep(curText), maxCost);
  return edits ? hunksFromEdits(edits) : null;
}
function findHunk(hunks, id) {
  return hunks.find((h) => h.id === id);
}
function keepHunk(baseText, h) {
  const lines = splitKeep(baseText);
  return [...lines.slice(0, h.aStart), ...h.added, ...lines.slice(h.aStart + h.aLen)].join("");
}
function undoHunkEdit(curText, h) {
  const lines = splitKeep(curText);
  let start = 0;
  for (let i = 0; i < h.bStart && i < lines.length; i++) start += lines[i].length;
  let end = start;
  for (let i = h.bStart; i < h.bStart + h.bLen && i < lines.length; i++) end += lines[i].length;
  return { start, end, text: h.removed.join("") };
}
function hunkLine(h, lineCount) {
  return Math.max(0, Math.min(h.bStart, Math.max(0, lineCount - 1)));
}
function hunkStat(h) {
  return `+${h.bLen} -${h.aLen}`;
}
function lineStat(baseText, curText) {
  const hunks = computeHunks(baseText, curText);
  if (!hunks) return null;
  return hunks.reduce((s, h) => ({ added: s.added + h.bLen, removed: s.removed + h.aLen }), { added: 0, removed: 0 });
}

// src/model.ts
var import_node_path6 = require("node:path");
var SCHEME = "agent-diff-review";
function encodeBaselineQuery(root, id) {
  return new URLSearchParams({ root, b: String(id) }).toString();
}
function decodeBaselineQuery(query) {
  const q = new URLSearchParams(query);
  const root = q.get("root");
  const b = q.get("b");
  if (!root || !b) return void 0;
  if (b === "empty") return { root, id: "empty" };
  const id = Number(b);
  return Number.isInteger(id) && id > 0 ? { root, id } : void 0;
}
function relPath(root, abs) {
  const r = (0, import_node_path6.relative)((0, import_node_path6.resolve)(root), (0, import_node_path6.resolve)(abs));
  if (!r || r.startsWith("..") || (0, import_node_path6.isAbsolute)(r)) return void 0;
  return r.split(import_node_path6.sep).join("/");
}
function decodeText(buf) {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const bom = b.length >= 3 && b[0] === 239 && b[1] === 187 && b[2] === 191;
  const body = bom ? b.subarray(3) : b;
  const text = body.toString("utf8");
  return { text, bom, utf8: Buffer.from(text, "utf8").equals(body) };
}
function encodeText(text, bom) {
  const body = Buffer.from(text, "utf8");
  return bom ? Buffer.concat([Buffer.from([239, 187, 191]), body]) : body;
}
function planFileUndo(status, base, tooLarge = false) {
  if (tooLarge) return { action: "unavailable", reason: "the file is over the size limit, so no baseline copy was saved" };
  if (status === "added") return { action: "delete" };
  if (!base) return { action: "unavailable", reason: "the baseline copy is missing (it may have been pruned)" };
  return status === "deleted" ? { action: "create", content: base } : { action: "replace", content: base };
}
function statusBarText(count, hasBaseline) {
  if (!hasBaseline) return "$(diff) no agent baseline";
  return `$(diff) ${count} agent change${count === 1 ? "" : "s"}`;
}
function statusLetter(s) {
  return s === "added" ? "A" : s === "deleted" ? "D" : "M";
}
function changeDescription(path, status, stat, note) {
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  const parts = [statusLetter(status)];
  if (dir) parts.push(dir);
  if (note) parts.push(note);
  else if (stat) parts.push(`+${stat.added} -${stat.removed}`);
  return parts.join("  ");
}
function baselinePickLabel(b, now = Date.now()) {
  const t = Date.parse(b.time);
  const mins = Number.isNaN(t) ? 0 : Math.max(0, Math.round((now - t) / 6e4));
  const ago = mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
  return `#${b.id} ${ago} \xB7 ${b.source}${b.label ? " \xB7 " + b.label : ""}`;
}

// src/extension.ts
var CFG = "agentDiffReview";
function settings() {
  const c = vscode.workspace.getConfiguration(CFG);
  const mb = Math.max(0.1, c.get("maxFileSizeMB", 2));
  return {
    mode: c.get("baselineMode", "unreviewed"),
    limits: { ...DEFAULT_LIMITS, maxFileBytes: mb * 1024 * 1024 },
    autoRefresh: c.get("autoRefresh", true),
    codeLens: c.get("codeLens", true),
    saveAfterUndo: c.get("saveAfterUndo", true),
    storeRoot: c.get("storePath", "") || defaultStoreRoot2()
  };
}
var Project = class {
  constructor(root, storeRoot) {
    this.root = root;
    this.store = new Store2(root, storeRoot);
  }
  root;
  store;
  pinned;
  baseline;
  rows = [];
  error;
  get name() {
    return this.root.split(/[\\/]/).pop() || this.root;
  }
  refresh(s) {
    this.error = void 0;
    try {
      assertLegacyIgnoreSafe(this.root);
    } catch (e) {
      this.rows = [];
      this.error = e instanceof Error ? e.message : String(e);
      return;
    }
    const list = this.store.readIndex();
    this.baseline = chooseBaseline(list, s.mode, this.pinned, this.store.readReviewed());
    if (this.pinned !== void 0 && this.baseline?.id !== this.pinned) this.pinned = void 0;
    if (!this.baseline) {
      this.rows = [];
      return;
    }
    try {
      const set = changesSince(this.root, this.store, this.baseline.id, s.limits);
      this.rows = set.changes.map((ch) => this.withStat(ch));
      try {
        const marked = markReviewedIfClean(this.root, this.store, { mode: s.mode, pinned: this.pinned, changes: this.rows.length, id: this.baseline.id, limits: s.limits });
        if (marked !== void 0 && marked !== this.baseline.id) this.baseline = this.store.readIndex().find((b) => b.id === marked) ?? this.baseline;
      } catch {
      }
    } catch (e) {
      this.rows = [];
      this.error = e instanceof LimitError ? e.message : `could not read the changes: ${e.message}`;
    }
  }
  withStat(ch) {
    if (ch.tooLarge || !this.baseline) return { ...ch };
    try {
      const a = ch.status === "added" ? Buffer.alloc(0) : baselineContent(this.store, this.baseline.id, ch.path) ?? Buffer.alloc(0);
      const b = ch.status === "deleted" ? Buffer.alloc(0) : (0, import_node_fs6.readFileSync)((0, import_node_path7.join)(this.root, ch.path));
      if (isBinary(a) || isBinary(b)) return { ...ch, binary: true };
      return { ...ch, stat: lineStat(decodeText(a).text, decodeText(b).text) };
    } catch {
      return { ...ch };
    }
  }
  uri(path) {
    return vscode.Uri.file((0, import_node_path7.join)(this.root, ...path.split("/")));
  }
  baseUri(path, id = this.baseline?.id ?? "empty") {
    return vscode.Uri.from({ scheme: SCHEME, path: "/" + path, query: encodeBaselineQuery(this.root, id) });
  }
  row(path) {
    return this.rows.find((r) => r.path === path);
  }
};
var Review = class {
  projects = [];
  s = settings();
  changeTree = new vscode.EventEmitter();
  onDidChangeTreeData = this.changeTree.event;
  changeDoc = new vscode.EventEmitter();
  onDidChange = this.changeDoc.event;
  changeLenses = new vscode.EventEmitter();
  onDidChangeCodeLenses = this.changeLenses.event;
  status = vscode.window.createStatusBarItem("agentDiffReview.status", vscode.StatusBarAlignment.Left, 50);
  view;
  timer;
  watched = /* @__PURE__ */ new Set();
  constructor() {
    this.status.name = "Agent Changes";
    this.status.command = "agentDiffReview.changes.focus";
    this.loadProjects();
  }
  loadProjects() {
    this.s = settings();
    for (const f of this.watched) (0, import_node_fs6.unwatchFile)(f);
    this.watched.clear();
    const roots = /* @__PURE__ */ new Map();
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      if (folder.uri.scheme !== "file") continue;
      const root = findProjectRoot(folder.uri.fsPath);
      if (isTooBroad(root) || roots.has(root)) continue;
      const old = this.projects.find((p) => p.root === root && p.store.root === this.s.storeRoot);
      roots.set(root, old ?? new Project(root, this.s.storeRoot));
    }
    this.projects = [...roots.values()];
    for (const p of this.projects) {
      (0, import_node_fs6.watchFile)(p.store.indexFile, { interval: 1500 }, () => this.scheduleRefresh(200));
      this.watched.add(p.store.indexFile);
    }
    this.refresh();
  }
  dispose() {
    for (const f of this.watched) (0, import_node_fs6.unwatchFile)(f);
    this.status.dispose();
  }
  scheduleRefresh(ms = 750) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), ms);
  }
  onFileEvent(uri) {
    if (!this.s.autoRefresh || uri.scheme !== "file") return;
    if (this.projects.some((p) => relPath(p.root, uri.fsPath) !== void 0)) this.scheduleRefresh();
  }
  refresh() {
    this.s = settings();
    for (const p of this.projects) p.refresh(this.s);
    const count = this.projects.reduce((n, p) => n + p.rows.length, 0);
    const hasBaseline = this.projects.some((p) => p.baseline);
    this.status.text = statusBarText(count, hasBaseline);
    this.status.tooltip = hasBaseline ? "Files changed since the review baseline. Click to open Agent Changes." : 'No baseline yet: install the hooks or run "Agent Diff Review: Start Review Baseline Now".';
    if (this.projects.length) this.status.show();
    else this.status.hide();
    if (this.view) {
      const p = this.projects.length === 1 ? this.projects[0] : void 0;
      this.view.description = p?.baseline ? `since ${baselinePickLabel(p.baseline)}` : void 0;
      this.view.badge = count ? { value: count, tooltip: `${count} agent changes` } : void 0;
    }
    void vscode.commands.executeCommand("setContext", "agentDiffReview.hasChanges", count > 0);
    const active = vscode.window.activeTextEditor?.document.uri;
    void vscode.commands.executeCommand("setContext", "agentDiffReview.activeIsChanged", !!(active && this.target(active)));
    this.changeTree.fire(void 0);
    this.changeLenses.fire();
    for (const doc of vscode.workspace.textDocuments) if (doc.uri.scheme === SCHEME) this.changeDoc.fire(doc.uri);
  }
  // ---- tree ----
  getTreeItem(n) {
    if (n.kind === "info") {
      const t2 = new vscode.TreeItem(n.text);
      t2.command = n.command;
      return t2;
    }
    if (n.kind === "project") {
      const t2 = new vscode.TreeItem(n.project.name, vscode.TreeItemCollapsibleState.Expanded);
      t2.description = n.project.baseline ? `${n.project.rows.length} \xB7 since ${baselinePickLabel(n.project.baseline)}` : "no baseline";
      t2.contextValue = "agentProject";
      t2.iconPath = new vscode.ThemeIcon("repo");
      return t2;
    }
    const { row, project } = n;
    const t = new vscode.TreeItem(row.path.split("/").pop() ?? row.path);
    t.resourceUri = project.uri(row.path);
    t.description = changeDescription(row.path, row.status, row.stat, row.tooLarge ? "too large" : row.binary ? "binary" : void 0);
    t.tooltip = `${row.path} (${row.status} since baseline #${project.baseline?.id})`;
    t.contextValue = `agentChange.${row.status}`;
    if (row.status === "deleted") t.iconPath = new vscode.ThemeIcon("trash");
    t.command = { command: "agentDiffReview.openDiff", title: "Open Diff", arguments: [n] };
    return t;
  }
  getChildren(n) {
    if (!n) {
      if (!this.projects.length) return [{ kind: "info", text: "Open a folder to review agent changes." }];
      if (this.projects.length > 1) return this.projects.map((project) => ({ kind: "project", project }));
      return this.filesOf(this.projects[0]);
    }
    if (n.kind === "project") return this.filesOf(n.project);
    return [];
  }
  filesOf(p) {
    if (p.error) return [{ kind: "info", text: p.error }];
    if (!p.baseline) return [{ kind: "info", text: "No baseline yet. Click to start one, or install the hooks.", command: { command: "agentDiffReview.startBaseline", title: "Start" } }];
    if (!p.rows.length) return [{ kind: "info", text: "No changes since the baseline." }];
    const rows = p.rows.map((row) => ({ kind: "file", project: p, row }));
    if (!vscode.workspace.getConfiguration("diffEditor").get("codeLens", true)) rows.unshift({ kind: "info", text: "Hunk Keep/Undo needs diffEditor.codeLens. Open setting.", command: { command: "agentDiffReview.openRequiredSetting", title: "Open required setting" } });
    return rows;
  }
  // ---- baseline documents (left side of the diff) ----
  provideTextDocumentContent(uri) {
    const q = decodeBaselineQuery(uri.query);
    if (!q || q.id === "empty") return "";
    const p = this.projects.find((x) => x.root === q.root) ?? new Project(q.root, this.s.storeRoot);
    try {
      const buf = baselineContent(p.store, q.id, uri.path.replace(/^\//, ""));
      if (!buf) return "";
      return isBinary(buf) ? "(binary file: no text diff)" : decodeText(buf).text;
    } catch (e) {
      return `(baseline copy unavailable: ${e.message})`;
    }
  }
  // ---- lookups ----
  locate(uri) {
    if (uri.scheme === SCHEME) {
      const q = decodeBaselineQuery(uri.query);
      const project = q && this.projects.find((p) => p.root === q.root);
      return project ? { project, path: uri.path.replace(/^\//, "") } : void 0;
    }
    if (uri.scheme !== "file") return void 0;
    for (const project of this.projects) {
      const path = relPath(project.root, uri.fsPath);
      if (path !== void 0) return { project, path };
    }
    return void 0;
  }
  /** The file a command applies to: a tree node, a URI (editor title, explorer) or the active editor. */
  target(arg) {
    if (arg && typeof arg === "object" && arg.kind === "file") return { project: arg.project, row: arg.row };
    const uri = arg instanceof vscode.Uri ? arg : vscode.window.activeTextEditor?.document.uri;
    const loc = uri && this.locate(uri);
    const row = loc && loc.project.row(loc.path);
    return loc && row ? { project: loc.project, row } : void 0;
  }
  /** Baseline text, current document, and hunks for a file (undefined when hunks can't be used). */
  async hunksFor(project, path) {
    if (!project.baseline) return "no baseline";
    assertLegacyIgnoreSafe(project.root);
    const row = project.row(path);
    if (!row || row.status === "deleted") return "not a changed file";
    if (row.tooLarge || row.binary) return "binary or too-large files can only be kept or undone as a whole file";
    const buf = row.status === "added" ? Buffer.alloc(0) : baselineContent(project.store, project.baseline.id, path) ?? Buffer.alloc(0);
    const base = decodeText(buf);
    if (!base.utf8) return "the baseline copy is not UTF-8 text; keep or undo the whole file instead";
    const doc = await vscode.workspace.openTextDocument(project.uri(path));
    const currentText = doc.getText();
    const hunks = computeHunks(base.text, currentText);
    if (!hunks) return "the file is too large or too different to split into hunks";
    return { doc, base, hunks, baselineHash: sha256(encodeText(base.text, base.bom)), currentHash: sha256(Buffer.from(currentText, "utf8")) };
  }
  // ---- code lenses (Keep / Undo / Comment above each changed hunk, in the diff and normal editors) ----
  async provideCodeLenses(doc) {
    if (!this.s.codeLens || doc.uri.scheme !== "file") return [];
    const loc = this.locate(doc.uri);
    const row = loc && loc.project.row(loc.path);
    if (!loc || !row || !loc.project.baseline || row.status === "deleted" || row.tooLarge || row.binary) return [];
    assertLegacyIgnoreSafe(loc.project.root);
    const base = decodeText(row.status === "added" ? Buffer.alloc(0) : baselineContent(loc.project.store, loc.project.baseline.id, loc.path) ?? Buffer.alloc(0));
    if (!base.utf8) return [];
    const currentText = doc.getText();
    const hunks = computeHunks(base.text, currentText);
    if (!hunks) return [];
    const baselineHash = sha256(encodeText(base.text, base.bom));
    const currentHash = sha256(Buffer.from(currentText, "utf8"));
    const lenses = [];
    for (const h of hunks) {
      const range = new vscode.Range(hunkLine(h, doc.lineCount), 0, hunkLine(h, doc.lineCount), 0);
      const args = { root: loc.project.root, path: loc.path, id: loc.project.baseline.id, hunk: h.id, baselineHash, currentHash };
      lenses.push(
        new vscode.CodeLens(range, { title: `$(check) Keep`, tooltip: "Keep this change (it becomes part of the baseline)", command: "agentDiffReview.keepHunk", arguments: [args] }),
        new vscode.CodeLens(range, { title: `$(discard) Undo`, tooltip: "Put the baseline lines back (Ctrl+Z works)", command: "agentDiffReview.undoHunk", arguments: [args] }),
        new vscode.CodeLens(range, { title: `agent change ${hunkStat(h)}`, command: "" })
      );
    }
    return lenses;
  }
};
function msg(e) {
  return e instanceof Error ? e.message : String(e);
}
function activate(context) {
  const review = new Review();
  const view = vscode.window.createTreeView("agentDiffReview.changes", { treeDataProvider: review, showCollapseAll: false });
  review.view = view;
  const reg = (id, fn) => context.subscriptions.push(vscode.commands.registerCommand(id, async (...args) => {
    try {
      await fn(...args);
    } catch (e) {
      void vscode.window.showErrorMessage(`Agent Diff Review: ${msg(e)}`);
    }
  }));
  const watcher = vscode.workspace.createFileSystemWatcher("**/*");
  context.subscriptions.push(
    view,
    review,
    watcher,
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, review),
    vscode.languages.registerCodeLensProvider({ scheme: "file" }, review),
    watcher.onDidChange((u) => review.onFileEvent(u)),
    watcher.onDidCreate((u) => review.onFileEvent(u)),
    watcher.onDidDelete((u) => review.onFileEvent(u)),
    vscode.workspace.onDidChangeWorkspaceFolders(() => review.loadProjects()),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(CFG)) review.loadProjects();
    }),
    vscode.window.onDidChangeActiveTextEditor((ed) => {
      const t = ed && review.target(ed.document.uri);
      void vscode.commands.executeCommand("setContext", "agentDiffReview.activeIsChanged", !!t);
    })
  );
  const pickProject = async () => {
    if (review.projects.length <= 1) return review.projects[0];
    const p = await vscode.window.showQuickPick(review.projects.map((project) => ({ label: project.name, description: project.root, project })), { placeHolder: "Which project?" });
    return p?.project;
  };
  const save = async (doc) => {
    if (settings().saveAfterUndo && doc.isDirty) await doc.save();
  };
  reg("agentDiffReview.refresh", () => review.refresh());
  reg("agentDiffReview.openRequiredSetting", () => vscode.commands.executeCommand("workbench.action.openSettings", "diffEditor.codeLens"));
  reg("agentDiffReview.startBaseline", async () => {
    const p = await pickProject();
    if (!p) return;
    const s = settings();
    const b = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Window, title: "Saving review baseline" },
      async () => p.store.withLock(() => takeBaseline(p.root, p.store, { source: "vscode", kind: "manual", label: "started in the editor", limits: s.limits }), 1e4)
    );
    p.pinned = void 0;
    review.refresh();
    void vscode.window.showInformationMessage(`Review baseline #${b.id} saved (${b.files} files). Changes from now on show in Agent Changes.`);
  });
  reg("agentDiffReview.pickBaseline", async () => {
    const p = await pickProject();
    if (!p) return;
    const list = p.store.readIndex().reverse();
    if (!list.length) {
      void vscode.window.showInformationMessage("No baselines yet for this project.");
      return;
    }
    const items = [
      { label: "$(sync) Follow the setting", description: settings().mode, detail: "Use the newest baseline that matches agentDiffReview.baselineMode" },
      ...list.map((b) => ({ label: baselinePickLabel(b), description: b.id === p.baseline?.id ? "current" : void 0, id: b.id }))
    ];
    const pick = await vscode.window.showQuickPick(items, { placeHolder: "Review changes since which baseline?" });
    if (!pick) return;
    p.pinned = pick.id;
    review.refresh();
  });
  reg("agentDiffReview.openDiff", async (arg) => {
    const t = review.target(arg);
    const baseline = t?.project.baseline;
    if (!t || !baseline) return;
    const { project, row } = t;
    const left = row.status === "added" ? project.baseUri(row.path, "empty") : project.baseUri(row.path);
    const right = row.status === "deleted" ? project.baseUri(row.path, "empty") : project.uri(row.path);
    const title = `${row.path} (baseline #${baseline.id} \u2194 ${row.status === "deleted" ? "deleted" : "now"})`;
    await vscode.commands.executeCommand("vscode.diff", left, right, title, { preview: true });
  });
  const keepFile = async (project, row) => {
    if (!project.baseline) return;
    assertLegacyIgnoreSafe(project.root);
    let content;
    if (row.status !== "deleted") {
      const open = vscode.workspace.textDocuments.find((d) => d.uri.fsPath === project.uri(row.path).fsPath);
      const disk = (0, import_node_fs6.readFileSync)((0, import_node_path7.join)(project.root, row.path));
      content = open && open.isDirty ? encodeText(open.getText(), decodeText(disk).bom) : disk;
    }
    keepContent(project.store, project.baseline.id, row.path, content);
  };
  const undoFile = async (project, row) => {
    if (!project.baseline) return false;
    assertLegacyIgnoreSafe(project.root);
    const base = row.status === "added" ? void 0 : baselineContent(project.store, project.baseline.id, row.path);
    const plan = planFileUndo(row.status, base, row.tooLarge);
    const uri = project.uri(row.path);
    const edit = new vscode.WorkspaceEdit();
    if (plan.action === "unavailable") {
      void vscode.window.showWarningMessage(`Can't undo ${row.path}: ${plan.reason}.`);
      return false;
    }
    if (plan.action === "delete") edit.deleteFile(uri, { ignoreIfNotExists: true });
    else if (plan.action === "create") edit.createFile(uri, { overwrite: false, ignoreIfExists: false, contents: plan.content });
    else if (row.binary || !decodeText(plan.content).utf8) {
      await vscode.workspace.fs.writeFile(uri, plan.content);
      return true;
    } else {
      const doc = await vscode.workspace.openTextDocument(uri);
      edit.replace(uri, new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), decodeText(plan.content).text);
      const ok = await vscode.workspace.applyEdit(edit);
      if (ok) await save(doc);
      return ok;
    }
    return vscode.workspace.applyEdit(edit);
  };
  reg("agentDiffReview.keepFile", async (arg) => {
    const t = review.target(arg);
    if (!t) {
      void vscode.window.showInformationMessage("This file has no agent changes to keep.");
      return;
    }
    await keepFile(t.project, t.row);
    review.refresh();
  });
  reg("agentDiffReview.undoFile", async (arg) => {
    const t = review.target(arg);
    if (!t) {
      void vscode.window.showInformationMessage("This file has no agent changes to undo.");
      return;
    }
    if (t.row.status === "added") {
      const ok = await vscode.window.showWarningMessage(`Undo creating ${t.row.path}? The file will be deleted. This tool cannot bring a deleted new file back.`, { modal: true }, "Cancel", "Delete File");
      if (ok !== "Delete File") return;
    }
    await undoFile(t.project, t.row);
    review.refresh();
  });
  reg("agentDiffReview.keepAll", async () => {
    const n = review.projects.reduce((s, p) => s + p.rows.length, 0);
    if (!n) return;
    const ok = await vscode.window.showWarningMessage(`Keep all ${n} agent changes?`, { modal: true, detail: "They become part of the review baseline. Your files are not changed." }, "Keep All");
    if (ok !== "Keep All") return;
    for (const p of review.projects) for (const r of [...p.rows]) await keepFile(p, r);
    review.refresh();
  });
  reg("agentDiffReview.undoAll", async () => {
    const n = review.projects.reduce((s, p) => s + p.rows.length, 0);
    if (!n) return;
    const created = review.projects.flatMap((p) => p.rows.filter((r) => r.status === "added").map((r) => p.uri(r.path).fsPath));
    const ok = await vscode.window.showWarningMessage(`Undo all ${n} agent changes?`, {
      modal: true,
      detail: `Every changed file goes back to the baseline.${created.length ? `
Files created since the baseline will be deleted:
${created.join("\n")}
This tool cannot bring a deleted new file back.` : ""} Text edits can be undone with Ctrl+Z in each file.`
    }, "Cancel", "Undo All");
    if (ok !== "Undo All") return;
    let failed = 0;
    for (const p of review.projects) for (const r of [...p.rows]) if (!await undoFile(p, r)) failed++;
    review.refresh();
    if (failed) void vscode.window.showWarningMessage(`${failed} file(s) could not be undone.`);
  });
  reg("agentDiffReview.resetKept", async () => {
    const p = await pickProject();
    if (!p?.baseline) return;
    resetKept(p.store, p.baseline.id);
    review.refresh();
  });
  const hunkTarget = async (a) => {
    const project = review.projects.find((p) => p.root === a.root);
    if (!project || project.baseline?.id !== a.id) throw new Error("the review baseline changed; try again");
    const r = await review.hunksFor(project, a.path);
    if (typeof r === "string") throw new Error(r);
    if (a.baselineHash !== r.baselineHash || a.currentHash !== r.currentHash) {
      review.refresh();
      throw new Error("that change is no longer there in the reviewed file state; the file or baseline changed and the lenses have been refreshed");
    }
    const h = findHunk(r.hunks, a.hunk);
    if (!h) {
      review.refresh();
      throw new Error("that change is no longer there (the file changed); the lenses have been refreshed");
    }
    return { project, ...r, h };
  };
  reg("agentDiffReview.keepHunk", async (a) => {
    const t = await hunkTarget(a);
    keepContent(t.project.store, a.id, a.path, encodeText(keepHunk(t.base.text, t.h), t.base.bom));
    review.refresh();
  });
  reg("agentDiffReview.undoHunk", async (a) => {
    const t = await hunkTarget(a);
    const e = undoHunkEdit(t.doc.getText(), t.h);
    const edit = new vscode.WorkspaceEdit();
    edit.replace(t.doc.uri, new vscode.Range(t.doc.positionAt(e.start), t.doc.positionAt(e.end)), e.text);
    if (await vscode.workspace.applyEdit(edit)) await save(t.doc);
    review.refresh();
  });
  reg("agentDiffReview.setupHooks", async () => {
    const cmd = `node "${context.asAbsolutePath("dist/cli.js")}" install-hooks`;
    const pick = await vscode.window.showInformationMessage(
      `Baselines are saved by Claude Code and Codex hooks. Run "${cmd}" in a terminal to see the config, then add --write to install it (a backup is made first). For Codex, trust the hooks with /hooks.`,
      "Copy Command"
    );
    if (pick === "Copy Command") await vscode.env.clipboard.writeText(cmd);
  });
  let autoOpened = false;
  const openAvailable = async () => {
    if (autoOpened) return;
    review.refresh();
    const project = review.projects.find((p) => p.baseline && p.rows.length);
    if (project) {
      autoOpened = true;
      await vscode.commands.executeCommand("agentDiffReview.openDiff", { kind: "file", project, row: project.rows[0] });
    }
  };
  context.subscriptions.push(view.onDidChangeVisibility((e) => {
    if (e.visible) void openAvailable();
  }));
  void openAvailable();
}
function deactivate() {
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  activate,
  deactivate
});
