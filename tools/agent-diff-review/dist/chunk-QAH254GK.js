import {
  Store,
  projectKey,
  sha256
} from "./chunk-EYEKMRHZ.js";

// src/store.ts
import { randomBytes } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
function defaultStoreRoot(env = process.env) {
  return resolve(env.CODEX_UNDO_HOME || env.AGENT_DIFF_REVIEW_HOME || join(homedir(), ".codex-undo"));
}
function projectKey2(root) {
  return projectKey(root);
}
function atomicWrite(path, data) {
  const tmp = `${path}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, path);
}
function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}
var Store2 = class {
  constructor(projectRoot, storeRoot = defaultStoreRoot()) {
    this.projectRoot = projectRoot;
    this.core = new Store(projectRoot, storeRoot);
    this.root = this.core.root;
    this.dir = this.core.dir;
    this.blobs = this.core.blobs;
    this.manifests = this.core.snaps;
    this.indexFile = this.core.indexFile;
    this.lockDir = this.core.lockDir;
    this.keptFile = join(this.dir, "review-kept.json");
    this.commentsFile = join(this.dir, "review-comments.json");
    this.reviewedFile = join(this.dir, "reviewed.json");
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
    atomicWrite(this.keptFile, JSON.stringify(k));
  }
  readReviewed() {
    const n = readJson(this.reviewedFile, {}).base;
    return typeof n === "number" && n >= 0 ? n : 0;
  }
  writeReviewed(base) {
    this.init();
    atomicWrite(this.reviewedFile, JSON.stringify({ base, time: (/* @__PURE__ */ new Date()).toISOString() }) + "\n");
  }
  // Legacy helpers retained for internal data tests; no public comment route.
  readComments() {
    const c = readJson(this.commentsFile, []);
    return Array.isArray(c) ? c.filter((x) => x && typeof x.text === "string" && typeof x.path === "string") : [];
  }
  writeComments(c) {
    this.init();
    atomicWrite(this.commentsFile, JSON.stringify(c) + "\n");
  }
  removeBaselines(ids) {
    const r = this.core.removeSnapshots(ids);
    this.writeKept(this.readKept());
    return { baselines: r.snapshots, blobs: r.blobs, bytes: r.bytes };
  }
  diskUsage() {
    return this.core.diskUsage().bytes;
  }
  logError(msg) {
    this.core.logError(msg);
  }
};

export {
  defaultStoreRoot,
  projectKey2 as projectKey,
  atomicWrite,
  Store2 as Store
};
