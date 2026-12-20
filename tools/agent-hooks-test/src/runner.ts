// Runs one command hook the way Claude Code (or Codex) would, and reads its verdict.
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { type Agent, eventInfo } from './events.js';
import { type PathVars, type Probe, spawnPlan } from './command.js';
import type { HookEntry } from './sources.js';

export type Decision = 'allow' | 'deny' | 'ask' | 'defer' | 'block' | 'none';
export type Status = 'ok' | 'blocking' | 'error' | 'timeout' | 'skipped';

export interface RunResult {
  hookId: number;
  how: string;
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
  timeoutSec: number;
  timedOut: boolean;
  spawnError?: string;
  stdout: string;
  stderr: string;
  output: 'json' | 'text' | 'empty' | 'invalid-json';
  json?: any;
  parseError?: string;
  status: Status;
  decision: Decision;
  reason?: string;
  /** continue: false */
  stopsTurn?: boolean;
  warnings: string[];
  note?: string;
}

export interface RunOptions {
  cwd: string;
  home: string;
  platform?: NodeJS.Platform;
  /** Upper bound on any hook's timeout, in seconds (default 60). */
  maxTimeout?: number;
  env?: NodeJS.ProcessEnv;
  probe?: Probe;
}

const MAX_CAPTURE = 256 * 1024;
const STOP_LIKE = new Set(['Stop', 'SubagentStop', 'TaskCompleted', 'TeammateIdle']);

export function hookTimeout(h: HookEntry): number {
  if (h.handler.timeout && h.handler.timeout > 0) return h.handler.timeout;
  const info = eventInfo(h.agent, h.event);
  if (h.handler.type === 'prompt') return 30;
  if (h.handler.type === 'agent') return 60;
  return info?.defaultTimeout ?? 600;
}

/** Claude Code reads stdout as JSON only when it is one object with nothing around it. */
export function parseStdout(stdout: string): { output: RunResult['output']; json?: any; error?: string } {
  const t = stdout.trim();
  if (!t) return { output: 'empty' };
  if (!(t.startsWith('{') && t.endsWith('}'))) return { output: 'text' };
  try {
    const v = JSON.parse(t);
    if (v && typeof v === 'object' && !Array.isArray(v)) return { output: 'json', json: v };
    return { output: 'text' };
  } catch (e: any) {
    // several JSON lines: plain text unless one of them sets an output field
    const lines = t.split(/\r?\n/).filter(l => l.trim());
    if (lines.length > 1) {
      const parsed = lines.map(l => { try { return JSON.parse(l); } catch { return undefined; } });
      if (parsed.every(p => p !== undefined)) {
        const sets = parsed.some(p => p && typeof p === 'object' && ['continue', 'decision', 'hookSpecificOutput', 'systemMessage', 'stopReason', 'reason'].some(k => k in p));
        return sets ? { output: 'invalid-json', error: 'several JSON objects on stdout; print exactly one' } : { output: 'text' };
      }
    }
    return { output: 'invalid-json', error: String(e?.message ?? e) };
  }
}

interface Fields { decision: Decision; reason?: string; invalid?: string; warnings: string[]; stopsTurn?: boolean }

const PRE_VALUES = ['allow', 'deny', 'ask', 'defer'];

