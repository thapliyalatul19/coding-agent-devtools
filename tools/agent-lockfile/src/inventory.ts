import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { hashFiles, hashSingleFile, hashTree, readTextFiles, hashContent, TreeHash } from './hash.js';
import { analyzeLaunch, displayLaunch, fileArgs, launchHash, normalizedLaunch, readLaunch, PinInfo, Launch } from './pin.js';
import { scanTexts, signalsOf, RiskFinding } from './risk.js';
import { toolsOf } from './frontmatter.js';
import { parseToml } from './toml.js';
import { isDir, isFile, isObject, readJson, readText, redact, sha256, stableStringify, toPosix } from './util.js';

export type Agent = 'claude' | 'codex' | 'cursor';
export type Kind = 'skill' | 'command' | 'agent' | 'rule' | 'hooks' | 'plugin' | 'marketplace' | 'plugin-ref' | 'marketplace-ref' | 'mcp';

export interface Capabilities {
  /** Hook fingerprints: `Event[matcher]#hash`. */
  hooks: string[];
  allowedTools: string[];
  /** MCP servers an item bundles: `name#hash`. */
  mcpServers: string[];
}

export interface Item {
  id: string;
  agent: Agent;
  kind: Kind;
  scope: string;
  name: string;
  /** Display path: relative to the project, or starting with ~. */
  path: string;
  version?: string;
  ref?: string;
  source?: string;
  hash: string;
  files?: Record<string, string>;
  launch?: { display: string; type: string; envKeys: string[]; headerKeys: string[] };
  pin?: PinInfo;
  autoUpdate?: boolean;
  disabled?: boolean;
  capabilities: Capabilities;
  signals: string[];
  /** Estimated time (ms) this content arrived on disk: newest file time, or the install record. */
  contentTime?: number;
  // Runtime only (not written to the lockfile):
  absRoot?: string;
  texts?: Map<string, string>;
  findings?: RiskFinding[];
  details?: Record<string, string>;
  /** Pins of MCP servers bundled in a plugin or skill folder. */
  bundledPins?: { name: string; pin: PinInfo; display: string }[];
  notes?: string[];
}

export interface Context {
  mode: 'project' | 'global';
  /** Direct callers remain inclusive. CLI global inventories opt out before hashing. */
  includeLocal?: boolean;
  home: string;
  cwd: string;
  claudeDir: string;
  claudeJson: string;
  codexHome: string;
  pluginsRoot: string;
}

export function makeContext(opts: { mode: 'project' | 'global'; home: string; cwd: string; env?: NodeJS.ProcessEnv; includeLocal?: boolean }): Context {
  const env = opts.env ?? process.env;
  const claudeDir = env.CLAUDE_CONFIG_DIR ? resolve(env.CLAUDE_CONFIG_DIR) : join(opts.home, '.claude');
  const claudeJsonCandidates = env.CLAUDE_CONFIG_DIR ? [join(claudeDir, '.claude.json'), join(opts.home, '.claude.json')] : [join(opts.home, '.claude.json')];
  return {
    mode: opts.mode,
    includeLocal: opts.includeLocal ?? true,
    home: opts.home,
    cwd: opts.cwd,
    claudeDir,
    claudeJson: claudeJsonCandidates.find(isFile) ?? claudeJsonCandidates[0],
    codexHome: env.CODEX_HOME ? resolve(env.CODEX_HOME) : join(opts.home, '.codex'),
    pluginsRoot: env.CLAUDE_CODE_PLUGIN_CACHE_DIR ? resolve(env.CLAUDE_CODE_PLUGIN_CACHE_DIR) : join(claudeDir, 'plugins'),
  };
}

export function displayPath(ctx: Context, abs: string): string {
  if (ctx.mode === 'project') {
    const rel = relative(ctx.cwd, abs);
    if (!rel.startsWith('..') && !isAbsolute(rel)) return toPosix(rel) || '.';
  }
  const relHome = relative(ctx.home, abs);
  if (!relHome.startsWith('..') && !isAbsolute(relHome)) return '~/' + toPosix(relHome);
  return toPosix(abs);
}

function listDirs(dir: string): string[] {
  try {
    return readdirSync(dir).filter(n => !n.startsWith('.') && isDir(join(dir, n))).sort();
  } catch { return []; }
}

