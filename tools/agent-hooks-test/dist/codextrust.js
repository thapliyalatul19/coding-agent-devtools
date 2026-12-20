// Codex trust record: Codex runs a non-managed hook only when config.toml holds
// [hooks.state.'<source file>:<event label>:<group index>:<handler index>'] with a trusted_hash equal to the
// hook's current hash. The hash rule below is read from Codex's public source (openai/codex, tag rust-v0.178.0:
// codex-rs/hooks/src/engine/discovery.rs hook_hash and codex-rs/config/src/fingerprint.rs version_for_toml) and was
// checked against a real ~/.codex/config.toml: 13 of 13 recorded hashes reproduced.
import { createHash } from 'node:crypto';
export const CODEX_TRUST_RULE_VERSION = '0.178.0';
const LABEL = {
    PreToolUse: 'pre_tool_use', PermissionRequest: 'permission_request', PostToolUse: 'post_tool_use',
    PreCompact: 'pre_compact', PostCompact: 'post_compact', PreModelRequest: 'pre_model_request',
    PostModelRequest: 'post_model_request', SessionStart: 'session_start', SessionEnd: 'session_end',
    UserPromptSubmit: 'user_prompt_submit', SubagentStart: 'subagent_start', SubagentStop: 'subagent_stop',
    Stop: 'stop', Interrupt: 'interrupt',
};
const NO_MATCHER = new Set(['PreModelRequest', 'PostModelRequest', 'UserPromptSubmit', 'Stop', 'Interrupt']);
const CONTEXT_EVENTS = new Set(['PreToolUse', 'PostToolUse', 'SessionStart', 'UserPromptSubmit', 'SubagentStart']);
const DEFAULT_CONTEXT_LIMIT = 2500;
export function codexEventLabel(event) {
    return LABEL[event];
}
function sortDeep(v) {
    if (Array.isArray(v))
        return v.map(sortDeep);
    if (v && typeof v === 'object')
        return Object.fromEntries(Object.keys(v).sort().map(k => [k, sortDeep(v[k])]));
    return v;
}
/** The hash Codex stores as trusted_hash for a command hook; undefined for handlers it does not hash this way. */
export function codexHookHash(event, matcher, raw, platform) {
    const label = LABEL[event];
    if (!label || raw.type !== 'command' || typeof raw.command !== 'string')
        return undefined;
    const winCmd = typeof raw.commandWindows === 'string' ? raw.commandWindows : typeof raw.command_windows === 'string' ? raw.command_windows : undefined;
    const command = platform === 'win32' && winCmd !== undefined ? winCmd : raw.command;
    if (!command.trim())
        return undefined;
    const t = typeof raw.timeout === 'number' && Number.isInteger(raw.timeout) && raw.timeout >= 0 ? raw.timeout : undefined;
    if (raw.timeout !== undefined && t === undefined)
        return undefined;
    const timeout = event === 'SessionEnd' || event === 'Interrupt' ? Math.min(Math.max(t ?? 1, 1), 3) : Math.max(t ?? 600, 1);
    const handler = { type: 'command', command, timeout, async: raw.async === true };
    if (typeof raw.statusMessage === 'string')
        handler.statusMessage = raw.statusMessage;
    if (typeof raw.onFailure === 'string')
        handler.onFailure = raw.onFailure;
    if (raw.includeWorkspaceRoots === true)
        handler.includeWorkspaceRoots = true;
    const limit = raw.additionalContextLimit;
    if (typeof limit === 'number' && CONTEXT_EVENTS.has(event) && limit !== DEFAULT_CONTEXT_LIMIT)
        handler.additionalContextLimit = limit;
    const identity = { event_name: label, hooks: [handler] };
    if (!NO_MATCHER.has(event) && typeof matcher === 'string')
        identity.matcher = matcher;
    return 'sha256:' + createHash('sha256').update(JSON.stringify(sortDeep(identity))).digest('hex');
}
function normKey(k, platform) {
    return platform === 'win32' ? k.replace(/\//g, '\\').toLowerCase() : k;
}
/** Sets h.trust on every non-managed Codex hook and marks the ones Codex will not run. */
export function applyCodexTrust(hooks, records, platform) {
    const byKey = new Map();
    for (const [k, v] of records)
        byKey.set(normKey(k, platform), v);
    const sum = { trusted: 0, untrusted: 0, modified: 0, disabled: 0, unchecked: 0, records: records.size };
    const codex = hooks.filter(h => h.agent === 'codex');
    const rows = [];
    for (const h of codex) {
        if (h.source === 'codex-system') {
            h.trust = 'managed';
            continue;
        }
        const label = LABEL[h.event];
        if (!label || h.groupIndex === undefined || h.handlerIndex === undefined) {
            h.trust = 'unchecked';
            sum.unchecked++;
            continue;
        }
        const rec = byKey.get(normKey(`${h.file}:${label}:${h.groupIndex}:${h.handlerIndex}`, platform));
        rows.push({ h, rec, hash: codexHookHash(h.event, h.matcher, h.handler.raw, platform) });
    }
    const withHash = rows.filter(r => r.rec?.trustedHash && r.hash);
    const ruleDoubt = withHash.length >= 2 && !withHash.some(r => r.rec.trustedHash === r.hash);
    if (ruleDoubt)
        sum.ruleDoubt = true;
    for (const { h, rec, hash } of rows) {
        if (rec?.enabled === false) {
            h.trust = 'disabled';
            sum.disabled++;
            h.inactive ??= `switched off in Codex /hooks (enabled = false in ${rec.file})`;
        }
        else if (!rec?.trustedHash) {
            if (!hash) {
                h.trust = 'unchecked';
                sum.unchecked++;
                continue;
            }
            h.trust = 'untrusted';
            sum.untrusted++;
            h.inactive ??= 'never trusted: Codex skips it until you review and trust it in /hooks';
        }
        else if (!hash || ruleDoubt) {
            h.trust = 'unchecked';
            sum.unchecked++;
        }
        else if (rec.trustedHash === hash) {
            h.trust = 'trusted';
            sum.trusted++;
        }
        else {
            h.trust = 'modified';
            sum.modified++;
            h.inactive ??= 'changed since you trusted it: Codex skips it until you review it again in /hooks';
        }
    }
    return sum;
}
