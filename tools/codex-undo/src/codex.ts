// Codex CLI hook setup. Codex reads hooks from $CODEX_HOME/hooks.json (default ~/.codex/hooks.json);
// PreToolUse fires for shell commands (matcher "Bash") and apply_patch edits (matcher "apply_patch").
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_CODEX_COMMAND = `node "${fileURLToPath(new URL('./cli.js', import.meta.url)).replace(/\\/g, '/')}" hook --agent codex`;
const SELF_CLI = fileURLToPath(new URL('./cli.js', import.meta.url));

export const UNSTABLE_INSTALL_WARNING = 'This copy is running from a temporary or npx cache path; run npm install -g codex-undo@0.1.0 first.';
const UNSAFE_COMMAND_WARNING = 'Hook commands must not use npx; run npm install -g codex-undo@0.1.0 first and use the stable codex-undo command.';

function canonicalPath(path: string): string {
  const absolute = resolve(path);
  let current = absolute;
  const missing: string[] = [];
  while (true) {
    try {
      const existing = realpathSync.native(current);
      return missing.reduceRight((parent, part) => join(parent, part), existing);
    } catch {
      const parent = dirname(current);
      if (parent === current) return absolute;
      missing.push(basename(current));
      current = parent;
    }
  }
}

function isWithinPath(root: string, candidate: string): boolean {
  const child = relative(root, candidate);
  return child === '' || (child !== '..' && !child.startsWith(`..${sep}`) && !isAbsolute(child));
}

function hasPathComponent(path: string, component: string): boolean {
  return path.split(/[\\/]+/).some(part => part.toLowerCase() === component.toLowerCase());
}

function temporaryRoots(env: NodeJS.ProcessEnv = process.env): string[] {
  const roots = [tmpdir(), env.TMPDIR, env.TEMP, env.TMP].filter((root): root is string => !!root);
  if (process.platform === 'win32') {
    roots.push(join(env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'Temp'));
    for (const systemRoot of [env.SystemRoot, env.windir]) if (systemRoot) roots.push(join(systemRoot, 'Temp'));
  } else {
    roots.push('/tmp', '/var/tmp', '/private/tmp', '/private/var/tmp');
  }
  return [...new Set(roots)];
}

/** The running CLI is unsafe for a persistent hook when it came from temp or npx cache. */
export function isUnstableInstallPath(installPath = SELF_CLI, roots?: string[]): boolean {
  const canonicalInstall = canonicalPath(installPath);
  return hasPathComponent(canonicalInstall, '_npx') || (roots ?? temporaryRoots()).some(root => isWithinPath(canonicalPath(root), canonicalInstall));
}

function assertSafeHookCommand(command: string | undefined): void {
  if (command && /\bnpx(?:\.cmd)?\b/i.test(command)) throw new Error(UNSAFE_COMMAND_WARNING);
}

export function codexHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.CODEX_HOME ? resolve(env.CODEX_HOME) : join(homedir(), '.codex');
}

interface HookCmd { type: string; command?: string; timeout?: number; [k: string]: unknown }
interface HookGroup { matcher?: string; hooks?: HookCmd[]; [k: string]: unknown }
export interface HooksFile { hooks?: Record<string, HookGroup[]>; [k: string]: unknown }

export function codexHooks(command = DEFAULT_CODEX_COMMAND): HooksFile {
  const h = (): HookCmd[] => [{ type: 'command', command, timeout: 30 }];
  return {
    hooks: {
      PreToolUse: [{ matcher: '^(Bash|apply_patch)$', hooks: h() }],
      UserPromptSubmit: [{ hooks: h() }],
    },
  };
}