function listFilesDeep(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  const walk = (d: string, rel: string) => {
    let names: string[];
    try { names = readdirSync(d).sort(); } catch { return; }
    for (const n of names) {
      const abs = join(d, n);
      const r = rel ? `${rel}/${n}` : n;
      if (isDir(abs)) { if (!n.startsWith('.') && n !== 'node_modules') walk(abs, r); }
      else if (ext.test(n)) out.push(r);
    }
  };
  walk(dir, '');
  return out;
}

function emptyCaps(): Capabilities {
  return { hooks: [], allowedTools: [], mcpServers: [] };
}

function short(s: string): string {
  return sha256(s).slice(0, 12);
}

/** Hook fingerprints from a hooks object ({ Event: [{ matcher, hooks: [...] }] }). */
export function hookFingerprints(hooks: unknown, details: Record<string, string>): string[] {
  const out: string[] = [];
  if (!isObject(hooks)) return out;
  for (const event of Object.keys(hooks).sort()) {
    const groups = Array.isArray(hooks[event]) ? hooks[event] : [];
    for (const g of groups) {
      if (!isObject(g)) continue;
      const matcher = typeof g.matcher === 'string' && g.matcher ? g.matcher : '*';
      const list = Array.isArray(g.hooks) ? g.hooks : [g];
      for (const h of list) {
        if (!isObject(h)) continue;
        const fp = `${event}[${matcher}]#${short(stableStringify(h))}`;
        const what = typeof h.command === 'string' ? h.command : typeof h.url === 'string' ? h.url : typeof h.prompt === 'string' ? `prompt: ${h.prompt}` : String(h.type ?? 'hook');
        details[fp] = `${event}[${matcher}] ${what}`;
        out.push(fp);
      }
    }
  }
  return out;
}

interface FolderInfo {
  tree: TreeHash;
  texts: Map<string, string>;
  caps: Capabilities;
  details: Record<string, string>;
  bundledPins: { name: string; pin: PinInfo; display: string }[];
}

