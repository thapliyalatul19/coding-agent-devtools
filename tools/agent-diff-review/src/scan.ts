import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { scanTree as canonicalScanTree, type Limits, type ScanResult } from '../../codex-undo/src/scan.js';

export * from '../../codex-undo/src/scan.js';

export const LEGACY_IGNORE_FILE = '.agent-diff-review-ignore';
export const CANONICAL_IGNORE_FILE = '.codex-undo-ignore';

/** Raised before any snapshot/current-tree read when the old adapter rule file is present. */
export class LegacyIgnoreMigrationError extends Error {
  constructor(root: string) {
    super(`legacy project ignore file "${join(root, LEGACY_IGNORE_FILE)}" is present. Diff Review is fail-closed: merge its intended rules into "${CANONICAL_IGNORE_FILE}", then remove the legacy file before capture or status/diff can continue. Old ~/.agent-diff-review stores are separate and are not migrated automatically.`);
    this.name = 'LegacyIgnoreMigrationError';
  }
}

/** The old rule file cannot be silently dropped when the canonical scanner is used. */
export function assertLegacyIgnoreSafe(root: string): void {
  if (existsSync(join(root, LEGACY_IGNORE_FILE))) throw new LegacyIgnoreMigrationError(root);
}

/** Adapter scan entry point: preserve the canonical scanner while enforcing migration safety. */
export function scanTree(root: string, limits?: Limits, storeDir?: string): ScanResult {
  assertLegacyIgnoreSafe(root);
  return canonicalScanTree(root, limits, storeDir);
}
