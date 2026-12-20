import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';

export type Scope = 'managed' | 'user' | 'project' | 'local' | 'extra';
export type Kind = 'allow' | 'ask' | 'deny';

export interface RuleEntry {
  rule: string;
  kind: Kind;
  scope: Scope;
  sourceLabels?: Scope[];
  file: string;
  /** Directory that a rule starting with `/` is relative to. */
  base: string;
}

export interface SettingsFile {
  scope: Scope;
  sourceLabels?: Scope[];
  file: string;
  exists: boolean;
  error?: string;
  data?: any;
}

export interface LoadedSettings {
  files: SettingsFile[];
  rules: RuleEntry[];
  defaultMode: string;
  defaultModeSource?: string;
  additionalDirectories: string[];
  denyInsteadOfPrompting: boolean;
}

export interface Env {
  home: string;
  cwd: string;
  platform: NodeJS.Platform;
  /** Claude Code's config dir, normally ~/.claude (CLAUDE_CONFIG_DIR changes it). */
  claudeDir: string;
  extraSettings?: string[];
}

export function managedSettingsPath(platform: NodeJS.Platform): string {
  if (platform === 'darwin') return '/Library/Application Support/ClaudeCode/managed-settings.json';
  if (platform === 'win32') return 'C:\\Program Files\\ClaudeCode\\managed-settings.json';
  return '/etc/claude-code/managed-settings.json';
}

/** Lowest precedence first. */
export function settingsFiles(env: Env): { scope: Scope; file: string; base: string }[] {
  const claudeDir = env.claudeDir;
  const list: { scope: Scope; file: string; base: string }[] = [
    { scope: 'user', file: join(claudeDir, 'settings.json'), base: claudeDir },
    { scope: 'project', file: join(env.cwd, '.claude', 'settings.json'), base: env.cwd },
    { scope: 'local', file: join(env.cwd, '.claude', 'settings.local.json'), base: env.cwd },
  ];
  for (const f of env.extraSettings ?? []) list.push({ scope: 'extra', file: f, base: env.cwd });
  list.push({ scope: 'managed', file: managedSettingsPath(env.platform), base: env.cwd });
  return list;
}

export function readJson(file: string): { exists: boolean; data?: any; error?: string } {
  if (!existsSync(file)) return { exists: false };
  try {
    const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    return { exists: true, data: JSON.parse(stripJsonComments(raw)) };
  } catch (e: any) {
    return { exists: true, error: String(e?.message ?? e) };
  }
}

function stripJsonComments(s: string): string {
  // settings files are JSON, but tolerate // and /* */ comments people add by hand
  let out = '';
  let inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { out += c; if (c === '\\') { out += s[++i] ?? ''; } else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; out += '\n'; continue; }
    if (c === '/' && s[i + 1] === '*') { i += 2; while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) i++; i++; continue; }
    out += c;
  }
  return out;
}

export function loadSettings(env: Env): LoadedSettings {
  const files: SettingsFile[] = [];
  const rules: RuleEntry[] = [];
  let defaultMode = 'default';
  let defaultModeSource: string | undefined;
  const additionalDirectories: string[] = [];
  let denyInsteadOfPrompting = false;
  const seen = new Map<string, SettingsFile>();
  const directoryIds = new Set<string>();
  const identity = (file: string) => {
    let full = resolve(file);
    try { full = realpathSync.native(full); } catch { /* nonexistent paths still dedupe lexically */ }
    return env.platform === 'win32' ? full.toLowerCase() : full;
  };
  for (const f of settingsFiles(env)) {
    const id = identity(f.file);
    const prior = seen.get(id);
    if (prior) {
      if (!prior.sourceLabels!.includes(f.scope)) prior.sourceLabels!.push(f.scope);
      continue;
    }
    const r = readJson(f.file);
    const sourceLabels: Scope[] = [f.scope];
    const loaded = { scope: f.scope, sourceLabels, file: f.file, exists: r.exists, error: r.error, data: r.data };
    files.push(loaded);
    seen.set(id, loaded);
    if (!r.data || typeof r.data !== 'object') continue;
    const p = r.data.permissions ?? {};
    for (const kind of ['allow', 'ask', 'deny'] as Kind[]) {
      const arr = Array.isArray(p[kind]) ? p[kind] : [];
      for (const rule of arr) if (typeof rule === 'string') rules.push({ rule: rule.trim(), kind, scope: f.scope, sourceLabels, file: f.file, base: f.base });
    }
    if (typeof p.defaultMode === 'string') { defaultMode = p.defaultMode; defaultModeSource = f.file; }
    if (Array.isArray(p.additionalDirectories)) for (const d of p.additionalDirectories) if (typeof d === 'string') {
      const expanded = d === '~' ? env.home : /^~[\\/]/.test(d) ? resolve(env.home, d.slice(2)) : resolve(env.cwd, d);
      const dirId = identity(expanded);
      if (!directoryIds.has(dirId)) { directoryIds.add(dirId); additionalDirectories.push(d); }
    }
    if (p.denyInsteadOfPrompting === true || r.data.denyInsteadOfPrompting === true) denyInsteadOfPrompting = true;
  }
  return { files, rules, defaultMode, defaultModeSource, additionalDirectories, denyInsteadOfPrompting };
}
