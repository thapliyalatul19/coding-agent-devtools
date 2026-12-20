// The hook entry point for Claude Code and Codex. It takes a snapshot before each change (deduped),
// marks the start of each turn, prints nothing on stdout and never blocks the agent.
import { resolve, sep } from 'node:path';
import { findProjectRoot, isDirectory, isTooBroad, type Limits } from './scan.js';
import { takeSnapshot } from './snapshot.js';
import { Store } from './store.js';
import { shortLabel } from './redact.js';
import { enforceRetention, DEFAULT_STORE_BYTES } from './prune.js';

export type Agent = 'claude-code' | 'codex' | 'auto';

export interface HookInput {
  hook_event_name?: string;
  session_id?: string;
  cwd?: string;
  tool_name?: string;
  tool_input?: unknown;
  turn_id?: string;
  prompt_id?: string;
  prompt?: string;
  model?: string;
  [k: string]: unknown;
}

/** Parses the JSON a hook gets on stdin. Returns undefined for empty or broken input. */
export function parseHookInput(text: string): HookInput | undefined {
  const t = text.trim();
  if (!t) return undefined;
  try {
    const v = JSON.parse(t);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as HookInput) : undefined;
  } catch {
    return undefined;
  }
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v ? v : undefined;
}

export function detectAgent(agent: Agent, input: HookInput, env: NodeJS.ProcessEnv): 'claude-code' | 'codex' | 'unknown' {
  if (agent !== 'auto') return agent;
  const transcript = str(input.transcript_path)?.replace(/\\/g, '/');
  if (env.CLAUDE_PROJECT_DIR || str(input.prompt_id) || transcript?.includes('/.claude/projects/')) return 'claude-code';
  if (str(input.turn_id) || ['apply_patch', 'exec_command', 'shell_command'].includes(String(input.tool_name))) return 'codex';
  return 'unknown';
}

/** Files named in an apply_patch body ("*** Update File: path"). */
export function patchFiles(patch: string): string[] {
  const out: string[] = [];
  for (const m of patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) out.push(m[1].trim());
  for (const m of patch.matchAll(/^\*\*\* Move to: (.+)$/gm)) out.push(m[1].trim());
  return out;
}

/** A short, redacted label for the snapshot: the tool and what it was about to do. */
export function hookLabel(input: HookInput, root?: string): string {
  if (input.hook_event_name === 'UserPromptSubmit') return shortLabel(`prompt: ${str(input.prompt) ?? ''}`, 70);
  const tool = str(input.tool_name) ?? 'tool';
  const ti = (input.tool_input && typeof input.tool_input === 'object' ? input.tool_input : {}) as Record<string, unknown>;
  let what = '';
  const cmd = Array.isArray(ti.command) ? ti.command.map(String).join(' ') : str(ti.command) ?? str(ti.cmd);
  if (cmd && (tool === 'apply_patch' || cmd.startsWith('*** Begin Patch'))) {
    const files = patchFiles(cmd);
    what = files.length ? files.join(', ') : 'patch';
  } else if (cmd) what = cmd;
  else what = str(ti.file_path) ?? str(ti.notebook_path) ?? str(ti.path) ?? '';
  if (root) what = what.split(root + sep).join('');
  return shortLabel(what ? `${tool}: ${what}` : tool, 70);
}

export interface HookOptions {
  agent: Agent;
  storeRoot?: string;
  limits: Limits;
  keep: number;
  env: NodeJS.ProcessEnv;
  maxStoreBytes?: number;
}

export interface HookResult {
  action: 'snapshot' | 'unchanged' | 'skip';
  reason?: string;
  id?: number;
  turnMarked?: boolean;
  project?: string;
}

/** Handles one hook call. Never throws. */
export function runHook(input: HookInput | undefined, o: HookOptions): HookResult {
  if (/^(1|true|yes)$/i.test(o.env.CODEX_UNDO_DISABLE ?? '')) return { action: 'skip', reason: 'CODEX_UNDO_DISABLE is set' };
  if (!input) return { action: 'skip', reason: 'no hook input on stdin' };
  const event = str(input.hook_event_name) ?? (input.tool_name ? 'PreToolUse' : '');
  if (event !== 'UserPromptSubmit' && event !== 'PreToolUse') return { action: 'skip', reason: `event ${event || '(none)'} is not handled` };
  const agent = detectAgent(o.agent, input, o.env);
  const start = agent === 'claude-code' ? (o.env.CLAUDE_PROJECT_DIR || str(input.cwd)) : str(input.cwd);
  if (!start || !isDirectory(start)) return { action: 'skip', reason: 'no project folder in the hook input' };
  const root = findProjectRoot(resolve(start));
  if (isTooBroad(root)) return { action: 'skip', reason: `${root} is a home or drive root; not snapshotting it`, project: root };
  const store = new Store(root, o.storeRoot);
  try {
    const turnKey = str(input.turn_id) ?? str(input.prompt_id);
    const session = str(input.session_id);
    const label = hookLabel(input, root);
    const isTurn = event === 'UserPromptSubmit';
    const res = store.withLock(() => {
      const snap = takeSnapshot(root, store, {
        source: agent, kind: isTurn ? 'turn' : 'tool', label, session, turn: turnKey, limits: o.limits,
      });
      store.recordHookObservation({ time: new Date().toISOString(), source: agent });
      if (!snap.created && !isTurn) store.addNote({ time: new Date().toISOString(), snap: snap.id, label });
      let turnMarked = false;
      const turns = store.readTurns();
      const known = turnKey ? turns.some(t => t.turn === turnKey && t.session === session) : false;
      if (isTurn ? !known || !turnKey : (turnKey !== undefined && !known)) {
        store.addTurn({ time: new Date().toISOString(), source: agent, session, turn: turnKey, label: isTurn ? label : `turn start (${label})`, snap: snap.id });
        turnMarked = true;
      }
      return { snap, turnMarked };
    }, 4000);
    const retention = res.snap.created ? enforceRetention(store, { keep: o.keep, maxBytes: o.maxStoreBytes ?? DEFAULT_STORE_BYTES }) : undefined;
    if (retention && !retention.withinBudget) store.logError('Store budget exceeded by protected newest/redo data; adjust retention or project limits.');
    return { action: res.snap.created ? 'snapshot' : 'unchanged', id: res.snap.id, turnMarked: res.turnMarked, project: root,
      ...(retention && !retention.withinBudget ? { reason: 'store budget exceeded by protected newest/redo data' } : {}) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    store.logError(msg);
    return { action: 'skip', reason: msg, project: root };
  }
}
