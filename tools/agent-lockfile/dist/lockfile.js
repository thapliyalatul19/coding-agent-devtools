import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isObject, readJson, sortKeys, VERSION } from './util.js';
export const DEFAULT_POLICY = {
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
export const LOCK_NAME = 'agent-lock.json';
export const CONFIG_NAME = 'agent-lock.config.json';
export function globalDir(home, env, homeGiven) {
    const base = !homeGiven && env.XDG_CONFIG_HOME ? env.XDG_CONFIG_HOME : join(home, '.config');
    return join(base, 'agent-lockfile');
}
export function readLockfile(path) {
    const j = readJson(path);
    if (j === undefined)
        return undefined;
    if (!isObject(j) || !isObject(j.items))
        return 'invalid';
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
export function effectivePolicy(lock, configPath) {
    const cfg = readJson(configPath);
    const fromCfg = isObject(cfg) ? (isObject(cfg.policy) ? cfg.policy : cfg) : {};
    const merged = { ...DEFAULT_POLICY };
    for (const src of [lock?.policy ?? {}, fromCfg]) {
        for (const [k, v] of Object.entries(src)) {
            if (!(k in DEFAULT_POLICY))
                continue;
            const def = DEFAULT_POLICY[k];
            if (typeof def === 'number' && typeof v === 'number' && v >= 0)
                merged[k] = v;
            else if (typeof def === 'boolean' && typeof v === 'boolean')
                merged[k] = v;
            else if (Array.isArray(def) && Array.isArray(v))
                merged[k] = v.map(String);
        }
    }
    return { policy: merged, configUsed: isObject(cfg) };
}
export function entryFromItem(item, prev, now) {
    let firstSeen;
    if (prev && prev.hash === item.hash)
        firstSeen = prev.firstSeen;
    else {
        let t = Math.min(now.getTime(), item.contentTime ?? now.getTime());
        // A changed item cannot have had this content before the previous lock saw something else.
        if (prev?.lockedAt) {
            const before = new Date(prev.lockedAt).getTime();
            if (Number.isFinite(before))
                t = Math.max(t, Math.min(before, now.getTime()));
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
export function newLockfile(scope) {
    return { lockfileVersion: 1, generatedBy: `agent-lockfile ${VERSION}`, scope, policy: { ...DEFAULT_POLICY }, items: {} };
}
export function writeLockfile(path, lock) {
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
