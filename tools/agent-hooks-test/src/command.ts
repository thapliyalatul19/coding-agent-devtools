// How a command hook is started, and which files it depends on.
import { accessSync, constants, existsSync, statSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { splitTopLevel, words } from './bash.js';
import type { Agent } from './events.js';
import type { Handler } from './sources.js';

export interface PathVars {
  CLAUDE_PROJECT_DIR: string;
  CLAUDE_PLUGIN_ROOT?: string;
  CLAUDE_PLUGIN_DATA?: string;
  HOME: string;
}

/** Exec form substitutes ${CLAUDE_PROJECT_DIR}, ${CLAUDE_PLUGIN_ROOT} and ${CLAUDE_PLUGIN_DATA} as plain text. */
export function substitute(s: string, v: PathVars): string {
  return s.replace(/\$\{(CLAUDE_PROJECT_DIR|CLAUDE_PLUGIN_ROOT|CLAUDE_PLUGIN_DATA)\}/g, (m, k: keyof PathVars) => v[k] ?? m);
}

/** Expands the variables a POSIX shell would, for static analysis only. */
function expandForAnalysis(s: string, v: PathVars): string {
  let out = s.replace(/\$\{?(CLAUDE_PROJECT_DIR|CLAUDE_PLUGIN_ROOT|CLAUDE_PLUGIN_DATA|HOME)\}?/g, (m, k: keyof PathVars) => v[k] ?? m);
  out = out.replace(/\$env:(CLAUDE_PROJECT_DIR|CLAUDE_PLUGIN_ROOT|CLAUDE_PLUGIN_DATA)/g, (m, k: keyof PathVars) => v[k] ?? m);
  if (out === '~' || out.startsWith('~/')) out = v.HOME + out.slice(1);
  return out;
}

export const INTERPRETERS = new Set([
  'node', 'nodejs', 'python', 'python3', 'py', 'bash', 'sh', 'zsh', 'dash', 'fish', 'ruby', 'perl', 'php',
  'deno', 'bun', 'pwsh', 'powershell', 'powershell.exe', 'node.exe', 'python.exe', 'tsx', 'ts-node', 'osascript',
]);

const BUILTINS = new Set([
  'echo', 'printf', 'true', 'false', 'exit', 'test', '[', '[[', 'cd', ':', 'export', 'set', 'read', 'source', '.',
  'if', 'for', 'while', 'case', '{', '(', 'exec', 'eval', 'return', 'local', 'unset', 'trap', 'shift', 'type',
]);

export interface CommandShape {
  /** The program that is started (first word), after placeholders. */
  executable?: string;
  /** A script file the hook runs, resolved to an absolute path when possible. */
  script?: string;
  /** How the script is run. */
  via?: 'direct' | 'interpreter';
  /** The script path as written was relative (depends on the current directory). */
  relative?: boolean;
  /** Analysis was skipped (shell syntax, builtins, unknown variables). */
  skipped?: string;
}

export function commandShape(h: Handler, agent: Agent, v: PathVars): CommandShape {
  if (!h.command) return { skipped: 'no command' };
  let tokens: string[];
  if (agent === 'claude' && h.args) {
    tokens = [substitute(h.command, v), ...h.args.map(a => substitute(a, v))];
  } else {
    const first = splitTopLevel(h.command).segments[0] ?? '';
    tokens = words(first).map(t => expandForAnalysis(t, v));
    while (tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[0])) tokens.shift();
    if (tokens[0] === 'exec' || tokens[0] === 'command') tokens.shift();
    if (tokens[0] === '&') tokens.shift(); // PowerShell call operator
  }
  const exe = tokens[0];
  if (!exe) return { skipped: 'empty command' };
  if (BUILTINS.has(exe)) return { skipped: `starts with shell builtin "${exe}"` };
  const unresolved = (t: string) => /\$|%[A-Za-z_]+%|`/.test(t);
  if (unresolved(exe)) return { skipped: 'uses a variable we cannot resolve' };
  const base = exe.replace(/\\/g, '/').split('/').pop()!.toLowerCase();
  const shape: CommandShape = { executable: exe };
  if (INTERPRETERS.has(base) || INTERPRETERS.has(base.replace(/\.exe$/, ''))) {
    let i = 1;
    while (i < tokens.length && tokens[i].startsWith('-')) {
      if (['-c', '-e', '-m', '--eval', '-Command', '-command', '-p', '--print'].includes(tokens[i])) return shape; // inline code, no file
      i++;
      if (['-File', '-file', '-r', '--require', '--import', '--loader'].includes(tokens[i - 1])) {
        if (tokens[i - 1].toLowerCase() === '-file') break;
        i++;
      }
    }
    const script = tokens[i];
    if (script && !unresolved(script)) {
      shape.script = script;
      shape.via = 'interpreter';
    }
  } else if (/[\\/]/.test(exe)) {
    shape.script = exe;
    shape.via = 'direct';
  }
  if (shape.script) {
    shape.relative = !isAbsolute(shape.script) && !/^[A-Za-z]:[\\/]/.test(shape.script);
    if (shape.relative) shape.script = resolve(v.CLAUDE_PROJECT_DIR, shape.script);
  }
  return shape;
}

/** Find a program on PATH (PATHEXT on Windows). */
export function which(cmd: string, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): string | undefined {
  if (/[\\/]/.test(cmd)) return existsSync(cmd) ? cmd : undefined;
  const dirs = (env.PATH ?? env.Path ?? '').split(platform === 'win32' ? ';' : delimiter).filter(Boolean);
  const exts = platform === 'win32' ? ['', ...(env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM').split(';').map(e => e.toLowerCase())] : [''];
  for (const d of dirs) {
    for (const e of exts) {
      const p = join(d, cmd + e);
      try {
        if (statSync(p).isFile()) return p;
      } catch { /* keep looking */ }
    }
  }
  return undefined;
}

export function isExecutable(file: string, platform: NodeJS.Platform = process.platform): boolean {
  if (platform === 'win32') return true;
  try {
    accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

// ---------- spawning ----------

export interface SpawnPlan {
  file: string;
  args: string[];
  /** What runs it, for the report: "sh -c", "Git Bash", "PowerShell", "exec". */
  how: string;
  windowsVerbatimArguments?: boolean;
  note?: string;
}

export interface Probe {
  exists: (p: string) => boolean;
  env: NodeJS.ProcessEnv;
  which: (cmd: string) => string | undefined;
}

const defaultProbe: Probe = { exists: existsSync, env: process.env, which: c => which(c) };

/** Where Claude Code would find Git Bash on Windows. */
export function findGitBash(probe: Probe = defaultProbe): string | undefined {
  const envPath = probe.env.CLAUDE_CODE_GIT_BASH_PATH;
  if (envPath && probe.exists(envPath)) return envPath;
  const candidates = [
    'C:\\Program Files\\Git\\bin\\bash.exe',
    'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
  ];
  if (probe.env.LOCALAPPDATA) candidates.push(join(probe.env.LOCALAPPDATA, 'Programs', 'Git', 'bin', 'bash.exe'));
  for (const c of candidates) if (probe.exists(c)) return c;
  const git = probe.which('git');
  if (git) {
    const b = join(dirname(dirname(git)), 'bin', 'bash.exe');
    if (probe.exists(b)) return b;
  }
  return undefined;
}

/**
 * Builds the process to start, following the hooks reference:
 * exec form (args set) spawns `command` directly with no shell; shell form passes the string to
 * `sh -c` on macOS and Linux, to Git Bash on Windows, or to PowerShell when Git Bash is missing or
 * `"shell": "powershell"` is set. Codex documents no shell, so it gets the same shell form, and
 * `commandWindows` on Windows.
 */
export function spawnPlan(h: Handler, agent: Agent, platform: NodeJS.Platform, v: PathVars, probe: Probe = defaultProbe): SpawnPlan {
  if (agent === 'claude' && h.args) {
    return { file: substitute(h.command ?? '', v), args: h.args.map(a => substitute(a, v)), how: 'exec' };
  }
  const cmd = agent === 'codex' && platform === 'win32' && h.commandWindows ? h.commandWindows : (h.command ?? '');
  const wantPs = agent === 'claude' && h.shell === 'powershell';
  if (platform === 'win32') {
    const bash = wantPs ? undefined : findGitBash(probe);
    if (bash) return { file: bash, args: ['-c', cmd], how: 'Git Bash' };
    return {
      file: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', cmd], how: 'PowerShell',
      note: wantPs ? undefined : 'Git Bash not found, so the command runs in PowerShell as Claude Code would',
    };
  }
  if (wantPs) return { file: probe.which('pwsh') ?? 'pwsh', args: ['-NoProfile', '-NonInteractive', '-Command', cmd], how: 'PowerShell' };
  return { file: '/bin/sh', args: ['-c', cmd], how: 'sh -c' };
}
