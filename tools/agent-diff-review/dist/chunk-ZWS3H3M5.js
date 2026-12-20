import {
  scanTree
} from "./chunk-GLARKLOL.js";

// src/scan.ts
import { existsSync } from "node:fs";
import { join } from "node:path";
var LEGACY_IGNORE_FILE = ".agent-diff-review-ignore";
var CANONICAL_IGNORE_FILE = ".codex-undo-ignore";
var LegacyIgnoreMigrationError = class extends Error {
  constructor(root) {
    super(`legacy project ignore file "${join(root, LEGACY_IGNORE_FILE)}" is present. Diff Review is fail-closed: merge its intended rules into "${CANONICAL_IGNORE_FILE}", then remove the legacy file before capture or status/diff can continue. Old ~/.agent-diff-review stores are separate and are not migrated automatically.`);
    this.name = "LegacyIgnoreMigrationError";
  }
};
function assertLegacyIgnoreSafe(root) {
  if (existsSync(join(root, LEGACY_IGNORE_FILE))) throw new LegacyIgnoreMigrationError(root);
}
function scanTree2(root, limits, storeDir) {
  assertLegacyIgnoreSafe(root);
  return scanTree(root, limits, storeDir);
}

export {
  LEGACY_IGNORE_FILE,
  CANONICAL_IGNORE_FILE,
  LegacyIgnoreMigrationError,
  assertLegacyIgnoreSafe,
  scanTree2 as scanTree
};
