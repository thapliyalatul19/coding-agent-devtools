import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import type { Agent } from './events.js';
import { parseToml } from './toml.js';
import { applyCodexTrust, CODEX_TRUST_RULE_VERSION, type TrustRecord, type TrustStatus } from './codextrust.js';

export type SourceKind =
  | 'managed' | 'user' | 'project' | 'local' | 'plugin' | 'plugin-dev' | 'file'
  | 'codex-system' | 'codex-user' | 'codex-project';

export const CLAUDE_SOURCES: SourceKind[] = ['managed', 'user', 'project', 'local', 'plugin', 'plugin-dev', 'file'];
export const CODEX_SOURCES: SourceKind[] = ['codex-system', 'codex-user', 'codex-project'];

export interface Handler {
  type: string;
  command?: string;
  args?: string[];
  shell?: string;
  timeout?: number;
  async?: boolean;
  asyncRewake?: boolean;
  onFailure?: string;
  if?: string;
  commandWindows?: string;
  raw: Record<string, any>;
}

export interface HookEntry {
  id: number;
  agent: Agent;
  source: SourceKind;
  alsoLoadedAs?: SourceKind[];
  file: string;
  plugin?: string;
  pluginRoot?: string;
  pluginData?: string;
  event: string;
  matcher: unknown;
  handler: Handler;
  /** Where in the file, e.g. hooks.PreToolUse[0].hooks[1] */
  where: string;
  /** Set when Claude Code or Codex would not run this hook at all, with the reason. */
  inactive?: string;
  /** Position in the file: matcher group and handler index (Codex trust keys use them). */
  groupIndex?: number;
  handlerIndex?: number;
  /** Codex only: what the trust record in config.toml says. */
  trust?: TrustStatus;
}

export interface SourceFile {
  source: SourceKind;
  alsoLoadedAs?: SourceKind[];
  agent: Agent;
  file: string;
  exists: boolean;
  error?: string;
  plugin?: string;
  hooks: number;
}

export interface Problem {
  file: string;
  where: string;
  message: string;
}

export interface NotifyEntry {
  file: string;
  argv: string[];
}

export interface Env {
  home: string;
  /** Project directory (where the session starts). */
  cwd: string;
  platform: NodeJS.Platform;
  /** ~/.claude, or CLAUDE_CONFIG_DIR. */
  claudeDir: string;
  /** ~/.codex, or CODEX_HOME. */
  codexHome: string;
  /** Folder that holds managed-settings.json; null skips managed settings. */
  managedDir?: string | null;
  /** Codex system folder; null skips it. */
  codexSystemDir?: string | null;
  /** Load only these files (hooks.json, settings.json or config.toml) instead of discovering. */
  files?: string[];
  /** Plugin root for --file (sets CLAUDE_PLUGIN_ROOT). */
  pluginRoot?: string;
  agents?: Agent[];
  sources?: SourceKind[];
}

export interface Loaded {
  hooks: HookEntry[];
  files: SourceFile[];
  problems: Problem[];
  notices: string[];
  notify: NotifyEntry[];
  env: Env;
  /** Codex trust records from [hooks.state] in config.toml, keyed as Codex writes them. */
  codexTrust: Map<string, TrustRecord>;
}

export function managedDir(platform: NodeJS.Platform): string {
  if (platform === 'darwin') return '/Library/Application Support/ClaudeCode';
  if (platform === 'win32') return 'C:\\Program Files\\ClaudeCode';
  return '/etc/claude-code';
}

export function codexSystemDir(platform: NodeJS.Platform, env: NodeJS.ProcessEnv = process.env): string {
  if (platform === 'win32') return join(env.ProgramData || 'C:\\ProgramData', 'OpenAI', 'Codex');
  return '/etc/codex';
}

export function readJsonFile(file: string): { exists: boolean; data?: any; error?: string } {
  if (!existsSync(file)) return { exists: false };
  try {
    const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    return { exists: true, data: JSON.parse(stripJsonComments(raw)) };
  } catch (e: any) {
    return { exists: true, error: String(e?.message ?? e) };
  }
}

