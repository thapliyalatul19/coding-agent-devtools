// Feeds one event to every hook that would fire for it and collects the verdicts.
import { readFileSync } from 'node:fs';
import { matchHooks } from './match.js';
import { combine, runHook } from './runner.js';
import { buildEvent, matcherValue } from './samples.js';
export function prepareEvent(spec, agent, label, opts) {
    const json = buildEvent(spec, { agent, cwd: opts.cwd, home: opts.home, permissionMode: opts.permissionMode, seq: opts.seq });
    return { agent, label, event: spec.event, value: matcherValue(spec, json), json };
}
/** A whole event JSON from a file: fills in the common fields it lacks. */
export function prepareRawEvent(raw, agent, label, opts) {
    if (!raw || typeof raw !== 'object' || typeof raw.hook_event_name !== 'string') {
        throw new Error('an event file must be a JSON object with "hook_event_name"');
    }
    const base = buildEvent({ event: raw.hook_event_name, tool: raw.tool_name }, { agent, cwd: opts.cwd, home: opts.home });
    const json = { ...base, ...raw };
    const value = typeof raw.tool_name === 'string' ? raw.tool_name : matcherValue({ event: raw.hook_event_name }, json);
    return { agent, label, event: raw.hook_event_name, value, json };
}
export function readEventFile(file) {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
export async function exercise(loaded, ev, opts) {
    const agentHooks = { ...loaded, hooks: loaded.hooks.filter(h => h.agent === ev.agent) };
    const { rows } = matchHooks(agentHooks, { event: ev.event, value: ev.value, input: ev.json, cwd: opts.cwd, home: opts.home });
    const firing = rows.filter(r => r.fires);
    // Claude Code runs matching hooks in parallel; so do we.
    const results = await Promise.all(firing.map(r => runHook(r.hook, ev.json, opts)));
    const counted = results.filter(r => {
        const h = firing.find(f => f.hook.id === r.hookId).hook;
        return !h.handler.async && !h.handler.asyncRewake;
    });
    const decision = combine(counted);
    return {
        agent: ev.agent, label: ev.label, event: ev.event, value: ev.value, json: ev.json, rows, results,
        decision, blocked: decision === 'deny' || decision === 'block',
        errors: results.filter(r => r.status === 'error' || r.status === 'timeout'),
    };
}