/** The decision a JSON output expresses for this event. */
export function decisionFromJson(agent: Agent, event: string, json: any): Fields {
  const info = eventInfo(agent, event);
  const warnings: string[] = [];
  const res: Fields = { decision: 'none', warnings };
  if (json.continue === false) res.stopsTurn = true;
  const hso = json.hookSpecificOutput;
  if (hso !== undefined) {
    if (!hso || typeof hso !== 'object') return { ...res, invalid: 'hookSpecificOutput must be an object' };
    if (hso.hookEventName === undefined) warnings.push(`hookSpecificOutput has no "hookEventName"; the docs require it ("${event}")`);
    else if (hso.hookEventName !== event) warnings.push(`hookSpecificOutput.hookEventName is "${hso.hookEventName}" but the event is ${event}`);
  }
  const style = info?.decision ?? 'none';
  if (style === 'pretool') {
    const pd = hso?.permissionDecision;
    if (pd !== undefined) {
      if (!PRE_VALUES.includes(pd)) return { ...res, invalid: `permissionDecision "${pd}" is not one of ${PRE_VALUES.join(', ')}` };
      res.decision = pd;
      res.reason = hso.permissionDecisionReason;
    } else if (json.decision === 'approve' || json.decision === 'block') {
      res.decision = json.decision === 'approve' ? 'allow' : 'deny';
      res.reason = json.reason;
      warnings.push(`top-level "decision": "${json.decision}" is deprecated for ${event}; use hookSpecificOutput.permissionDecision`);
    }
    if (agent === 'codex') {
      if (res.decision === 'ask' || res.decision === 'defer') return { ...res, invalid: `Codex does not support permissionDecision "${res.decision}"; the hook run fails` };
      if (json.decision === 'approve') return { ...res, invalid: 'Codex does not support "approve"; the hook run fails' };
      if (json.continue === false && event === 'PreToolUse') return { ...res, invalid: 'Codex does not support continue: false on PreToolUse; the hook run fails' };
    } else if (json.continue === false && event === 'PreToolUse' && res.decision !== 'deny') {
      warnings.push('continue: false ends the turn but does not block the tool call; also return permissionDecision "deny"');
    }
    if (event === 'PreModelSwitch' && json.decision === 'block') res.decision = 'deny';
  } else if (style === 'permission') {
    const b = hso?.decision?.behavior;
    if (b !== undefined) {
      if (b !== 'allow' && b !== 'deny') return { ...res, invalid: `decision.behavior "${b}" is not allow or deny` };
      res.decision = b;
      res.reason = hso.decision.message;
    }
  } else if (style === 'block') {
    if (json.decision !== undefined) {
      if (json.decision !== 'block') return { ...res, invalid: `"decision" can only be "block" on ${event} (got ${JSON.stringify(json.decision)}); omit it to allow` };
      res.decision = 'block';
      res.reason = json.reason;
      if (!json.reason) warnings.push('"decision": "block" without a "reason" gives Claude nothing to act on');
    }
  }
  return res;
}

function killTree(pid: number | undefined, platform: NodeJS.Platform) {
  if (!pid) return;
  try {
    if (platform === 'win32') spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    else process.kill(-pid, 'SIGKILL');
  } catch {
    try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ }
  }
}

export function hookEnv(h: HookEntry, opts: RunOptions): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...(opts.env ?? process.env) };
  delete env.CLAUDE_CODE_OAUTH_TOKEN;
  // --home points the hooks at a test home folder too (so ~ expands there)
  if (opts.home !== homedir()) { env.HOME = opts.home; env.USERPROFILE = opts.home; }
  if (h.agent === 'claude') {
    env.CLAUDE_PROJECT_DIR = opts.cwd;
    if (h.pluginRoot) { env.CLAUDE_PLUGIN_ROOT = h.pluginRoot; env.CLAUDE_PLUGIN_DATA = h.pluginData; }
  }
  return env;
}