function stripJsonComments(s: string): string {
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

function readTomlFile(file: string): { exists: boolean; data?: any; error?: string } {
  if (!existsSync(file)) return { exists: false };
  try {
    return { exists: true, data: parseToml(readFileSync(file, 'utf8')) };
  } catch (e: any) {
    return { exists: true, error: String(e?.message ?? e) };
  }
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function toHandler(raw: any): Handler {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    type: typeof r.type === 'string' ? r.type : '',
    command: typeof r.command === 'string' ? r.command : undefined,
    args: Array.isArray(r.args) ? r.args.map((a: unknown) => String(a)) : undefined,
    shell: typeof r.shell === 'string' ? r.shell : undefined,
    timeout: num(r.timeout) ?? (typeof r.timeout === 'string' && r.timeout.trim() !== '' && !isNaN(Number(r.timeout)) ? Number(r.timeout) : undefined),
    async: r.async === true,
    asyncRewake: r.asyncRewake === true,
    onFailure: typeof r.onFailure === 'string' ? r.onFailure : undefined,
    if: typeof r.if === 'string' ? r.if : undefined,
    commandWindows: typeof r.commandWindows === 'string' ? r.commandWindows : typeof r.command_windows === 'string' ? r.command_windows : undefined,
    raw: r,
  };
}

interface Ctx {
  agent: Agent;
  source: SourceKind;
  alsoLoadedAs?: SourceKind[];
  file: string;
  plugin?: string;
  pluginRoot?: string;
  pluginData?: string;
  inactive?: string;
  prefix: string;
}

/** Read an event map ({ "PreToolUse": [ { matcher, hooks: [...] } ] }). */
function readEventMap(map: any, ctx: Ctx, out: Loaded): number {
  let count = 0;
  if (!map || typeof map !== 'object' || Array.isArray(map)) {
    out.problems.push({ file: ctx.file, where: ctx.prefix || 'hooks', message: 'hooks must be an object keyed by event name' });
    return 0;
  }
  for (const [event, groups] of Object.entries(map)) {
    const at = `${ctx.prefix}${ctx.prefix ? '.' : ''}${event}`;
    if (!Array.isArray(groups)) {
      out.problems.push({ file: ctx.file, where: at, message: `the value of ${event} must be an array of matcher groups` });
      continue;
    }
    groups.forEach((g: any, gi: number) => {
      if (!g || typeof g !== 'object') {
        out.problems.push({ file: ctx.file, where: `${at}[${gi}]`, message: 'a matcher group must be an object with "matcher" and "hooks"' });
        return;
      }
      if (!Array.isArray(g.hooks)) {
        const looksLikeHandler = typeof g.command === 'string' || typeof g.type === 'string';
        out.problems.push({
          file: ctx.file, where: `${at}[${gi}]`,
          message: looksLikeHandler
            ? 'this looks like a hook handler placed directly in the event list; wrap it as { "matcher": "...", "hooks": [ { ... } ] }'
            : 'a matcher group needs a "hooks" array',
        });
        return;
      }
      g.hooks.forEach((h: any, hi: number) => {
        out.hooks.push({
          id: out.hooks.length + 1,
          agent: ctx.agent,
          source: ctx.source,
          alsoLoadedAs: ctx.alsoLoadedAs,
          file: ctx.file,
          plugin: ctx.plugin,
          pluginRoot: ctx.pluginRoot,
          pluginData: ctx.pluginData,
          event,
          matcher: 'matcher' in g ? g.matcher : undefined,
          handler: toHandler(h),
          where: `${at}[${gi}].hooks[${hi}]`,
          inactive: ctx.inactive,
          groupIndex: gi,
          handlerIndex: hi,
        });
        count++;
      });
    });
  }
  return count;
}

function addFile(out: Loaded, f: SourceFile) {
  out.files.push(f);
}

// ---------- Claude Code ----------

interface SettingsDoc { source: SourceKind; file: string; data?: any; display?: SourceFile }

function physicalPath(file: string): string {
  try { return realpathSync.native(file); }
  catch { return resolve(file); } // Keep missing/unreadable files visible through the normal reader.
}

function addAlias(first: SourceFile, source: SourceKind) {
  if (first.source !== source && !first.alsoLoadedAs!.includes(source)) first.alsoLoadedAs!.push(source);
}

function loadClaudeSettings(env: Env, out: Loaded, want: (s: SourceKind) => boolean): SettingsDoc[] {
  const docs: SettingsDoc[] = [];
  const list: { source: SourceKind; file: string }[] = [];
  if (env.managedDir !== null) {
    const dir = env.managedDir ?? managedDir(env.platform);
    list.push({ source: 'managed', file: join(dir, 'managed-settings.json') });
    const dropins = join(dir, 'managed-settings.d');
    try {
      for (const f of readdirSync(dropins).filter(n => n.endsWith('.json') && !n.startsWith('.')).sort()) list.push({ source: 'managed', file: join(dropins, f) });
    } catch { /* no drop-ins */ }
  }
  list.push({ source: 'user', file: join(env.claudeDir, 'settings.json') });
  list.push({ source: 'project', file: join(env.cwd, '.claude', 'settings.json') });
  list.push({ source: 'local', file: join(env.cwd, '.claude', 'settings.local.json') });
  const displayed = new Map<string, SourceFile>();
  for (const f of list) {
    const r = readJsonFile(f.file);
    const doc: SettingsDoc = { source: f.source, file: f.file, data: r.data };
    docs.push(doc); // Policy still sees every scope, in its original precedence order.
    if (!want(f.source)) continue;
    const key = physicalPath(f.file);
    const first = displayed.get(key);
    if (first) { addAlias(first, f.source); continue; }
    const sf: SourceFile = { source: f.source, alsoLoadedAs: [], agent: 'claude', file: f.file, exists: r.exists, error: r.error, hooks: 0 };
    displayed.set(key, sf);
    doc.display = sf;
    addFile(out, sf);
  }
  return docs;
}

/** disableAllHooks / allowManagedHooksOnly, as the docs describe them. */
function hookPolicy(docs: SettingsDoc[]): { disableNonManaged?: string; disableManaged?: string; managedOnly?: string } {
  const managed = docs.filter(d => d.source === 'managed' && d.data);
  const others = ['user', 'project', 'local'].map(s => docs.find(d => d.source === s)).filter(d => d?.data) as SettingsDoc[];
  const res: { disableNonManaged?: string; disableManaged?: string; managedOnly?: string } = {};
  const managedDisable = managed.find(d => typeof d.data.disableAllHooks === 'boolean');
  if (managedDisable?.data.disableAllHooks === true) {
    res.disableManaged = `disableAllHooks is true in ${managedDisable.file}`;
    res.disableNonManaged = res.disableManaged;
  }
  // highest precedence first: local, project, user
  for (const d of [...others].reverse()) {
    if (typeof d.data.disableAllHooks === 'boolean') {
      if (d.data.disableAllHooks && !res.disableNonManaged) res.disableNonManaged = `disableAllHooks is true in ${d.file}`;
      break;
    }
  }
  const only = managed.find(d => d.data.allowManagedHooksOnly === true);
  if (only) res.managedOnly = `allowManagedHooksOnly is true in ${only.file}`;
  return res;
}

interface PluginInstall { id: string; name: string; marketplace: string; root: string; version?: string }

function installedPlugins(env: Env, out: Loaded): PluginInstall[] {
  const pluginsDir = join(env.claudeDir, 'plugins');
  const record = join(pluginsDir, 'installed_plugins.json');
  const r = readJsonFile(record);
  const found: PluginInstall[] = [];
  if (r.error) out.notices.push(`Could not read ${record}: ${r.error}`);
  const plugins = r.data?.plugins;
  if (plugins && typeof plugins === 'object') {
    for (const [id, val] of Object.entries<any>(plugins)) {
      const entries: any[] = Array.isArray(val) ? val : [val];
      // prefer an install recorded for this project, then a user-scope one
      const pick = entries.find(e => e?.projectPath && resolve(e.projectPath) === resolve(env.cwd))
        ?? entries.find(e => !e?.projectPath || e?.scope === 'user')
        ?? undefined;
      if (!pick || typeof pick.installPath !== 'string') continue;
      const [name, marketplace = ''] = id.split('@');
      found.push({ id, name, marketplace, root: pick.installPath, version: pick.version });
    }
    return found;
  }
  // No record: fall back to the cache layout cache/<marketplace>/<plugin>/<version>/
  const cache = join(pluginsDir, 'cache');
  let mkts: string[] = [];
  try { mkts = readdirSync(cache); } catch { return found; }
  for (const m of mkts) {
    let names: string[] = [];
    try { names = readdirSync(join(cache, m)); } catch { continue; }
    for (const n of names) {
      let versions: string[] = [];
      try { versions = readdirSync(join(cache, m, n)).filter(v => statSync(join(cache, m, n, v)).isDirectory()); } catch { continue; }
      if (!versions.length) continue;
      versions.sort((a, b) => statSync(join(cache, m, n, b)).mtimeMs - statSync(join(cache, m, n, a)).mtimeMs);
      found.push({ id: `${n}@${m}`, name: n, marketplace: m, root: join(cache, m, n, versions[0]), version: versions[0] });
    }
  }
  return found;
}

function enabledState(docs: SettingsDoc[], id: string): { value?: boolean; file?: string; managed?: boolean } {
  const managed = docs.filter(d => d.source === 'managed' && d.data?.enabledPlugins && typeof d.data.enabledPlugins === 'object');
  for (const d of managed) if (typeof d.data.enabledPlugins[id] === 'boolean') return { value: d.data.enabledPlugins[id], file: d.file, managed: true };
  for (const s of ['local', 'project', 'user']) {
    const d = docs.find(x => x.source === s);
    const v = d?.data?.enabledPlugins?.[id];
    if (typeof v === 'boolean') return { value: v, file: d!.file };
  }
  return {};
}

/** Load a plugin's hooks: hooks/hooks.json plus the manifest's "hooks" (path, object or array). */
function loadPluginHooks(root: string, ctx: Omit<Ctx, 'file' | 'prefix'>, out: Loaded, want: boolean) {
  const files: string[] = [];
  const inline: { file: string; map: any }[] = [];
  const manifestFile = join(root, '.claude-plugin', 'plugin.json');
  const manifest = readJsonFile(manifestFile);
  const std = join(root, 'hooks', 'hooks.json');
  if (existsSync(std)) files.push(std);
  const decl = manifest.data?.hooks;
  for (const item of decl === undefined ? [] : Array.isArray(decl) ? decl : [decl]) {
    if (typeof item === 'string') {
      const p = resolve(root, item.replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, root));
      if (!files.includes(p)) files.push(p);
    } else if (item && typeof item === 'object') inline.push({ file: manifestFile, map: item });
  }
  if (!files.length && !inline.length) {
    if (want) addFile(out, { source: ctx.source, agent: 'claude', file: std, exists: false, plugin: ctx.plugin, hooks: 0 });
    return;
  }
  for (const f of files) {
    const r = readJsonFile(f);
    const sf: SourceFile = { source: ctx.source, agent: 'claude', file: f, exists: r.exists, error: r.error, plugin: ctx.plugin, hooks: 0 };
    if (want) addFile(out, sf);
    if (!want || !r.data) continue;
    if (!r.data.hooks) {
      out.problems.push({ file: f, where: '(top level)', message: 'a plugin hooks file must wrap the event map in a top-level "hooks" key; without it the file fails to load' });
      continue;
    }
    sf.hooks = readEventMap(r.data.hooks, { ...ctx, file: f, prefix: 'hooks' }, out);
  }
  for (const { file, map } of inline) {
    if (!want) continue;
    const before = out.hooks.length;
    readEventMap(map, { ...ctx, file, prefix: 'hooks' }, out);
    const sf = out.files.find(x => x.file === file);
    if (sf) sf.hooks += out.hooks.length - before;
    else addFile(out, { source: ctx.source, agent: 'claude', file, exists: true, plugin: ctx.plugin, hooks: out.hooks.length - before });
  }
}

