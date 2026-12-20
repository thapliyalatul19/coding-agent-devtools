// install-hooks: adds (or removes) our hook entries in Claude Code's .claude/settings.local.json and
// Codex's $CODEX_HOME/hooks.json. Prints by default; writes only with --write, after a backup copy.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NPX = `node "${fileURLToPath(new URL('./cli.js', import.meta.url))}"`;
export const CLAUDE_MATCHER = 'Bash|Edit|Write|MultiEdit|NotebookEdit|PowerShell';
export const CODEX_MATCHER = '^(Bash|apply_patch)$';

export function defaultCommand(agent: 'claude-code' | 'codex'): string {
  return `${NPX} hook --agent ${agent}`;
}

export function codexHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.CODEX_HOME ? resolve(env.CODEX_HOME) : join(homedir(), '.codex');
}

interface HookCmd { type: string; command?: string; timeout?: number; [k: string]: unknown }
interface HookGroup { matcher?: string; hooks?: HookCmd[]; [k: string]: unknown }
export interface HooksFile { hooks?: Record<string, HookGroup[]>; [k: string]: unknown }

export function ourHooks(agent: 'claude-code' | 'codex', command = defaultCommand(agent)): HooksFile {
  const h = (): HookCmd[] => [{ type: 'command', command, timeout: 30 }];
  return {
    hooks: {
      UserPromptSubmit: [{ hooks: h() }],
      PreToolUse: [{ matcher: agent === 'codex' ? CODEX_MATCHER : CLAUDE_MATCHER, hooks: h() }],
    },
  };
}

function ownedCommand(command:unknown):boolean {
  if(typeof command!=='string') return false;
  if(/^npx(?:\.cmd)?(?:\s+-y)?\s+agent-diff-review(?:@[\w.+-]+)?\s+hook(?:\s|$)/.test(command))return true;
  const m=/^node(?:\.exe)?\s+(?:"([^"]+)"|'([^']+)'|(\S+))\s+hook(?:\s|$)/.exec(command);
  if(!m)return false;
  const path=(m[1]||m[2]||m[3]).replace(/\\/g,'/');
  return /\/(?:agent-diff-review|thapliyalatul19\.agent-diff-review-[^/]+)\/dist\/cli\.js$/.test(path)
    || path===fileURLToPath(new URL('./cli.js',import.meta.url)).replace(/\\/g,'/');
}
export function isOurGroup(g:HookGroup):boolean {return Array.isArray(g?.hooks)&&g.hooks.some(h=>ownedCommand(h?.command));}

/** Adds our group to each event that lacks one. Everything else is left as it is. */
export function mergeHooks(existing: HooksFile, ours: HooksFile): { merged: HooksFile; added: string[] } {
  const merged: HooksFile = JSON.parse(JSON.stringify(existing ?? {}));
  merged.hooks = merged.hooks && typeof merged.hooks === 'object' && !Array.isArray(merged.hooks) ? merged.hooks : {};
  const added: string[] = [];
  for (const [event, groups] of Object.entries(ours.hooks ?? {})) {
    const cur = Array.isArray(merged.hooks[event]) ? merged.hooks[event] : [];
    if (cur.some(isOurGroup)) {
      const replacement=groups[0]?.hooks?.[0]?.command;
      if(replacement)for(const g of cur)for(const h of g.hooks??[])if(ownedCommand(h.command)&&h.command!==replacement){h.command=replacement;if(!added.includes(event))added.push(event);}
      merged.hooks[event]=cur;
      continue;
    }
    merged.hooks[event] = [...cur, ...groups];
    added.push(event);
  }
  return { merged, added };
}

export function removeOurHooks(existing: HooksFile): { merged: HooksFile; removed: number } {
  const merged: HooksFile = JSON.parse(JSON.stringify(existing ?? {}));
  let removed = 0;
  for (const [event, groups] of Object.entries(merged.hooks ?? {})) {
    if (!Array.isArray(groups)) continue;
    const keep=groups.flatMap(g=>{
      if(!isOurGroup(g))return [g];
      const hooks=(g.hooks??[]).filter(h=>!ownedCommand(h.command));removed++;
      return hooks.length?[{...g,hooks}]:[];
    });
    if (keep.length) merged.hooks![event] = keep; else delete merged.hooks![event];
  }
  if (merged.hooks && Object.keys(merged.hooks).length === 0) delete merged.hooks;
  return { merged, removed };
}

export interface InstallResult {
  agent: 'claude-code' | 'codex';
  path: string;
  existed: boolean;
  wrote: boolean;
  backup?: string;
  added: string[];
  removed: number;
  already: boolean;
  config: HooksFile;
  notes: string[];
}

/** Notes from Codex's config.toml that matter for hooks (read only). */
export function codexNotes(home: string): string[] {
  const p = join(home, 'config.toml');
  let text = '';
  try { text = readFileSync(p, 'utf8'); } catch { return []; }
  const out: string[] = [];
  const features = /^\s*\[features\]\s*$([\s\S]*?)(?=^\s*\[|$(?![\s\S]))/m.exec(text);
  if (features && /^\s*(codex_)?hooks\s*=\s*false/m.test(features[1])) out.push('config.toml turns hooks off ([features] hooks = false). Remove that line or the hooks will not run.');
  return out;
}

export function installHooks(o: {
  agent: 'claude-code' | 'codex';
  path: string;
  write: boolean;
  remove: boolean;
  command?: string;
  now?: Date;
  notes?: string[];
}): InstallResult {
  const existed = existsSync(o.path);
  let existing: HooksFile = {};
  if (existed) {
    const text = readFileSync(o.path, 'utf8');
    try { existing = text.trim() ? JSON.parse(text) : {}; } catch { throw new Error(`${o.path} is not valid JSON; fix it by hand first (nothing was changed)`); }
    if (!existing || typeof existing !== 'object' || Array.isArray(existing)) throw new Error(`${o.path} does not hold a JSON object; nothing was changed`);
  }
  const r = o.remove ? { ...removeOurHooks(existing), added: [] as string[] } : { ...mergeHooks(existing, ourHooks(o.agent, o.command)), removed: 0 };
  const changed = o.remove ? r.removed > 0 : r.added.length > 0;
  const res: InstallResult = {
    agent: o.agent, path: o.path, existed, wrote: false, added: r.added, removed: r.removed,
    already: !o.remove && !changed, config: r.merged, notes: o.notes ?? [],
  };
  if (o.write && changed) {
    mkdirSync(dirname(o.path), { recursive: true });
    if (existed) {
      const stamp = (o.now ?? new Date()).toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
      res.backup = `${o.path}.bak-${stamp}`;
      copyFileSync(o.path, res.backup);
    }
    writeFileSync(o.path, JSON.stringify(r.merged, null, 2) + '\n');
    res.wrote = true;
  }
  return res;
}