const escapeRe = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// This running install's own cli.js, matched with either slash style, so a checkout in a folder not named codex-undo still owns its hook.
const SELF_PATH = SELF_CLI.split(/[\\/]/).map(escapeRe).join('[\\\\/]');
// Our package folder, with an optional version folder between it and dist (Claude Code marketplace cache layout).
const PACKAGE_PATH = '[\\\\/]codex-undo(?:[\\\\/][^\\\\/\\s"\'\\r\\n]+)?[\\\\/]dist[\\\\/]cli\\.js';
const OWNED_PATH = `(?:"[^"\\r\\n]*${PACKAGE_PATH}"|'[^'\\r\\n]*${PACKAGE_PATH}'|[^\\s]+${PACKAGE_PATH}|"${SELF_PATH}"|'${SELF_PATH}'|${SELF_PATH})`;
const REGISTRY_EXECUTABLE = '(?:npx(?:\\.cmd)?\\s+(?:(?:-y|--yes)\\s+)?codex-undo(?:@\\S+)?|codex-undo(?:\\.cmd)?)';
const REGISTRY_HOOK = new RegExp(`^\\s*${REGISTRY_EXECUTABLE}\\s+hook\\b`, 'i');
const BUNDLED_HOOK = new RegExp(`^\\s*node(?:\\.exe)?\\s+${OWNED_PATH}\\s+hook\\b`, 'i');
const OWNED_EXECUTABLE = new RegExp(`^\\s*(?:${REGISTRY_EXECUTABLE}|node(?:\\.exe)?\\s+${OWNED_PATH})(?=\\s|$)`, 'i');

/** Recognized commands owned by this package, including commands from older installs. */
export function isOurCommand(command: string): boolean {
  return REGISTRY_HOOK.test(command) || BUNDLED_HOOK.test(command);
}

export function isOurGroup(g: HookGroup): boolean {
  return Array.isArray(g?.hooks) && g.hooks.some(h => typeof h?.command === 'string' && isOurCommand(h.command));
}

export function hasOurHooks(file: HooksFile): boolean {
  return Object.values(file.hooks ?? {}).some(groups => Array.isArray(groups) && groups.some(isOurGroup));
}

function commandAfterHook(command: string): string | undefined {
  const executable = OWNED_EXECUTABLE.exec(command);
  if (!executable) return undefined;
  const rest = command.slice(executable[0].length).trimStart();
  return /^hook\b/i.test(rest) ? rest : undefined;
}

function currentOwnedCommand(command: string, replacement: string): string {
  const suffix = commandAfterHook(command);
  const replacementExecutable = OWNED_EXECUTABLE.exec(replacement);
  if (!suffix || !replacementExecutable) return replacement;
  const separator = /^\s*/.exec(replacement.slice(replacementExecutable[0].length))?.[0] ?? ' ';
  return replacement.slice(0, replacementExecutable[0].length) + separator + suffix;
}

function desiredCommand(ours: HooksFile): string {
  for (const groups of Object.values(ours.hooks ?? {})) {
    if (!Array.isArray(groups)) continue;
    for (const group of groups) {
      for (const hook of group?.hooks ?? []) {
        if (typeof hook?.command === 'string' && isOurCommand(hook.command)) return hook.command;
      }
    }
  }
  return DEFAULT_CODEX_COMMAND;
}

/** Adds our groups and migrates recognized owned commands without touching other hooks. */
export function mergeHooks(existing: HooksFile, ours: HooksFile): { merged: HooksFile; added: string[]; migrated: number } {
  const merged: HooksFile = JSON.parse(JSON.stringify(existing ?? {}));
  merged.hooks = merged.hooks && typeof merged.hooks === 'object' ? merged.hooks : {};
  const added: string[] = [];
  let migrated = 0;
  const replacement = desiredCommand(ours);
  for (const [event, groups] of Object.entries(ours.hooks ?? {})) {
    const cur = Array.isArray(merged.hooks[event]) ? merged.hooks[event] : [];
    let found = false;
    const updated = cur.map(group => {
      if (!isOurGroup(group)) return group;
      found = true;
      if (!Array.isArray(group.hooks)) return group;
      const hooks = group.hooks.map(hook => {
        if (typeof hook?.command !== 'string' || !isOurCommand(hook.command)) return hook;
        const command = currentOwnedCommand(hook.command, replacement);
        if (command === hook.command) return hook;
        migrated++;
        return { ...hook, command };
      });
      return { ...group, hooks };
    });
    if (found) merged.hooks[event] = updated;
    else {
      merged.hooks[event] = [...cur, ...groups];
      added.push(event);
    }
  }
  return { merged, added, migrated };
}