function pluginDataDir(env: Env, id: string): string {
  return join(env.claudeDir, 'plugins', 'data', id.replace(/[^A-Za-z0-9_.-]/g, '-'));
}

function loadClaude(env: Env, out: Loaded, want: (s: SourceKind) => boolean) {
  const docs = loadClaudeSettings(env, out, want);
  const policy = hookPolicy(docs);
  for (const d of docs) {
    if (!d.display || !d.data?.hooks) continue;
    let inactive: string | undefined;
    if (d.source === 'managed') inactive = policy.disableManaged;
    else inactive = policy.disableNonManaged ?? (policy.managedOnly ? `blocked: ${policy.managedOnly}` : undefined);
    d.display.hooks = readEventMap(d.data.hooks, { agent: 'claude', source: d.source, alsoLoadedAs: d.display.alsoLoadedAs, file: d.file, prefix: 'hooks', inactive }, out);
  }
  if (policy.disableNonManaged) out.notices.push(`Hooks are switched off: ${policy.disableNonManaged}.`);
  if (policy.managedOnly) out.notices.push(`Only managed hooks run: ${policy.managedOnly}.`);

  if (want('plugin')) {
    for (const p of installedPlugins(env, out)) {
      const st = enabledState(docs, p.id);
      let enabled = st.value;
      if (enabled === undefined) {
        const m = readJsonFile(join(p.root, '.claude-plugin', 'plugin.json'));
        enabled = m.data?.defaultEnabled !== false;
      }
      let inactive: string | undefined = enabled ? undefined : `plugin ${p.id} is disabled${st.file ? ` in ${st.file}` : ''}`;
      if (!inactive && policy.disableNonManaged) inactive = policy.disableNonManaged;
      if (!inactive && policy.managedOnly && !(st.managed && st.value)) inactive = `blocked: ${policy.managedOnly}`;
      if (!existsSync(p.root)) {
        out.notices.push(`Plugin ${p.id} is recorded as installed at ${p.root}, but that folder is missing (Claude Code shows "not cached").`);
        continue;
      }
      loadPluginHooks(p.root, { agent: 'claude', source: 'plugin', plugin: p.id, pluginRoot: p.root, pluginData: pluginDataDir(env, p.id), inactive }, out, true);
    }
  }
  if (want('plugin-dev') && existsSync(join(env.cwd, '.claude-plugin', 'plugin.json'))) {
    const m = readJsonFile(join(env.cwd, '.claude-plugin', 'plugin.json'));
    const name = typeof m.data?.name === 'string' ? m.data.name : basename(env.cwd);
    loadPluginHooks(env.cwd, { agent: 'claude', source: 'plugin-dev', plugin: `${name} (this folder)`, pluginRoot: env.cwd, pluginData: pluginDataDir(env, `${name}-inline`) }, out, true);
  }
}

