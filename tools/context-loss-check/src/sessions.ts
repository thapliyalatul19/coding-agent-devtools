// Locate Claude Code session transcripts on disk.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { findCompactions, parseTranscript } from './transcript.js';
import { userTypedText } from './extract.js';

/** Claude Code stores a project's sessions in a folder named after its cwd with every non-alphanumeric char replaced by '-'. */
export function encodeProjectDir(cwd: string): string {
  return cwd.replace(/[^A-Za-z0-9]/g, '-');
}

export interface Locations {
  claudeDir: string;
  projectsDir: string;
}

/** --home wins; otherwise CLAUDE_CONFIG_DIR if set; otherwise ~/.claude. */
export function locations(home?: string, env: NodeJS.ProcessEnv = process.env): Locations {
  const claudeDir = home ? join(resolve(home), '.claude') : env.CLAUDE_CONFIG_DIR ? resolve(env.CLAUDE_CONFIG_DIR) : join(homedir(), '.claude');
  return { claudeDir, projectsDir: join(claudeDir, 'projects') };
}

export function projectDir(cwd: string, loc: Locations): string {
  return join(loc.projectsDir, encodeProjectDir(cwd));
}

export interface SessionFile {
  path: string;
  sessionId: string;
  mtimeMs: number;
  size: number;
}

export function listSessionFiles(dir: string): SessionFile[] {
  if (!existsSync(dir)) return [];
  const out: SessionFile[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.jsonl')) continue;
    const path = join(dir, name);
    try {
      const st = statSync(path);
      if (!st.isFile()) continue;
      out.push({ path, sessionId: basename(name, '.jsonl'), mtimeMs: st.mtimeMs, size: st.size });
    } catch {
      /* unreadable: skip */
    }
  }
  return out.sort((a, b) => b.mtimeMs - a.mtimeMs || a.sessionId.localeCompare(b.sessionId));
}

/**
 * Resolve the session argument: a path to a .jsonl file, a session id (looked up in the project
 * folder, then in every project folder), or nothing (most recent session of the project folder).
 */
export function resolveSession(arg: string | undefined, cwd: string, loc: Locations): { path?: string; tried: string[] } {
  const tried: string[] = [];
  if (arg) {
    if (arg.endsWith('.jsonl') || arg.includes('/') || arg.includes('\\')) {
      const p = resolve(arg);
      tried.push(p);
      return existsSync(p) ? { path: p, tried } : { tried };
    }
    const id = arg.replace(/[^A-Za-z0-9_-]/g, '');
    const local = join(projectDir(cwd, loc), `${id}.jsonl`);
    tried.push(local);
    if (existsSync(local)) return { path: local, tried };
    if (existsSync(loc.projectsDir)) {
      for (const d of readdirSync(loc.projectsDir)) {
        const p = join(loc.projectsDir, d, `${id}.jsonl`);
        if (existsSync(p)) return { path: p, tried };
      }
      tried.push(join(loc.projectsDir, '*', `${id}.jsonl`));
    }
    return { tried };
  }
  const dir = projectDir(cwd, loc);
  tried.push(dir);
  const files = listSessionFiles(dir);
  return files.length ? { path: files[0].path, tried } : { tried };
}

export interface SessionSummary {
  sessionId: string;
  path: string;
  modified: string;
  sizeBytes: number;
  compactions: number;
  triggers: string[];
  lastPreTokens?: number;
  firstPrompt?: string;
}

/** Use the same completion/provenance parser as report; incomplete boundaries are not completions. */
export function summarizeSession(f: SessionFile): SessionSummary {
  let text = '';
  try {
    text = readFileSync(f.path, 'utf8');
  } catch {
    /* unreadable */
  }
  const parsed = parseTranscript(text);
  const completed = findCompactions(parsed).filter(c => c.completed && c.summaryText);
  const triggers = completed.map(c => c.trigger);
  const lastPreTokens = completed.at(-1)?.preTokens;
  const first = parsed.entries.map((e) => userTypedText(e)).find(x => x?.trim());
  const firstPrompt = first ? first.replace(/\s+/g, ' ').trim().slice(0, 60) : undefined;
  return {
    sessionId: f.sessionId,
    path: f.path,
    modified: new Date(f.mtimeMs).toISOString(),
    sizeBytes: f.size,
    compactions: triggers.length,
    triggers,
    lastPreTokens,
    firstPrompt,
  };
}