/** Interpret exit code, stdout and stderr the way the hooks reference describes. */
export function interpret(h: HookEntry, r: Pick<RunResult, 'exitCode' | 'timedOut' | 'spawnError' | 'stdout' | 'stderr' | 'signal'>): Pick<RunResult, 'output' | 'json' | 'parseError' | 'status' | 'decision' | 'reason' | 'stopsTurn' | 'warnings'> {
  const info = eventInfo(h.agent, h.event);
  const warnings: string[] = [];
  const parsed = parseStdout(r.stdout);
  const base = { output: parsed.output, json: parsed.json, parseError: parsed.error, warnings };
  const blockStyle = (): Decision => (info?.decision === 'pretool' ? 'deny' : info?.decision === 'permission' ? 'deny' : 'block');
  const stderrReason = r.stderr.trim() || undefined;
  const onFailureBlocks = h.agent === 'claude' && h.handler.onFailure === 'block' && !STOP_LIKE.has(h.event) && !h.handler.async && !h.handler.asyncRewake;
  const failure = (status: Status, why: string): ReturnType<typeof interpret> => {
    if (onFailureBlocks && (info?.canBlock || info?.decision === 'permission')) {
      return { ...base, status, decision: blockStyle(), reason: `${why}; blocking because onFailure is "block"` };
    }
    if (info?.canBlock && h.event === 'PreToolUse') warnings.push('a failed hook does not block the tool call; set "onFailure": "block" to fail closed');
    return { ...base, status, decision: 'none', reason: why };
  };

  if (r.spawnError) return failure('error', `failed to start: ${r.spawnError}`);
  if (!r.timedOut && looksBroken(r)) {
    const res = interpretInner();
    res.warnings.push('the hook could not find its script or program (exit 127 or "No such file" / "Cannot find module" on stderr); check the path');
    return { ...res, status: 'error' };
  }
  return interpretInner();

  function interpretInner(): ReturnType<typeof interpret> {
  if (r.timedOut) return failure('timeout', 'timed out; output discarded');
  if (r.exitCode === null) return failure('error', `killed by signal ${r.signal ?? '?'}`);

  let fields: Fields | undefined;
  if (parsed.output === 'json') {
    fields = decisionFromJson(h.agent, h.event, parsed.json);
    warnings.push(...fields.warnings);
  }
  const invalid = parsed.output === 'invalid-json' ? `stdout is not valid JSON (${parsed.error})` : fields?.invalid;

  if (h.agent === 'codex') {
    if (r.exitCode === 2) {
      if (['PreToolUse', 'PostToolUse', 'UserPromptSubmit', 'Stop', 'SubagentStop'].includes(h.event)) return { ...base, status: 'blocking', decision: blockStyle(), reason: stderrReason };
      return failure('error', 'exit 2 is not a blocking exit on this Codex event');
    }
    if (r.exitCode !== 0) return failure('error', `exited ${r.exitCode}`);
    if (invalid) return failure('error', invalid);
    if (parsed.output === 'text' && (h.event === 'Stop' || h.event === 'SubagentStop' || h.event === 'Interrupt')) return failure('error', `plain text on stdout is invalid for ${h.event} in Codex`);
    return { ...base, status: 'ok', decision: fields?.decision ?? 'none', reason: fields?.reason, stopsTurn: fields?.stopsTurn };
  }

  if (r.exitCode === 2) {
    if (STOP_LIKE.has(h.event) && !r.stdout.trim() && /no such file|can't open/i.test(r.stderr)) {
      warnings.push('exit 2 with a "No such file" message looks like a missing script, so Claude Code treats it as a non-blocking error');
      return { ...base, status: 'error', decision: 'none', reason: stderrReason };
    }
    if (info?.decision === 'permission') {
      warnings.push('exit 2 is not read as a decision on PermissionRequest; return decision.behavior "deny" instead');
      return { ...base, status: 'blocking', decision: fields?.decision ?? 'none', reason: stderrReason };
    }
    if (!info?.canBlock) {
      return { ...base, status: 'blocking', decision: 'none', reason: stderrReason, stopsTurn: fields?.stopsTurn };
    }
    const reason = (fields && fields.decision !== 'none' && fields.decision !== 'allow' ? fields.reason : undefined) ?? stderrReason;
    if (!stderrReason && !reason) warnings.push('blocked with exit 2 but printed nothing to stderr, so Claude gets no reason');
    return { ...base, status: 'blocking', decision: blockStyle(), reason, stopsTurn: fields?.stopsTurn };
  }
  if (r.exitCode === 0) {
    if (invalid) return failure('error', invalid);
    return { ...base, status: 'ok', decision: fields?.decision ?? 'none', reason: fields?.reason, stopsTurn: fields?.stopsTurn };
  }
  // any other exit code
  if (parsed.output === 'json' && !invalid && !onFailureBlocks) {
    return { ...base, status: 'ok', decision: fields!.decision, reason: fields!.reason, stopsTurn: fields!.stopsTurn };
  }
  if (h.event === 'PreToolUse' && r.exitCode === 1) warnings.push('exit 1 does not block: Claude Code treats it as a non-blocking error. Use exit 2 (or JSON permissionDecision "deny") to block');
  return failure('error', invalid ?? `exited ${r.exitCode}${stderrReason ? '' : ' with no stderr'}`);
  }
}