// ---------- Codex ----------

function gitRoot(dir: string): string | undefined {
  let d = resolve(dir);
  for (;;) {
    if (existsSync(join(d, '.git'))) return d;
    const up = dirname(d);
    if (up === d) return undefined;
    d = up;
  }
}

function codexDirs(env: Env): { source: SourceKind; dir: string }[] {
  const dirs: { source: SourceKind; dir: string }[] = [];
  if (env.codexSystemDir !== null) dirs.push({ source: 'codex-system', dir: env.codexSystemDir ?? codexSystemDir(env.platform) });
  dirs.push({ source: 'codex-user', dir: env.codexHome });
  const root = gitRoot(env.cwd) ?? resolve(env.cwd);
  const chain: string[] = [];
  let d = resolve(env.cwd);
  for (;;) {
    chain.unshift(d);
    if (d === root) break;
    const up = dirname(d);
    if (up === d) break;
    d = up;
  }
  for (const c of chain) dirs.push({ source: 'codex-project', dir: join(c, '.codex') });
  return dirs;
}

function loadCodexFile(file: string, source: SourceKind, out: Loaded, isToml: boolean, inactive?: string, alsoLoadedAs?: SourceKind[]): { disabled?: boolean } {
  const r = isToml ? readTomlFile(file) : readJsonFile(file);
  const sf: SourceFile = { source, alsoLoadedAs, agent: 'codex', file, exists: r.exists, error: r.error, hooks: 0 };
  addFile(out, sf);
  if (!r.data) return {};
  const res: { disabled?: boolean } = {};
  if (isToml) {
    const f = r.data.features;
    if (f && (f.hooks === false || f.codex_hooks === false)) res.disabled = true;
    if (Array.isArray(r.data.notify) && r.data.notify.length) out.notify.push({ file, argv: r.data.notify.map((x: unknown) => String(x)) });
  }
  let hooks = r.data.hooks;
  if (isToml && hooks && typeof hooks === 'object' && !Array.isArray(hooks) && 'state' in hooks) {
    // [hooks.state.'<file>:<event>:<n>:<n>'] is Codex's own trust record, not an event
    const { state, ...events } = hooks;
    if (state && typeof state === 'object') {
      for (const [k, v] of Object.entries(state as Record<string, any>)) {
        if (!v || typeof v !== 'object') continue;
        out.codexTrust.set(k, { file, trustedHash: typeof v.trusted_hash === 'string' ? v.trusted_hash : undefined, enabled: typeof v.enabled === 'boolean' ? v.enabled : undefined });
      }
    }
    hooks = Object.keys(events).length ? events : undefined;
  }
  if (hooks !== undefined) sf.hooks = readEventMap(hooks, { agent: 'codex', source, alsoLoadedAs, file, prefix: 'hooks', inactive }, out);
  return res;
}

