import { type Agent, eventInfo } from './events.js';

export type MatcherKind = 'all' | 'exact' | 'regex' | 'ignored' | 'invalid';

export interface MatcherPlan {
  kind: MatcherKind;
  /** Exact names for kind "exact". */
  names?: string[];
  regex?: RegExp;
  error?: string;
}

const EXACT = /^[A-Za-z0-9_\- ,|]+$/;
const EXACT_NARROW = /^[A-Za-z0-9_|]+$/;

/**
 * How Claude Code reads a matcher (hooks reference, "Matcher patterns"):
 * "*", "" or missing match everything; a value made only of letters, digits, _, -, spaces, "," and "|"
 * is an exact name or a list of exact names; anything else is an unanchored JavaScript regex.
 * FileChanged and StopFailure use the narrower exact set (letters, digits, _ and | only).
 * Codex documents its matcher as a regex; "*", "" or missing match everything.
 */
export function planMatcher(agent: Agent, event: string, matcher: unknown): MatcherPlan {
  const info = eventInfo(agent, event);
  if (info && !info.matcherField && matcher !== undefined && matcher !== '' && matcher !== '*') return { kind: 'ignored' };
  if (matcher === undefined || matcher === null || matcher === '' || matcher === '*') return { kind: 'all' };
  if (typeof matcher !== 'string') return { kind: 'invalid', error: `matcher must be a string, got ${Array.isArray(matcher) ? 'an array' : typeof matcher}` };
  if (agent === 'claude') {
    const narrow = info?.narrowExact ?? false;
    if ((narrow ? EXACT_NARROW : EXACT).test(matcher)) {
      const names = matcher.split(narrow ? /\|/ : /[|,]/).map(s => s.trim()).filter(Boolean);
      return { kind: 'exact', names };
    }
  }
  try {
    return { kind: 'regex', regex: new RegExp(matcher) };
  } catch (e: any) {
    return { kind: 'invalid', error: String(e?.message ?? e) };
  }
}

/** Names a Codex tool also answers to in a matcher. */
export function codexAliases(tool: string): string[] {
  if (tool === 'apply_patch' || tool === 'Edit' || tool === 'Write') return ['apply_patch', 'Edit', 'Write'];
  return [tool];
}

/**
 * Names a Claude Code tool also answers to in a matcher. Measured on Claude Code 2.1.295: matchers "Task",
 * "^Task$" and "Tas.*" all fire for the Agent tool (Task is its old name), on PreToolUse and PostToolUse.
 */
export function claudeAliases(tool: string): string[] {
  if (tool === 'Agent') return ['Agent', 'Task'];
  return [tool];
}

/** Every name a tool answers to in a matcher, for either agent. */
export function toolAliases(agent: Agent, tool: string): string[] {
  return agent === 'codex' ? codexAliases(tool) : claudeAliases(tool);
}

/** Codex reports file edits as apply_patch. */
export function codexToolName(tool: string): string {
  return tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit' ? 'apply_patch' : tool;
}

export interface MatchOutcome {
  matches: boolean;
  why: string;
}

export function testMatcher(agent: Agent, event: string, matcher: unknown, value: string | undefined): MatchOutcome {
  const plan = planMatcher(agent, event, matcher);
  const shown = JSON.stringify(matcher);
  switch (plan.kind) {
    case 'all': return { matches: true, why: matcher === undefined ? 'no matcher: fires on every occurrence' : `matcher ${shown} matches everything` };
    case 'ignored': return { matches: true, why: `${event} has no matcher support, so matcher ${shown} is ignored` };
    case 'invalid': return { matches: false, why: `matcher ${shown} is invalid (${plan.error}), so it never matches` };
  }
  if (value === undefined) return { matches: false, why: `no ${eventInfo(agent, event)?.matcherField ?? 'value'} given to test matcher ${shown} against` };
  const candidates = toolAliases(agent, value);
  // A Bash matcher also runs for Monitor commands on PreToolUse and PermissionRequest.
  const monitor = agent === 'claude' && value === 'Monitor' && (event === 'PreToolUse' || event === 'PermissionRequest');
  if (plan.kind === 'exact') {
    const hit = plan.names!.find(n => candidates.includes(n));
    if (hit) return { matches: true, why: `exact match "${hit}" in ${shown}${hit !== value ? ` (${hit} is the old name of ${value} and still matches)` : ''}` };
    if (monitor && plan.names!.includes('Bash')) return { matches: true, why: 'a Bash matcher also runs for Monitor commands (allow has no effect there)' };
    const ci = plan.names!.find(n => candidates.some(c => c.toLowerCase() === n.toLowerCase()));
    if (ci) return { matches: false, why: `exact names are case-sensitive: "${ci}" is not "${value}"` };
    const mcpPrefix = plan.names!.find(n => n.startsWith('mcp__') && value.startsWith(n + '__'));
    if (mcpPrefix) return { matches: false, why: `"${mcpPrefix}" is compared as an exact name; use "${mcpPrefix}__.*" to match the server's tools` };
    return { matches: false, why: `${shown} is an exact list (${plan.names!.join(', ')}) and "${value}" is not in it` };
  }
  const re = plan.regex!;
  const hit = candidates.find(c => re.test(c));
  if (hit) return { matches: true, why: `regex /${re.source}/ matches "${hit}"${hit !== value ? ` (alias of ${value})` : ''}` };
  if (monitor && re.test('Bash')) return { matches: true, why: 'a Bash matcher also runs for Monitor commands (allow has no effect there)' };
  const ci = candidates.some(c => new RegExp(re.source, 'i').test(c));
  return { matches: false, why: `regex /${re.source}/ does not match "${value}"${ci ? ' (it would without case-sensitivity)' : ''}` };
}