export function looksBroken(r: Pick<RunResult, 'exitCode' | 'stderr'>): boolean {
  return r.exitCode === 127 || /No such file or directory|can't open file|Cannot find module|command not found|is not recognized as/i.test(r.stderr);
}

export function runHook(h: HookEntry, event: Record<string, any>, opts: RunOptions): Promise<RunResult> {
  const platform = opts.platform ?? process.platform;
  const v: PathVars = { CLAUDE_PROJECT_DIR: opts.cwd, CLAUDE_PLUGIN_ROOT: h.pluginRoot, CLAUDE_PLUGIN_DATA: h.pluginData, HOME: opts.home };
  const full = hookTimeout(h);
  const cap = opts.maxTimeout ?? 60;
  const timeoutSec = Math.min(full, cap);
  const result: RunResult = {
    hookId: h.id, how: '', exitCode: null, signal: null, durationMs: 0, timeoutSec, timedOut: false,
    stdout: '', stderr: '', output: 'empty', status: 'skipped', decision: 'none', warnings: [],
  };
  if (h.handler.type !== 'command') {
    return Promise.resolve({ ...result, status: 'skipped', note: `"${h.handler.type}" handlers are not run by agent-hooks-test (only command hooks)` });
  }
  const plan = spawnPlan(h.handler, h.agent, platform, v, opts.probe);
  result.how = plan.how;
  if (plan.note) result.note = plan.note;
  const start = Date.now();
  return new Promise(resolvePromise => {
    let done = false;
    let child: ChildProcess;
    try {
      child = spawn(plan.file, plan.args, {
        cwd: opts.cwd,
        env: hookEnv(h, opts),
        stdio: ['pipe', 'pipe', 'pipe'],
        detached: platform !== 'win32',
        windowsHide: true,
      });
    } catch (e: any) {
      const fin = { ...result, spawnError: String(e?.message ?? e), durationMs: Date.now() - start };
      resolvePromise({ ...fin, ...interpret(h, fin) });
      return;
    }
    const finish = (extra: Partial<RunResult>) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(grace);
      const fin: RunResult = { ...result, ...extra, durationMs: Date.now() - start };
      if (fin.timedOut && full > cap) fin.note = [fin.note, `timeout capped at ${cap}s here (the hook's real limit is ${full}s); raise with --max-timeout`].filter(Boolean).join('; ');
      const interp = interpret(h, fin);
      resolvePromise({ ...fin, ...interp, warnings: [...interp.warnings] });
    };
    const cappedAppend = (key: 'stdout' | 'stderr', d: Buffer) => {
      if (result[key].length < MAX_CAPTURE) result[key] += d.toString('utf8').slice(0, MAX_CAPTURE - result[key].length);
    };
    child.stdout!.on('data', (d: Buffer) => cappedAppend('stdout', d));
    child.stderr!.on('data', (d: Buffer) => cappedAppend('stderr', d));
    child.stdin!.on('error', () => { /* hook did not read stdin */ });
    let grace: NodeJS.Timeout | undefined;
    const timer = setTimeout(() => {
      killTree(child.pid, platform);
      finish({ timedOut: true });
    }, timeoutSec * 1000);
    child.on('error', (e: any) => finish({ spawnError: e?.code === 'ENOENT' ? `${plan.file}: not found` : String(e?.message ?? e) }));
    child.on('exit', (code, signal) => {
      // a background process may keep the pipes open; give the output a moment, then stop reading
      grace = setTimeout(() => {
        child.stdout?.destroy();
        child.stderr?.destroy();
        finish({ exitCode: code, signal });
      }, 1000);
    });
    child.on('close', (code, signal) => finish({ exitCode: code, signal }));
    child.stdin!.end(JSON.stringify(event));
  });
}

/** Combine several hooks' verdicts: deny > defer > ask > allow (PreToolUse); any block wins elsewhere. */
export function combine(results: RunResult[]): Decision {
  const order: Decision[] = ['deny', 'block', 'defer', 'ask', 'allow'];
  for (const d of order) if (results.some(r => r.decision === d)) return d;
  return 'none';
}
