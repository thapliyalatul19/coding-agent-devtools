// Feeds one event to every hook that would fire for it and collects the verdicts.
import { readFileSync } from 'node:fs';
import type { Agent } from './events.js';
import { matchHooks, type MatchRow } from './match.js';
import { combine, type Decision, type RunOptions, type RunResult, runHook } from './runner.js';
import { buildEvent, type EventSpec, matcherValue } from './samples.js';
import type { Loaded } from './sources.js';

export interface Exercise {
  agent: Agent;
  label: string;
  event: string;
  value?: string;
  json: Record<string, any>;
  rows: MatchRow[];
  results: RunResult[];
  decision: Decision;
  blocked: boolean;
  errors: RunResult[];
}

export interface PreparedEvent {
  agent: Agent;
  label: string;
  event: string;
  value?: string;
  json: Record<string, any>;
}

export function prepareEvent(spec: EventSpec, agent: Agent, label: string, opts: { cwd: string; home: string; permissionMode?: string; seq?: number }): PreparedEvent {
  const json = buildEvent(spec, { agent, cwd: opts.cwd, home: opts.home, permissionMode: opts.permissionMode, seq: opts.seq });
  return { agent, label, event: spec.event, value: matcherValue(spec, json), json };
}

/** A whole event JSON from a file: fills in the common fields it lacks. */
export function prepareRawEvent(raw: Record<string, any>, agent: Agent, label: string, opts: { cwd: string; home: string }): PreparedEvent {
  if (!raw || typeof raw !== 'object' || typeof raw.hook_event_name !== 'string') {
    throw new Error('an event file must be a JSON object with "hook_event_name"');
  }
  const base = buildEvent({ event: raw.hook_event_name, tool: raw.tool_name }, { agent, cwd: opts.cwd, home: opts.home });
  const json = { ...base, ...raw };
  const value = typeof raw.tool_name === 'string' ? raw.tool_name : matcherValue({ event: raw.hook_event_name }, json);
  return { agent, label, event: raw.hook_event_name, value, json };
}

export function readEventFile(file: string): Record<string, any> {
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

export async function exercise(loaded: Loaded, ev: PreparedEvent, opts: RunOptions): Promise<Exercise> {
  const agentHooks = { ...loaded, hooks: loaded.hooks.filter(h => h.agent === ev.agent) };
  const { rows } = matchHooks(agentHooks, { event: ev.event, value: ev.value, input: ev.json, cwd: opts.cwd, home: opts.home });
  const firing = rows.filter(r => r.fires);
  // Claude Code runs matching hooks in parallel; so do we.
  const results = await Promise.all(firing.map(r => runHook(r.hook, ev.json, opts)));
  const counted = results.filter(r => {
    const h = firing.find(f => f.hook.id === r.hookId)!.hook;
    return !h.handler.async && !h.handler.asyncRewake;
  });
  const decision = combine(counted);
  return {
    agent: ev.agent, label: ev.label, event: ev.event, value: ev.value, json: ev.json, rows, results,
    decision, blocked: decision === 'deny' || decision === 'block',
    errors: results.filter(r => r.status === 'error' || r.status === 'timeout'),
  };
}
