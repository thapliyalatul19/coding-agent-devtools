// The hook entry point for Claude Code and Codex. At the start of each prompt (UserPromptSubmit) it
// saves a baseline of the project. PreToolUse is a safety net: if the prompt hook did not run for this
// turn (not trusted, not installed), the first file-changing tool call of the turn saves the baseline.
// It prints nothing (UserPromptSubmit stdout would be added to the agent's context) and never blocks.
import { resolve, sep } from 'node:path';
import { assertLegacyIgnoreSafe, findProjectRoot, isDirectory, isTooBroad, type Limits } from './scan.js';
import { pruneBaselines, takeBaseline } from './baseline.js';
import { Store } from './store.js';
import { shortLabel } from './redact.js';
import { enforceRetention } from '../../codex-undo/src/prune.js';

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
  [k: string]: unknown;
}

/** Parses the JSON a hook gets on stdin. Returns undefined for empty or broken input. */
export function parseHookInput(text: string): HookInput | undefined {
  const t = text.replace(/^\uFEFF/, '').trim();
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

export function detectAgent(agent: Agent, input: HookInput, env: NodeJS.ProcessEnv): 'claude-code' | 'codex' {
  if (agent !== 'auto') return agent;
  if (env.CLAUDE_PROJECT_DIR || str(input.prompt_id)) return 'claude-code';
  return 'codex';
}

/** Tools whose calls can change files. Others (Read, Grep, MCP tools...) never trigger a baseline. */
export const CHANGING_TOOLS = /^(Bash|Edit|Write|MultiEdit|NotebookEdit|PowerShell|apply_patch|shell|exec_command|unified_exec)$/;

/** A short, redacted label for the baseline. */
export function hookLabel(input: HookInput, root?: string): string {
  if (input.hook_event_name === 'UserPromptSubmit') return shortLabel(`prompt: ${str(input.prompt) ?? ''}`, 70);
  const tool = str(input.tool_name) ?? 'tool';
  const ti = (input.tool_input && typeof input.tool_input === 'object' ? input.tool_input : {}) as Record<string, unknown>;
  const cmd = Array.isArray(ti.command) ? ti.command.map(String).join(' ') : str(ti.command) ?? str(ti.cmd);
  let what = cmd && cmd.startsWith('*** Begin Patch') ? 'patch' : cmd ?? str(ti.file_path) ?? str(ti.notebook_path) ?? str(ti.path) ?? '';
  if (root) { const prefix=root.replace(/\\/g,'/').replace(/\/$/,'')+'/'; const normalized=what.replace(/\\/g,'/'); if(normalized.startsWith(prefix))what=normalized.slice(prefix.length); }
  return shortLabel(`turn start (${what ? `${tool}: ${what}` : tool})`, 70);
}

export interface HookOptions {
  agent: Agent;
  storeRoot?: string;
  limits: Limits;
  keep: number;
  env: NodeJS.ProcessEnv;
}

export interface HookResult {
  action: 'baseline' | 'unchanged' | 'skip';
  reason?: string;
  id?: number;
  project?: string;
}

/** Handles one hook call. Never throws. */
export function runHook(input: HookInput | undefined, o: HookOptions): HookResult {
  if (/^(1|true|yes)$/i.test(o.env.AGENT_DIFF_REVIEW_DISABLE ?? '')) return { action: 'skip', reason: 'AGENT_DIFF_REVIEW_DISABLE is set' };
  if (!input) return { action: 'skip', reason: 'no hook input on stdin' };
  const event = str(input.hook_event_name) ?? (input.tool_name ? 'PreToolUse' : '');
  if (event !== 'UserPromptSubmit' && event !== 'PreToolUse') return { action: 'skip', reason: `event ${event || '(none)'} is not handled` };
  if (event === 'PreToolUse' && !CHANGING_TOOLS.test(str(input.tool_name) ?? '')) return { action: 'skip', reason: `tool ${str(input.tool_name) ?? '(none)'} does not change files` };
  const agent = detectAgent(o.agent, input, o.env);
  const start = agent === 'claude-code' ? (o.env.CLAUDE_PROJECT_DIR || str(input.cwd)) : str(input.cwd);
  if (!start || !isDirectory(start)) return { action: 'skip', reason: 'no project folder in the hook input' };
  const root = findProjectRoot(resolve(start));
  if (isTooBroad(root)) return { action: 'skip', reason: `${root} is a home or drive root; not saving a baseline of it`, project: root };
  const store = new Store(root, o.storeRoot);
  try {
    assertLegacyIgnoreSafe(root);
    const session = str(input.session_id);
    const turn = str(input.turn_id) ?? str(input.prompt_id);
    const label = hookLabel(input, root);
    const res = store.withLock((): HookResult => {
      // If the canonical Undo hook already captured this exact turn, share it.
      if (event === 'UserPromptSubmit' && turn && session && store.core.readTurns().some(t => !t.restore && t.turn === turn && t.session === session)) {
        return { action: 'unchanged', project: root };
      }
      if (event === 'PreToolUse') {
        const idx = store.readIndex();
        const known = turn
          ? idx.some(b => b.turn === turn && b.session === session)
          : idx.some(b => b.session === session);
        if (known) return { action: 'unchanged', project: root };
      }
      const b = takeBaseline(root, store, { source: agent, kind: 'prompt', label, session, turn, limits: o.limits });
      return { action: 'baseline', id: b.id, project: root };
    }, 4000);
    if (res.action === 'baseline') enforceRetention(store.core, {keep:o.keep});
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    store.logError(msg);
    return { action: 'skip', reason: msg, project: root };
  }
}