export function removeOurHooks(existing: HooksFile): { merged: HooksFile; removed: number } {
  const merged: HooksFile = JSON.parse(JSON.stringify(existing ?? {}));
  let removed = 0;
  for (const [event, groups] of Object.entries(merged.hooks ?? {})) {
    if (!Array.isArray(groups)) continue;
    const keep: HookGroup[] = [];
    for (const group of groups) {
      if (!isOurGroup(group) || !Array.isArray(group.hooks)) { keep.push(group); continue; }
      const hooks = group.hooks.filter(h => typeof h?.command !== 'string' || !isOurCommand(h.command));
      removed += group.hooks.length - hooks.length;
      if (hooks.length) keep.push({ ...group, hooks });
    }
    if (keep.length) merged.hooks![event] = keep; else delete merged.hooks![event];
  }
  return { merged, removed };
}

/** Warnings from config.toml that matter for hooks (read only). */
export function configTomlWarnings(home: string): string[] {
  const p = join(home, 'config.toml');
  if (!existsSync(p)) return [];
  let text = '';
  try { text = readFileSync(p, 'utf8'); } catch { return []; }
  const out: string[] = [];
  if (/^\s*\[\[?hooks[.\]]/m.test(text)) out.push('config.toml also declares hooks; Codex loads both and warns at startup when one layer uses both formats.');
  const features = /^\s*\[features\]\s*$([\s\S]*?)(?=^\s*\[|$(?![\s\S]))/m.exec(text);
  if (features && /^\s*(codex_)?hooks\s*=\s*false/m.test(features[1])) out.push('config.toml turns hooks off ([features] hooks = false). Remove that line or the hooks will not run.');
  return out;
}

export interface InstallResult {
  path: string;
  existed: boolean;
  wrote: boolean;
  backup?: string;
  added: string[];
  migrated: number;
  removed: number;
  already: boolean;
  config: HooksFile;
  warnings: string[];
  warning?: string;
}

export function installCodex(o: { home: string; write: boolean; remove: boolean; command?: string; now?: Date }): InstallResult {
  if (!o.remove) {
    assertSafeHookCommand(o.command);
    if (o.write && isUnstableInstallPath()) throw new Error(UNSTABLE_INSTALL_WARNING);
  }
  const path = join(o.home, 'hooks.json');
  const existed = existsSync(path);
  let existing: HooksFile = {};
  if (existed) {
    const text = readFileSync(path, 'utf8');
    try { existing = text.trim() ? JSON.parse(text) : {}; } catch { throw new Error(`${path} is not valid JSON; fix it by hand first (nothing was changed)`); }
    if (!existing || typeof existing !== 'object' || Array.isArray(existing)) throw new Error(`${path} does not hold a JSON object; nothing was changed`);
  }
  const warnings = configTomlWarnings(o.home);
  const r = o.remove ? { ...removeOurHooks(existing), added: [] as string[], migrated: 0 } : { ...mergeHooks(existing, codexHooks(o.command)), removed: 0 };
  const changed = o.remove ? r.removed > 0 : r.added.length > 0 || r.migrated > 0;
  const warning = !o.remove && isUnstableInstallPath() ? UNSTABLE_INSTALL_WARNING : undefined;
  const res: InstallResult = { path, existed, wrote: false, added: r.added, migrated: r.migrated, removed: r.removed, already: !o.remove && !changed, config: r.merged, warnings, warning };
  if (o.write && changed) {
    mkdirSync(dirname(path), { recursive: true });
    if (existed) {
      const stamp = (o.now ?? new Date()).toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-');
      res.backup = `${path}.bak-${stamp}`;
      copyFileSync(path, res.backup);
    }
    writeFileSync(path, JSON.stringify(r.merged, null, 2) + '\n');
    res.wrote = true;
  }
  return res;
}
