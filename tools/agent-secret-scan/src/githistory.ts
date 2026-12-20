// --git-history: runs `git log -p` (opt-in, spawns git) over agent config paths and scans every
// line that was ever added. Secrets removed in a later commit are still in history.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { detect } from './detect.js';
import type { Scanner } from './scan.js';
import type { Source } from './sources.js';

export const HISTORY_PATHS = ['.claude', '.mcp.json', '.cursor', '.codex', '.vscode/mcp.json'];

export interface HistoryResult { ok: boolean; commits: number; error?: string }

export function scanGitHistory(scanner: Scanner, repoRoot: string, git = 'git'): HistoryResult {
  const r = spawnSync(git, ['-C', repoRoot, 'log', '--all', '-p', '--no-color', '--no-ext-diff', '--no-textconv', '-U0', '--format=commit %H', '--', ...HISTORY_PATHS],
    { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, windowsHide: true });
  if (r.error) return { ok: false, commits: 0, error: (r.error as NodeJS.ErrnoException).code === 'ENOENT' ? 'git is not installed' : r.error.message };
  if (r.status !== 0) return { ok: false, commits: 0, error: (r.stderr || '').trim().split('\n')[0] || `git exited with ${r.status}` };
  return parseGitLog(scanner, repoRoot, r.stdout);
}

export function parseGitLog(scanner: Scanner, repoRoot: string, out: string): HistoryResult {
  let commit = '';
  let file = '';
  let line = 0;
  let commits = 0;
  for (const l of out.split('\n')) {
    if (l.startsWith('commit ')) { commit = l.slice(7).trim(); commits++; continue; }
    if (l.startsWith('+++ ')) { file = l.slice(4).replace(/^b\//, '').trim(); continue; }
    if (l.startsWith('@@')) { const m = /\+(\d+)/.exec(l); line = m ? Number(m[1]) : 0; continue; }
    if (l.startsWith('+') && file && file !== '/dev/null') {
      const text = l.slice(1);
      const hits = detect(text);
      if (hits.length) {
        const src: Source = { path: join(repoRoot, file), agent: agentOf(file), label: 'Git history of agent config files', format: 'text', scope: 'project' };
        scanner.record(src, text, hits, { location: `commit ${commit.slice(0, 7)}, line ${line}`, line, scope: 'git-history', commit, file: join(repoRoot, file) });
      }
      line++;
    }
  }
  return { ok: true, commits };
}

function agentOf(file: string): Source['agent'] {
  if (file.startsWith('.claude')) return 'claude';
  if (file.startsWith('.codex')) return 'codex';
  if (file.startsWith('.cursor')) return 'cursor';
  return 'mcp';
}