/** Reads a skill, plugin or other extension folder: hashes it, scans its text, and lists the hooks, tools and MCP servers it declares. */
export function analyzeFolder(abs: string): FolderInfo {
  const tree = hashTree(abs);
  const texts = readTextFiles(abs, Object.keys(tree.files).slice(0, 3000));
  const caps = emptyCaps();
  const details: Record<string, string> = {};
  const bundledPins: FolderInfo['bundledPins'] = [];
  for (const [rel, text] of texts) {
    if (/\.(md|mdc)$/i.test(rel)) caps.allowedTools.push(...toolsOf(text));
  }
  const manifest = readJson(join(abs, '.claude-plugin', 'plugin.json')) ?? readJson(join(abs, '.cursor-plugin', 'plugin.json'));
  const hookSources: unknown[] = [];
  const hooksJson = readJson(join(abs, 'hooks', 'hooks.json'));
  if (isObject(hooksJson)) hookSources.push(hooksJson.hooks ?? hooksJson);
  const mcpSources: unknown[] = [];
  const mcpJson = readJson(join(abs, '.mcp.json'));
  if (isObject(mcpJson)) mcpSources.push(mcpJson.mcpServers ?? mcpJson);
  if (isObject(manifest)) {
    const refs = (v: unknown) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);
    if (isObject(manifest.hooks)) hookSources.push(manifest.hooks.hooks ?? manifest.hooks);
    for (const p of refs(manifest.hooks)) {
      if (p.replace(/^\.\//, '') === 'hooks/hooks.json') continue;
      const j = readJson(join(abs, p));
      if (isObject(j)) hookSources.push(j.hooks ?? j);
    }
    if (isObject(manifest.mcpServers)) mcpSources.push(manifest.mcpServers);
    for (const p of refs(manifest.mcpServers)) {
      if (p.replace(/^\.\//, '') === '.mcp.json') continue;
      const j = readJson(join(abs, p));
      if (isObject(j)) mcpSources.push(j.mcpServers ?? j);
    }
  }
  for (const h of hookSources) caps.hooks.push(...hookFingerprints(h, details));
  for (const servers of mcpSources) {
    if (!isObject(servers)) continue;
    for (const name of Object.keys(servers).sort()) {
      const launch = readLaunch(servers[name]);
      const fp = `${name}#${launchHash(launch).slice(0, 12)}`;
      const display = displayLaunch(launch);
      details[fp] = `${name}: ${display}`;
      caps.mcpServers.push(fp);
      bundledPins.push({ name, pin: analyzeLaunch(launch), display });
    }
  }
  caps.hooks = [...new Set(caps.hooks)].sort();
  caps.allowedTools = [...new Set(caps.allowedTools)].sort();
  caps.mcpServers = [...new Set(caps.mcpServers)].sort();
  return { tree, texts, caps, details, bundledPins };
}

function folderItem(ctx: Context, base: Omit<Item, 'hash' | 'capabilities' | 'signals' | 'path'>, abs: string): Item {
  const info = analyzeFolder(abs);
  const scan = scanTexts(info.texts);
  const notes = info.tree.truncated ? ['more than 5000 files: only the first 5000 are hashed'] : undefined;
  return {
    ...base,
    path: displayPath(ctx, abs),
    hash: 'sha256-' + info.tree.hash,
    files: info.tree.files,
    capabilities: info.caps,
    signals: signalsOf(scan),
    contentTime: base.contentTime ?? (info.tree.newestMtime || undefined),
    absRoot: abs,
    texts: info.texts,
    findings: scan.findings,
    details: info.details,
    bundledPins: info.bundledPins,
    notes,
  };
}

function fileItem(ctx: Context, base: Omit<Item, 'hash' | 'capabilities' | 'signals' | 'path'>, abs: string, name: string): Item {
  const tree = hashSingleFile(abs, name);
  const text = readText(abs);
  const texts = new Map<string, string>();
  if (text !== undefined && !text.includes('\0')) texts.set(name, text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'));
  const scan = scanTexts(texts);
  const caps = emptyCaps();
  if (text) caps.allowedTools = toolsOf(text);
  return {
    ...base,
    path: displayPath(ctx, abs),
    hash: 'sha256-' + tree.hash,
    files: tree.files,
    capabilities: caps,
    signals: signalsOf(scan),
    contentTime: tree.newestMtime || undefined,
    absRoot: abs,
    texts,
    findings: scan.findings,
    details: {},
  };
}

function expandHome(ctx: Context, p: string): string {
  if (p === '~' || p.startsWith('~/') || p.startsWith('~\\')) return join(ctx.home, p.slice(2));
  return p;
}

/** One MCP server entry from any client. File paths in its command line are hashed too. */
export function mcpItem(ctx: Context, agent: Agent, scope: string, name: string, entry: unknown, cfgAbs: string, idPrefix?: string): Item {
  const launch: Launch = readLaunch(entry);
  const raw = analyzeLaunch(launch);
  const pin = { ...raw, package: raw.package ? redact(raw.package) : undefined, version: raw.version ? redact(raw.version) : raw.version };
  const files: Record<string, string> = { 'launch.json': sha256(stableStringify(normalizedLaunch(launch))) };
  let contentTime: number | undefined;
  const texts = new Map<string, string>();
  const baseDir = launch.cwd ? resolve(ctx.cwd, expandHome(ctx, launch.cwd)) : ctx.mode === 'project' ? ctx.cwd : ctx.home;
  for (const a of fileArgs(launch)) {
    const abs = resolve(baseDir, expandHome(ctx, a));
    if (!isFile(abs)) continue;
    try {
      const st = statSync(abs);
      if (st.size > 20 * 1024 * 1024) continue;
      const buf = readFileSync(abs);
      const key = 'file:' + displayPath(ctx, abs);
      files[key] = hashContent(buf);
      contentTime = Math.max(contentTime ?? 0, st.mtimeMs);
      if (!buf.subarray(0, 8000).includes(0) && st.size < 1024 * 1024) texts.set(key, buf.toString('utf8').replace(/\r\n?/g, '\n'));
    } catch { /* unreadable */ }
  }
  // The command line itself is scanned too (e.g. `bash -c "curl ... | sh"`).
  texts.set('launch.sh', [launch.command ?? '', ...launch.args, launch.url ?? ''].join(' '));
  const scan = scanTexts(texts);
  texts.delete('launch.sh');
  const e = isObject(entry) ? entry : {};
  const disabled = e.enabled === false || e.disabled === true;
  return {
    id: `${agent}:mcp:${idPrefix ?? scope}:${name}`,
    agent, kind: 'mcp', scope, name,
    path: displayPath(ctx, cfgAbs),
    version: pin.version || undefined,
    source: pin.package,
    hash: 'sha256-' + hashFiles(files),
    files,
    launch: { display: displayLaunch(launch), type: String(normalizedLaunch(launch).type), envKeys: Object.keys(launch.env).sort(), headerKeys: Object.keys(launch.headers).sort() },
    pin: disabled ? { ...pin, status: 'disabled', reason: 'disabled in config' } : pin,
    disabled: disabled || undefined,
    capabilities: emptyCaps(),
    signals: signalsOf(scan),
    contentTime,
    texts,
    findings: scan.findings,
    details: {},
  };
}

function mcpFromJsonFile(ctx: Context, items: Item[], agent: Agent, scope: string, abs: string, key = 'mcpServers') {
  const j = readJson(abs);
  if (!isObject(j) || !isObject(j[key])) return;
  for (const name of Object.keys(j[key]).sort()) items.push(mcpItem(ctx, agent, scope, name, j[key][name], abs));
}

function mcpFromCodexToml(ctx: Context, items: Item[], scope: string, abs: string) {
  const text = readText(abs);
  if (text === undefined) return;
  const t = parseToml(text);
  const servers = isObject(t.mcp_servers) ? t.mcp_servers : isObject(t['mcp-servers']) ? t['mcp-servers'] : undefined;
  if (!servers) return;
  for (const name of Object.keys(servers).sort()) items.push(mcpItem(ctx, 'codex', scope, name, servers[name], abs));
}

/** Reads the HEAD commit of a git checkout without running git. */
export function gitHead(dir: string): string | undefined {
  const head = readText(join(dir, '.git', 'HEAD'))?.trim();
  if (!head) return undefined;
  if (/^[0-9a-f]{40}$/i.test(head)) return head;
  const ref = /^ref:\s*(.+)$/.exec(head)?.[1];
  if (!ref) return undefined;
  const direct = readText(join(dir, '.git', ...ref.split('/')))?.trim();
  if (direct && /^[0-9a-f]{40}$/i.test(direct)) return direct;
  const packed = readText(join(dir, '.git', 'packed-refs')) ?? '';
  const line = packed.split('\n').find(l => l.endsWith(' ' + ref));
  return line?.slice(0, 40);
}

interface SyncedEntry { name: string; abs: string; version?: string; time?: number }

/**
 * Folders synced from claude.ai: `<root>/<account bucket>/<name>/`, with a manifest.json in each bucket
 * listing { name, version, updatedAt }. Read tolerantly; a folder with its own SKILL.md or
 * .claude-plugin directly under <root> counts too.
 */
export function syncedEntries(root: string): SyncedEntry[] {
  const out: SyncedEntry[] = [];
  for (const bucket of listDirs(root)) {
    const b = join(root, bucket);
    if (isFile(join(b, 'SKILL.md')) || isDir(join(b, '.claude-plugin'))) { out.push({ name: bucket, abs: b }); continue; }
    const manifest = readJson(join(b, 'manifest.json'));
    const list: any[] = isObject(manifest) ? [...(Array.isArray(manifest.plugins) ? manifest.plugins : []), ...(Array.isArray(manifest.skills) ? manifest.skills : [])] : [];
    for (const name of listDirs(b)) {
      const m = list.find(x => isObject(x) && x.name === name);
      out.push({ name, abs: join(b, name), version: m?.version != null ? String(m.version) : undefined, time: parseTime(m?.updatedAt) });
    }
  }
  return out;
}

function claudeContent(ctx: Context, items: Item[], dir: string, scope: string) {
  for (const name of listDirs(join(dir, 'skills'))) {
    const abs = join(dir, 'skills', name);
    if (name === 'synced' && !isFile(join(abs, 'SKILL.md'))) {
      for (const e of syncedEntries(abs)) {
        items.push(folderItem(ctx, { id: `claude:skill:${scope}:${e.name}@synced`, agent: 'claude', kind: 'skill', scope, name: `${e.name}@synced`, version: e.version, source: 'claude.ai sync', contentTime: e.time }, e.abs));
      }
      continue;
    }
    const isPlugin = isFile(join(abs, '.claude-plugin', 'plugin.json'));
    if (ctx.mode === 'global' && ctx.includeLocal === false && !isPlugin) continue;
    items.push(folderItem(ctx, { id: `claude:skill:${scope}:${name}`, agent: 'claude', kind: 'skill', scope, name, source: isPlugin ? 'skills-dir plugin' : undefined }, abs));
  }
  for (const [kind, sub] of [['command', 'commands'], ['agent', 'agents']] as const) {
    if (ctx.mode === 'global' && ctx.includeLocal === false) continue;
    for (const rel of listFilesDeep(join(dir, sub), /\.md$/i)) {
      if (/(^|\/)readme\.md$/i.test(rel)) continue;
      const name = rel.replace(/\.md$/i, '');
      items.push(fileItem(ctx, { id: `claude:${kind}:${scope}:${name}`, agent: 'claude', kind, scope, name }, join(dir, sub, ...rel.split('/')), rel.split('/').pop()!));
    }
  }
  // Hooks: the hooks block in settings.json plus a hooks/ folder of scripts, if there is one.
  const settingsPath = join(dir, 'settings.json');
  const settings = readJson(settingsPath);
  const hooksDir = join(dir, 'hooks');
  const hasHooks = isObject(settings) && isObject(settings.hooks) && Object.keys(settings.hooks).length > 0;
  if (hasHooks || isDir(hooksDir)) {
    const details: Record<string, string> = {};
    const fps = hasHooks ? hookFingerprints(settings.hooks, details) : [];
    const tree = isDir(hooksDir) ? hashTree(hooksDir) : undefined;
    const files: Record<string, string> = { 'settings.json#hooks': sha256(stableStringify(hasHooks ? settings.hooks : {})) };
    for (const [k, v] of Object.entries(tree?.files ?? {})) files[`hooks/${k}`] = v;
    const texts = tree ? new Map([...readTextFiles(hooksDir, Object.keys(tree.files))].map(([k, v]) => [`hooks/${k}`, v])) : new Map<string, string>();
    texts.set('settings.json#hooks', Object.values(details).join('\n'));
    const scan = scanTexts(texts);
    texts.delete('settings.json#hooks');
    items.push({
      id: `claude:hooks:${scope}`, agent: 'claude', kind: 'hooks', scope, name: 'hooks',
      path: displayPath(ctx, hasHooks ? settingsPath : hooksDir),
      hash: 'sha256-' + hashFiles(files), files,
      capabilities: { hooks: fps, allowedTools: [], mcpServers: [] },
      signals: signalsOf(scan), contentTime: tree?.newestMtime || undefined,
      absRoot: hooksDir, texts, findings: scan.findings, details,
    });
  }
  return settings;
}

/** Cursor skills, subagents, commands and hooks under one `.cursor` folder (project or home). */
function cursorContent(ctx: Context, items: Item[], dir: string, scope: string) {
  const skipLocal = ctx.mode === 'global' && ctx.includeLocal === false;
  if (!skipLocal) {
    // Only skills/ is read: never skills-cursor/ (Cursor's own bundled skills) or projects/*/mcps (Cursor-managed stubs).
    for (const name of listDirs(join(dir, 'skills'))) {
      items.push(folderItem(ctx, { id: `cursor:skill:${scope}:${name}`, agent: 'cursor', kind: 'skill', scope, name }, join(dir, 'skills', name)));
    }
    for (const [kind, sub] of [['command', 'commands'], ['agent', 'agents']] as const) {
      for (const rel of listFilesDeep(join(dir, sub), /\.md$/i)) {
        if (/(^|\/)readme\.md$/i.test(rel)) continue;
        const name = rel.replace(/\.md$/i, '');
        items.push(fileItem(ctx, { id: `cursor:${kind}:${scope}:${name}`, agent: 'cursor', kind, scope, name }, join(dir, sub, ...rel.split('/')), rel.split('/').pop()!));
      }
    }
  }
  const hooksPath = join(dir, 'hooks.json');
  const parsed = readJson(hooksPath);
  const block = isObject(parsed) ? (isObject(parsed.hooks) ? parsed.hooks : undefined) : undefined;
  const hasHooks = block !== undefined && Object.keys(block).length > 0;
  const hooksDir = join(dir, 'hooks');
  if (hasHooks || isDir(hooksDir)) {
    const details: Record<string, string> = {};
    const fps = hasHooks ? hookFingerprints(block, details) : [];
    const tree = isDir(hooksDir) ? hashTree(hooksDir) : undefined;
    const files: Record<string, string> = { 'hooks.json#hooks': sha256(stableStringify(hasHooks ? block : {})) };
    for (const [k, v] of Object.entries(tree?.files ?? {})) files[`hooks/${k}`] = v;
    const texts = tree ? new Map([...readTextFiles(hooksDir, Object.keys(tree.files))].map(([k, v]) => [`hooks/${k}`, v])) : new Map<string, string>();
    texts.set('hooks.json#hooks', Object.values(details).join('\n'));
    const scan = scanTexts(texts);
    texts.delete('hooks.json#hooks');
    items.push({
      id: `cursor:hooks:${scope}`, agent: 'cursor', kind: 'hooks', scope, name: 'hooks',
      path: displayPath(ctx, hasHooks ? hooksPath : hooksDir),
      hash: 'sha256-' + hashFiles(files), files,
      capabilities: { hooks: fps, allowedTools: [], mcpServers: [] },
      signals: signalsOf(scan), contentTime: tree?.newestMtime || undefined,
      absRoot: hooksDir, texts, findings: scan.findings, details,
    });
  }
}

/** Cursor plugins: any folder with .cursor-plugin/plugin.json under ~/.cursor/plugins (local installs and marketplace installs). */
function cursorPlugins(ctx: Context, items: Item[]) {
  const root = join(ctx.home, '.cursor', 'plugins');
  const found: string[] = [];
  const walk = (d: string, depth: number) => {
    if (isFile(join(d, '.cursor-plugin', 'plugin.json'))) { found.push(d); return; }
    if (depth >= 6) return;
    for (const n of listDirs(d)) walk(join(d, n), depth + 1);
  };
  walk(root, 0);
  for (const abs of found) {
    const m = readJson(join(abs, '.cursor-plugin', 'plugin.json'));
    const fallback = abs.split(/[\\/]/).pop()!;
    const name = isObject(m) && typeof m.name === 'string' && m.name ? m.name : fallback;
    const version = isObject(m) && m.version != null ? String(m.version) : undefined;
    // The id carries the folder path under ~/.cursor/plugins so two plugins sharing a manifest name stay distinct and stable.
    const rel = relative(root, abs).split(/[\\/]/).join('/');
    items.push(folderItem(ctx, { id: `cursor:plugin:user:${rel}`, agent: 'cursor', kind: 'plugin', scope: 'user', name, version, source: 'cursor plugin' }, abs));
  }
}

function marketplaceSourcePin(src: unknown): PinInfo {
  if (!isObject(src)) return { status: 'local', reason: 'unknown source' };
  const kind = String(src.source ?? '');
  if (kind === 'directory' || kind === 'file' || kind === 'settings') return { status: 'local', reason: `${kind} source` };
  const sha = typeof src.sha === 'string' ? src.sha : /^[0-9a-f]{40}$/i.test(String(src.ref ?? '')) ? String(src.ref) : '';
  if (sha) return { status: 'pinned', runner: 'git', version: sha, reason: 'commit sha' };
  const ref = typeof src.ref === 'string' ? src.ref : '';
  return { status: 'unpinned', runner: 'git', version: ref, reason: ref ? `ref "${ref}" can move` : 'follows the default branch' };
}

function describeSource(src: unknown): string | undefined {
  if (!isObject(src)) return typeof src === 'string' ? src : undefined;
  const where = src.repo ?? src.url ?? src.path ?? src.package ?? src.name;
  return [src.source, where].filter(Boolean).join(':') + (src.ref ? `#${src.ref}` : '') + (src.sha ? `@${String(src.sha).slice(0, 12)}` : '');
}

function projectInventory(ctx: Context, items: Item[]) {
  const dir = join(ctx.cwd, '.claude');
  const settings = claudeContent(ctx, items, dir, 'project');
  if (isObject(settings)) {
    const settingsPath = join(dir, 'settings.json');
    if (isObject(settings.enabledPlugins)) {
      for (const id of Object.keys(settings.enabledPlugins).sort()) {
        const v = settings.enabledPlugins[id];
        items.push({
          id: `claude:plugin-ref:project:${id}`, agent: 'claude', kind: 'plugin-ref', scope: 'project', name: id,
          path: displayPath(ctx, settingsPath), hash: 'sha256-' + sha256(stableStringify({ id, v })),
          capabilities: emptyCaps(), signals: [], version: v === false ? 'disabled' : undefined, disabled: v === false || undefined, details: {},
        });
      }
    }
    if (isObject(settings.extraKnownMarketplaces)) {
      for (const name of Object.keys(settings.extraKnownMarketplaces).sort()) {
        const decl = settings.extraKnownMarketplaces[name];
        const src = isObject(decl) ? decl.source : undefined;
        const pin = marketplaceSourcePin(src);
        items.push({
          id: `claude:marketplace-ref:project:${name}`, agent: 'claude', kind: 'marketplace-ref', scope: 'project', name,
          path: displayPath(ctx, settingsPath), hash: 'sha256-' + sha256(stableStringify(decl)), source: describeSource(src),
          ref: pin.version || undefined, pin, autoUpdate: isObject(decl) && typeof decl.autoUpdate === 'boolean' ? decl.autoUpdate : undefined,
          capabilities: emptyCaps(), signals: [], details: {},
        });
      }
    }
  }
  mcpFromJsonFile(ctx, items, 'claude', 'project', join(ctx.cwd, '.mcp.json'));
  mcpFromCodexToml(ctx, items, 'project', join(ctx.cwd, '.codex', 'config.toml'));
  for (const name of listDirs(join(ctx.cwd, '.agents', 'skills'))) {
    items.push(folderItem(ctx, { id: `codex:skill:project:${name}`, agent: 'codex', kind: 'skill', scope: 'project', name }, join(ctx.cwd, '.agents', 'skills', name)));
  }
  mcpFromJsonFile(ctx, items, 'cursor', 'project', join(ctx.cwd, '.cursor', 'mcp.json'));
  cursorContent(ctx, items, join(ctx.cwd, '.cursor'), 'project');
  if (isFile(join(ctx.cwd, 'AGENTS.md'))) {
    items.push(fileItem(ctx, { id: 'cursor:rule:project:AGENTS.md', agent: 'cursor', kind: 'rule', scope: 'project', name: 'AGENTS.md' }, join(ctx.cwd, 'AGENTS.md'), 'AGENTS.md'));
  }
  for (const rel of listFilesDeep(join(ctx.cwd, '.cursor', 'rules'), /\.(mdc|md)$/i)) {
    const name = rel.replace(/\.(mdc|md)$/i, '');
    items.push(fileItem(ctx, { id: `cursor:rule:project:${name}`, agent: 'cursor', kind: 'rule', scope: 'project', name }, join(ctx.cwd, '.cursor', 'rules', ...rel.split('/')), rel.split('/').pop()!));
  }
}

function parseTime(v: unknown): number | undefined {
  if (typeof v !== 'string' && typeof v !== 'number') return undefined;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : undefined;
}

const DEFAULT_AUTO_UPDATE = new Set(['claude-plugins-official']);

function globalInventory(ctx: Context, items: Item[]) {
  claudeContent(ctx, items, ctx.claudeDir, 'user');
  const pluginsRoot = ctx.pluginsRoot;

  // Marketplaces Claude Code has fetched.
  const known = readJson(join(pluginsRoot, 'known_marketplaces.json'));
  const userSettings = readJson(join(ctx.claudeDir, 'settings.json'));
  const extra = isObject(userSettings) && isObject(userSettings.extraKnownMarketplaces) ? userSettings.extraKnownMarketplaces : {};
  if (isObject(known)) {
    for (const name of Object.keys(known).sort()) {
      const m = known[name];
      if (!isObject(m)) continue;
      const loc = typeof m.installLocation === 'string' ? m.installLocation : join(pluginsRoot, 'marketplaces', name);
      const catalogPath = join(loc, '.claude-plugin', 'marketplace.json');
      const catalog = isFile(catalogPath) ? hashSingleFile(catalogPath, 'marketplace.json') : undefined;
      const files: Record<string, string> = catalog ? { ...catalog.files } : { 'source.json': sha256(stableStringify(m.source ?? null)) };
      const texts = new Map<string, string>();
      const catText = catalog ? readText(catalogPath) : undefined;
      if (catText) texts.set('marketplace.json', catText.replace(/\r\n?/g, '\n'));
      const scan = scanTexts(texts);
      const autoUpdate = isObject(extra[name]) && typeof extra[name].autoUpdate === 'boolean' ? extra[name].autoUpdate
        : typeof m.autoUpdate === 'boolean' ? m.autoUpdate : DEFAULT_AUTO_UPDATE.has(name);
      items.push({
        id: `claude:marketplace:${name}`, agent: 'claude', kind: 'marketplace', scope: 'user', name,
        path: displayPath(ctx, isDir(loc) ? loc : join(pluginsRoot, 'known_marketplaces.json')),
        source: describeSource(m.source), ref: gitHead(loc), hash: 'sha256-' + hashFiles(files), files,
        pin: marketplaceSourcePin(m.source), autoUpdate,
        capabilities: emptyCaps(), signals: signalsOf(scan),
        contentTime: parseTime(m.lastUpdated) ?? catalog?.newestMtime,
        absRoot: isDir(loc) ? loc : undefined, texts, findings: scan.findings, details: {},
      });
    }
  }

  // Installed plugins (version 1: one record per id; version 2: a list per id).
  const installed = readJson(join(pluginsRoot, 'installed_plugins.json'));
  const records = isObject(installed) && isObject(installed.plugins) ? installed.plugins : isObject(installed) ? installed : {};
  const seenPaths = new Set<string>();
  for (const pid of Object.keys(records).sort()) {
    if (pid === 'version') continue;
    const list = Array.isArray(records[pid]) ? records[pid] : [records[pid]];
    list.forEach((r: any, idx: number) => {
      if (!isObject(r)) return;
      const scope = typeof r.scope === 'string' ? r.scope : 'user';
      const projectPath = typeof r.projectPath === 'string' ? r.projectPath : undefined;
      const suffix = scope === 'user' && !projectPath ? '' : `:${scope}${projectPath ? ':' + displayPath(ctx, projectPath) : ''}`;
      let id = `claude:plugin:${pid}${suffix}`;
      if (items.some(i => i.id === id)) id += `#${idx + 1}`;
      const installPath = typeof r.installPath === 'string' ? r.installPath : '';
      const base = {
        id, agent: 'claude' as const, kind: 'plugin' as const, scope, name: pid,
        version: r.version != null ? String(r.version) : undefined,
        ref: typeof r.gitCommitSha === 'string' ? r.gitCommitSha : undefined,
        source: pid.includes('@') ? `marketplace:${pid.slice(pid.lastIndexOf('@') + 1)}` : undefined,
        contentTime: parseTime(r.lastUpdated) ?? parseTime(r.installedAt),
      };
      if (installPath && isDir(installPath)) {
        seenPaths.add(resolve(installPath));
        items.push(folderItem(ctx, base, installPath));
      } else {
        items.push({ ...base, path: installPath ? displayPath(ctx, installPath) : '(no install path)', hash: 'missing', capabilities: emptyCaps(), signals: [], details: {}, notes: ['install path is missing on disk'] });
      }
    });
  }
  // Plugins synced from claude.ai (no install record).
  for (const e of syncedEntries(join(ctx.claudeDir, 'plugins', 'synced'))) {
    if (seenPaths.has(resolve(e.abs))) continue;
    items.push(folderItem(ctx, { id: `claude:plugin:${e.name}@synced`, agent: 'claude', kind: 'plugin', scope: 'user', name: `${e.name}@synced`, version: e.version, source: 'claude.ai sync', contentTime: e.time }, e.abs));
  }

  // MCP servers: user scope and local (per-project) scope in ~/.claude.json.
  const cj = readJson(ctx.claudeJson);
  if (isObject(cj)) {
    if (isObject(cj.mcpServers)) for (const name of Object.keys(cj.mcpServers).sort()) items.push(mcpItem(ctx, 'claude', 'user', name, cj.mcpServers[name], ctx.claudeJson));
    if (isObject(cj.projects)) {
      for (const p of Object.keys(cj.projects).sort()) {
        const proj = cj.projects[p];
        if (!isObject(proj) || !isObject(proj.mcpServers)) continue;
        for (const name of Object.keys(proj.mcpServers).sort()) {
          items.push(mcpItem(ctx, 'claude', 'local', name, proj.mcpServers[name], ctx.claudeJson, `local:${displayPath(ctx, p)}`));
        }
      }
    }
  }
  mcpFromCodexToml(ctx, items, 'user', join(ctx.codexHome, 'config.toml'));
  for (const dir of [join(ctx.home, '.agents', 'skills'), join(ctx.codexHome, 'skills')]) {
    for (const name of listDirs(dir)) {
      const abs = join(dir, name);
      const attributed = isFile(join(abs, '.claude-plugin', 'plugin.json')) || isFile(join(abs, '.codex-plugin', 'plugin.json'));
      if (ctx.includeLocal === false && !attributed) continue;
      let id = `codex:skill:user:${name}`;
      if (items.some(i => i.id === id)) id = `codex:skill:user:${displayPath(ctx, join(dir, name))}`;
      items.push(folderItem(ctx, { id, agent: 'codex', kind: 'skill', scope: 'user', name, source: attributed ? 'skills-dir plugin manifest' : undefined }, abs));
    }
  }
  mcpFromJsonFile(ctx, items, 'cursor', 'user', join(ctx.home, '.cursor', 'mcp.json'));
  cursorContent(ctx, items, join(ctx.home, '.cursor'), 'user');
  cursorPlugins(ctx, items);
}

/** Everything this tool can see for the mode: project files only, or the user's home (global). */
export function inventory(ctx: Context): Item[] {
  const items: Item[] = [];
  if (ctx.mode === 'project') projectInventory(ctx, items);
  else globalInventory(ctx, items);
  // Make ids unique.
  const seen = new Map<string, number>();
  for (const it of items) {
    const n = seen.get(it.id) ?? 0;
    seen.set(it.id, n + 1);
    if (n > 0) it.id = `${it.id}#${n + 1}`;
  }
  return items.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
