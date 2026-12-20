import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Item, Kind, Capabilities } from './inventory.js';
import { PinStatus } from './pin.js';
import { isObject, readJson, sortKeys, VERSION } from './util.js';

export interface Policy {
  /** Wait this many days before trusting a new or updated item (0 turns it off). */
  minAgeDays: number;
  /** Kinds the minimum age applies to. MCP servers are checked against npm / PyPI publish times with --online. */
  minAgeAppliesTo: Kind[];
  /** Fail on MCP servers launched without an exact version (npx foo, foo@latest, uvx foo, docker :latest). */
  requirePinnedMcp: boolean;
  /** Fail on Docker images pinned by tag instead of @sha256 digest. */
  requireDockerDigest: boolean;
  /** Allow remote (URL) MCP servers, whose version you cannot pin. */
  allowRemoteMcp: boolean;
  /** Allow marketplaces with auto-update on (each update will still show as changed). */
  allowAutoUpdate: boolean;
  /** Fail on project marketplace declarations without a commit sha. */
  requirePinnedMarketplaces: boolean;
  failOnNew: boolean;
  failOnChanged: boolean;
  failOnRemoved: boolean;
  /** Item ids (globs, * matches anything) that check skips. */
  ignore: string[];
  /** Item ids (globs) the minimum age does not apply to. */
  minAgeExempt: string[];
}

export const DEFAULT_POLICY: Policy = {
  minAgeDays: 7,
  minAgeAppliesTo: ['plugin', 'marketplace', 'mcp'],
  requirePinnedMcp: true,
  requireDockerDigest: false,
  allowRemoteMcp: true,
  allowAutoUpdate: true,
  requirePinnedMarketplaces: false,
  failOnNew: true,
  failOnChanged: true,
  failOnRemoved: true,
  ignore: [],
  minAgeExempt: [],
};

export interface LockEntry {
  agent: string;
  kind: Kind;
  scope: string;
  name: string;
  path: string;
  version?: string;
  ref?: string;
  source?: string;
  hash: string;
  files?: Record<string, string>;
  launch?: Item['launch'];
  pin?: { status: PinStatus; runner?: string; package?: string; version?: string };
  autoUpdate?: boolean;
  capabilities: Capabilities;
  signals: string[];
  /** When this exact content was first seen (best evidence: file times, install record, earlier lock). */
  firstSeen: string;
  /** When it was written to the lockfile. */
  lockedAt: string;
}

export interface Lockfile {
  lockfileVersion: 1;
  generatedBy: string;
  scope: 'project' | 'global';
  /** Absent in older locks, which used inclusive global inventories. */
  inventory?: { includeLocal: boolean };
  policy: Partial<Policy>;
  items: Record<string, LockEntry>;
}

export const LOCK_NAME = 'agent-lock.json';
export const CONFIG_NAME = 'agent-lock.config.json';

export function globalDir(home: string, env: NodeJS.ProcessEnv, homeGiven: boolean): string {
  const base = !homeGiven && env.XDG_CONFIG_HOME ? env.XDG_CONFIG_HOME : join(home, '.config');
  return join(base, 'agent-lockfile');
}

export function readLockfile(path: string): Lockfile | undefined | 'invalid' {
  const j = readJson(path);
  if (j === undefined) return undefined;
  if (!isObject(j) || !isObject(j.items)) return 'invalid';
  return {
    lockfileVersion: 1,
    generatedBy: String(j.generatedBy ?? ''),
    scope: j.scope === 'global' ? 'global' : 'project',
    inventory: isObject(j.inventory) && typeof j.inventory.includeLocal === 'boolean' ? { includeLocal: j.inventory.includeLocal } : undefined,
    policy: isObject(j.policy) ? j.policy : {},
    items: j.items,
  };
}

/** Policy from the lockfile, overridden by agent-lock.config.json next to it ({ "policy": {...} } or the policy itself). */
export function effectivePolicy(lock: Lockfile | undefined, configPath: string): { policy: Policy; configUsed: boolean } {
  const cfg = readJson(configPath);
  const fromCfg = isObject(cfg) ? (isObject(cfg.policy) ? cfg.policy : cfg) : {};
  const merged: Record<string, any> = { ...DEFAULT_POLICY };
  for (const src of [lock?.policy ?? {}, fromCfg]) {
    for (const [k, v] of Object.entries(src)) {
      if (!(k in DEFAULT_POLICY)) continue;
      const def = (DEFAULT_POLICY as any)[k];
      if (typeof def === 'number' && typeof v === 'number' && v >= 0) merged[k] = v;
      else if (typeof def === 'boolean' && typeof v === 'boolean') merged[k] = v;
      else if (Array.isArray(def) && Array.isArray(v)) merged[k] = v.map(String);
    }
  }
  return { policy: merged as Policy, configUsed: isObject(cfg) };
}

export function entryFromItem(item: Item, prev: LockEntry | undefined, now: Date): LockEntry {
  let firstSeen: string;
  if (prev && prev.hash === item.hash) firstSeen = prev.firstSeen;
  else {
    let t = Math.min(now.getTime(), item.contentTime ?? now.getTime());
    // A changed item cannot have had this content before the previous lock saw something else.
    if (prev?.lockedAt) {
      const before = new Date(prev.lockedAt).getTime();
      if (Number.isFinite(before)) t = Math.max(t, Math.min(before, now.getTime()));
    }
    firstSeen = new Date(t).toISOString();
  }
  return sortKeys({
    agent: item.agent,
    kind: item.kind,
    scope: item.scope,
    name: item.name,
    path: item.path,
    version: item.version,
    ref: item.ref,
    source: item.source,
    hash: item.hash,
    files: item.files && Object.keys(item.files).length ? item.files : undefined,
    launch: item.launch,
    pin: item.pin ? { status: item.pin.status, runner: item.pin.runner, package: item.pin.package, version: item.pin.version || undefined } : undefined,
    autoUpdate: item.autoUpdate,
    capabilities: item.capabilities,
    signals: item.signals,
    firstSeen,
    lockedAt: prev && prev.hash === item.hash ? prev.lockedAt : now.toISOString(),
  });
}

export function newLockfile(scope: 'project' | 'global'): Lockfile {
  return { lockfileVersion: 1, generatedBy: `agent-lockfile ${VERSION}`, scope, policy: { ...DEFAULT_POLICY }, items: {} };
}

export function writeLockfile(path: string, lock: Lockfile): void {
  const out = {
    lockfileVersion: 1,
    generatedBy: `agent-lockfile ${VERSION}`,
    scope: lock.scope,
    inventory: lock.inventory,
    policy: lock.policy,
    items: sortKeys(lock.items),
  };
  mkdirSync(dirname(path), { recursive: true });
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(out, null, 2) + '\n');
  renameSync(tmp, path);
}
