import { daysBetween, matchesAny } from './util.js';
import { SEVERITY_ORDER } from './risk.js';
export function compare(items, lock) {
    const out = [];
    const entries = lock?.items ?? {};
    for (const item of items) {
        const entry = entries[item.id];
        out.push({ id: item.id, item, entry, status: !entry ? 'new' : entry.hash === item.hash ? 'unchanged' : 'changed' });
    }
    const ids = new Set(items.map(i => i.id));
    for (const id of Object.keys(entries).sort())
        if (!ids.has(id))
            out.push({ id, status: 'removed', entry: entries[id] });
    return out;
}
/** Risk findings in the item that the lockfile has not seen (all of them for a new item). */
export function newRisks(item, entry) {
    const known = new Set(entry?.signals ?? []);
    const seen = new Set();
    return (item.findings ?? [])
        .filter(f => !known.has(f.key))
        .filter(f => (seen.has(f.key + f.file) ? false : (seen.add(f.key + f.file), true)))
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
export function newHosts(item, entry) {
    const known = new Set(entry?.signals ?? []);
    return item.signals.filter(s => s.startsWith('host:') && !known.has(s)).map(s => s.slice(5));
}
function riskSummary(item, entry) {
    const risks = newRisks(item, entry);
    const parts = [];
    const byRule = new Map();
    for (const r of risks)
        byRule.set(r.rule, { n: (byRule.get(r.rule)?.n ?? 0) + 1, sev: r.severity });
    for (const [rule, { n, sev }] of byRule)
        parts.push(`${rule}${n > 1 ? ` x${n}` : ''} (${sev})`);
    const hosts = newHosts(item, entry);
    if (hosts.length)
        parts.push(`new host${hosts.length > 1 ? 's' : ''} ${hosts.slice(0, 3).join(', ')}${hosts.length > 3 ? '…' : ''}`);
    const caps = item.capabilities;
    const old = entry?.capabilities ?? { hooks: [], allowedTools: [], mcpServers: [] };
    const added = (a, b) => a.filter(x => !b.includes(x));
    const h = added(caps.hooks, old.hooks ?? []).length;
    const t = added(caps.allowedTools, old.allowedTools ?? []).length;
    const m = added(caps.mcpServers, old.mcpServers ?? []).length;
    if (h)
        parts.push(`${h} new hook${h > 1 ? 's' : ''}`);
    if (t)
        parts.push(`${t} new allowed tool${t > 1 ? 's' : ''}`);
    if (m)
        parts.push(`${m} new MCP server${m > 1 ? 's' : ''}`);
    return parts.length ? 'flags: ' + parts.join(', ') : 'no risky additions found';
}
function filesSummary(item, entry) {
    const a = entry?.files ?? {};
    const b = item.files ?? {};
    let added = 0, removed = 0, changed = 0;
    for (const k of Object.keys(b))
        if (!(k in a))
            added++;
        else if (a[k] !== b[k])
            changed++;
    for (const k of Object.keys(a))
        if (!(k in b))
            removed++;
    const parts = [];
    if (changed)
        parts.push(`${changed} changed`);
    if (added)
        parts.push(`${added} added`);
    if (removed)
        parts.push(`${removed} removed`);
    return parts.length ? `files: ${parts.join(', ')}` : '';
}
export function versionText(v, ref) {
    return [v, ref ? ref.slice(0, 12) : ''].filter(Boolean).join(' ') || '';
}
export function runCheck(items, lock, policy, opts) {
    const findings = [];
    const changes = compare(items, lock);
    const counts = { new: 0, changed: 0, removed: 0, unchanged: 0, ignored: 0 };
    const lvl = (fail) => (fail ? 'error' : 'warn');
    let ageNotChecked = 0;
    for (const c of changes) {
        if (matchesAny(c.id, policy.ignore)) {
            counts.ignored++;
            continue;
        }
        counts[c.status]++;
        const item = c.item;
        if (c.status === 'new' && item) {
            const v = versionText(item.version, item.ref);
            const risk = riskSummary(item, undefined);
            const what = item.kind === 'mcp' ? `: ${item.launch?.display ?? ''}` : v ? ` (${v})` : '';
            findings.push({ level: lvl(policy.failOnNew), code: 'new', id: c.id, path: item.path, message: `not in the lockfile${what}${item.kind === 'mcp' && risk.startsWith('no risky') ? '' : `; ${risk}`}` });
        }
        else if (c.status === 'changed' && item && c.entry) {
            const from = versionText(c.entry.version, c.entry.ref);
            const to = versionText(item.version, item.ref);
            const ver = from !== to ? `${from || '?'} -> ${to || '?'}; ` : '';
            const files = filesSummary(item, c.entry);
            findings.push({ level: lvl(policy.failOnChanged), code: 'changed', id: c.id, path: item.path, message: `hash changed; ${ver}${files ? files + '; ' : ''}${riskSummary(item, c.entry)}` });
        }
        else if (c.status === 'removed' && c.entry) {
            findings.push({ level: lvl(policy.failOnRemoved), code: 'removed', id: c.id, path: c.entry.path, message: 'in the lockfile but not found' });
        }
        if (!item)
            continue;
        // Pinning.
        if (item.kind === 'mcp' && item.pin && !item.disabled) {
            const p = item.pin;
            const what = item.launch?.display ?? '';
            if (p.status === 'unpinned')
                findings.push({ level: lvl(policy.requirePinnedMcp), code: 'unpinned', id: c.id, path: item.path, message: `${what} — ${p.reason}` });
            else if (p.status === 'tag')
                findings.push({ level: lvl(policy.requireDockerDigest), code: 'docker-tag', id: c.id, path: item.path, message: `${what} — ${p.reason}` });
            else if (p.status === 'remote' && !policy.allowRemoteMcp)
                findings.push({ level: 'error', code: 'remote', id: c.id, path: item.path, message: `remote MCP server ${what} (policy allowRemoteMcp is false)` });
        }
        for (const b of item.bundledPins ?? []) {
            if (b.pin.status === 'unpinned')
                findings.push({ level: 'warn', code: 'bundled-unpinned', id: c.id, path: item.path, message: `bundles MCP server "${b.name}" launched unpinned: ${b.display} — ${b.pin.reason}` });
        }
        if (item.kind === 'marketplace' && item.autoUpdate) {
            findings.push({ level: policy.allowAutoUpdate ? 'info' : 'error', code: 'auto-update', id: c.id, path: item.path, message: 'auto-update is on: Claude Code updates its plugins in the background (check shows each update as changed)' });
        }
        if (item.kind === 'marketplace-ref' && item.pin?.status === 'unpinned') {
            findings.push({ level: policy.requirePinnedMarketplaces ? 'error' : 'warn', code: 'unpinned-marketplace', id: c.id, path: item.path, message: `${item.source ?? 'marketplace'} — ${item.pin.reason}` });
        }
        if (item.hash === 'missing')
            findings.push({ level: 'warn', code: 'missing', id: c.id, path: item.path, message: 'install record points to a folder that does not exist' });
        // Minimum age.
        if (policy.minAgeDays > 0 && policy.minAgeAppliesTo.includes(item.kind) && !matchesAny(c.id, policy.minAgeExempt)) {
            if (item.kind === 'mcp') {
                if (item.pin?.runner === 'npm' || item.pin?.runner === 'pypi') {
                    const age = opts.ages?.get(c.id);
                    if (!opts.online || !age)
                        ageNotChecked++;
                    else if (age.error)
                        findings.push({ level: 'warn', code: 'age-unknown', id: c.id, path: item.path, message: `could not get the publish time of ${age.package}: ${age.error}` });
                    else if (age.published) {
                        const days = daysBetween(new Date(age.published), opts.now);
                        if (days < policy.minAgeDays) {
                            findings.push({ level: 'error', code: 'too-new', id: c.id, path: item.path, message: `${age.package}@${age.version} was published ${fmtDays(days)} ago (${age.published.slice(0, 10)}); policy minAgeDays is ${policy.minAgeDays}${age.note ? `; ${age.note}` : ''}` });
                        }
                    }
                }
            }
            else if (c.status === 'unchanged' && c.entry?.firstSeen) {
                const days = daysBetween(new Date(c.entry.firstSeen), opts.now);
                if (days < policy.minAgeDays) {
                    const ready = new Date(new Date(c.entry.firstSeen).getTime() + policy.minAgeDays * 86_400_000).toISOString().slice(0, 10);
                    findings.push({ level: 'error', code: 'too-new', id: c.id, path: item.path, message: `first seen ${fmtDays(days)} ago (${c.entry.firstSeen.slice(0, 10)}); policy minAgeDays is ${policy.minAgeDays}, so it passes on ${ready}` });
                }
            }
        }
    }
    if (ageNotChecked) {
        findings.push({ level: 'info', code: 'age-not-checked', id: '*', message: `age not checked for ${ageNotChecked} npm/PyPI-launched MCP server${ageNotChecked > 1 ? 's' : ''} (add --online to look up publish times)` });
    }
    const order = { error: 0, warn: 1, info: 2 };
    findings.sort((a, b) => order[a.level] - order[b.level] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return {
        findings,
        changes,
        counts,
        errors: findings.filter(f => f.level === 'error').length,
        warnings: findings.filter(f => f.level === 'warn').length,
    };
}
export function fmtDays(d) {
    if (d < 1)
        return `${Math.max(0, Math.round(d * 24))} hours`;
    const n = Math.floor(d);
    return `${n} day${n === 1 ? '' : 's'}`;
}