function loadCodex(env: Env, out: Loaded, want: (s: SourceKind) => boolean) {
  const start = out.hooks.length;
  let disabledBy: string | undefined;
  const displayed = new Map<string, { file: SourceFile; disabled?: boolean }>();
  for (const { source, dir } of codexDirs(env)) {
    if (!want(source)) continue;
    for (const name of ['hooks.json', 'config.toml']) {
      const file = join(dir, name);
      const key = physicalPath(file);
      let seen = displayed.get(key);
      if (seen) addAlias(seen.file, source);
      else {
        const index = out.files.length;
        const result = loadCodexFile(file, source, out, name === 'config.toml', undefined, []);
        seen = { file: out.files[index], disabled: result.disabled };
        displayed.set(key, seen);
      }
      if (seen.disabled && source !== 'codex-system') disabledBy = file;
    }
  }
  if (disabledBy) {
    for (const h of out.hooks.slice(start)) if (!h.inactive && h.source !== 'codex-system') h.inactive = `hooks are off: [features] hooks = false in ${disabledBy}`;
    out.notices.push(`Codex hooks are switched off in ${disabledBy}.`);
  }
  if (out.hooks.length > start) codexTrustNotice(out, env);
}

function codexTrustNotice(out: Loaded, env: Env) {
  const t = applyCodexTrust(out.hooks, out.codexTrust, env.platform);
  const parts = [`${t.trusted} trusted`, `${t.modified} changed since trusted`, `${t.untrusted} never trusted`];
  if (t.disabled) parts.push(`${t.disabled} switched off`);
  if (t.unchecked) parts.push(`${t.unchecked} not checked`);
  out.notices.push(`Codex trust: ${parts.join(', ')} (Codex runs a non-managed hook only when it is trusted; hash rule of Codex ${CODEX_TRUST_RULE_VERSION}).`);
  if (t.ruleDoubt) out.notices.push('Codex trust: no recorded hash could be reproduced, so this Codex version may hash hooks differently; trust was not checked.');
}

// ---------- explicit files ----------

function loadExplicit(env: Env, out: Loaded) {
  let codexExplicit = false;
  for (const f0 of env.files ?? []) {
    const file = isAbsolute(f0) ? f0 : resolve(env.cwd, f0);
    const isToml = file.endsWith('.toml');
    const codex = isToml || file.split(/[\\/]/).includes('.codex') || (env.agents?.length === 1 && env.agents[0] === 'codex');
    if (codex) { loadCodexFile(file, 'file', out, isToml); codexExplicit = true; continue; }
    const r = readJsonFile(file);
    const sf: SourceFile = { source: 'file', agent: 'claude', file, exists: r.exists, error: r.error, hooks: 0 };
    addFile(out, sf);
    if (!r.data) continue;
    let root = env.pluginRoot ? resolve(env.cwd, env.pluginRoot) : undefined;
    if (!root && basename(file) === 'hooks.json' && basename(dirname(file)) === 'hooks') root = dirname(dirname(file));
    const ctx: Ctx = { agent: 'claude', source: 'file', file, prefix: 'hooks', pluginRoot: root, plugin: root ? basename(root) : undefined, pluginData: root ? pluginDataDir(env, basename(root)) : undefined };
    if (r.data.hooks !== undefined) sf.hooks = readEventMap(r.data.hooks, ctx, out);
    else sf.hooks = readEventMap(r.data, { ...ctx, prefix: '' }, out);
  }
  // with --file, check trust only when a config.toml with a trust record was given too
  if (codexExplicit && out.codexTrust.size) codexTrustNotice(out, env);
}

export function loadHooks(env: Env): Loaded {
  const out: Loaded = { hooks: [], files: [], problems: [], notices: [], notify: [], env, codexTrust: new Map() };
  const agents = env.agents ?? ['claude', 'codex'];
  const want = (s: SourceKind) => !env.sources || env.sources.includes(s);
  if (env.files?.length) {
    loadExplicit(env, out);
    return out;
  }
  if (agents.includes('claude')) loadClaude(env, out, want);
  if (agents.includes('codex')) loadCodex(env, out, want);
  return out;
}

export function sourceLabel(h: { source: SourceKind; plugin?: string; alsoLoadedAs?: SourceKind[] }): string {
  if ((h.source === 'plugin' || h.source === 'plugin-dev') && h.plugin) return `plugin ${h.plugin}`;
  return h.source + (h.alsoLoadedAs?.length ? ` (also loaded as ${h.alsoLoadedAs.join(', ')})` : '');
}
