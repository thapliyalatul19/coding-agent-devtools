// Shared result types and the human / JSON renderers.

export type Status = 'PASS' | 'WARN' | 'FAIL' | 'INFO' | 'SKIP';

export interface Check {
  status: Status;
  title: string;
  detail?: string[];
  fix?: string;
  spec?: string;
}

export interface Step {
  n: number;
  name: string;
  checks: Check[];
}

export interface Report {
  tool: 'mcp-oauth-doctor';
  version: string;
  command: string;
  target?: string;
  specVersions: string[];
  steps: Step[];
  summary: Record<Status, number>;
  firstFailure?: { step: number; title: string };
  exitCode: number;
  extra?: Record<string, unknown>;
}

export const SPEC_VERSIONS = ['2025-06-18', '2025-11-25', '2026-07-28'];

export function summarize(steps: Step[]): Record<Status, number> {
  const s: Record<Status, number> = { PASS: 0, WARN: 0, FAIL: 0, INFO: 0, SKIP: 0 };
  for (const step of steps) for (const c of step.checks) s[c.status]++;
  return s;
}

export function exitCodeFor(summary: Record<Status, number>, strict: boolean): number {
  if (summary.FAIL > 0) return 1;
  if (strict && summary.WARN > 0) return 2;
  return 0;
}

export function finish(command: string, target: string | undefined, version: string, steps: Step[], strict: boolean, extra?: Record<string, unknown>): Report {
  const summary = summarize(steps);
  let firstFailure: Report['firstFailure'];
  for (const step of steps) {
    const f = step.checks.find(c => c.status === 'FAIL');
    if (f) { firstFailure = { step: step.n, title: f.title }; break; }
  }
  return { tool: 'mcp-oauth-doctor', version, command, target, specVersions: SPEC_VERSIONS, steps, summary, firstFailure, exitCode: exitCodeFor(summary, strict), extra };
}

export interface Paint {
  green(s: string): string;
  yellow(s: string): string;
  red(s: string): string;
  cyan(s: string): string;
  dim(s: string): string;
  bold(s: string): string;
}

/** A deliberately small share surface: no server body, query values, fragments or auth fields. */
export function renderShareable(report: Report): string {
  const out = ['MCP OAuth discovery report (sanitized)', `Version: ${report.version}`];
  for (const step of report.steps) {
    const failed = step.checks.filter(c => c.status === 'FAIL' || c.status === 'WARN');
    if (!failed.length) continue;
    out.push(`Step ${step.n}: ${step.name} — ${failed.some(c => c.status === 'FAIL') ? 'FAIL' : 'WARN'}`);
    const paths = new Set<string>();
    for (const check of failed) {
      for (const raw of (check.title + '\n' + (check.detail ?? []).join('\n')).match(/https?:\/\/[^\s"'<>()[\]]+/g) ?? []) {
        try {
          const url = new URL(raw);
          const path = url.pathname.split('/').map(part => part.length > 48 || /^(?:gh[pousr]_|sk-|eyJ)/i.test(part) ? '[redacted]' : part).join('/');
          paths.add(path || '/');
        } catch { /* Do not copy malformed source text. */ }
      }
    }
    if (paths.size) out.push(`Paths to compare: ${[...paths].join(' versus ')}`);
  }
  if (!report.summary.FAIL && !report.summary.WARN) out.push('No failure or warning observed in public discovery.');
  out.push('Query strings, fragments, userinfo, response bodies and local paths omitted.',
    'Clean example: https://mcp.example.com/mcp',
    'Get the public server address from the server owner’s connection documentation; do not use a login callback or token URL.');
  return out.join('\n') + '\n';
}

export function painter(color: boolean): Paint {
  const wrap = (code: string) => (s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
  return { green: wrap('32'), yellow: wrap('33'), red: wrap('31'), cyan: wrap('36'), dim: wrap('2'), bold: wrap('1') };
}

export function statusLabel(st: Status, p: Paint): string {
  const label = st.padEnd(4);
  switch (st) {
    case 'PASS': return p.green(label);
    case 'WARN': return p.yellow(label);
    case 'FAIL': return p.red(p.bold(label));
    case 'INFO': return p.cyan(label);
    default: return p.dim(label);
  }
}

export function renderHuman(report: Report, color: boolean, heading: string[]): string {
  const p = painter(color);
  const out: string[] = [];
  for (const h of heading) out.push(h);
  for (const step of report.steps) {
    out.push('');
    out.push(p.bold(`${step.n}. ${step.name}`));
    for (const c of step.checks) {
      out.push(`  ${statusLabel(c.status, p)}  ${c.title}${c.spec ? p.dim(`  [${c.spec}]`) : ''}`);
      for (const d of c.detail ?? []) out.push(`        ${p.dim(d)}`);
      if (c.fix && (c.status === 'FAIL' || c.status === 'WARN')) out.push(`        ${p.cyan('fix:')} ${c.fix}`);
    }
  }
  const s = report.summary;
  out.push('');
  const parts = [p.green(`${s.PASS} pass`), p.yellow(`${s.WARN} warn`), p.red(`${s.FAIL} fail`)];
  if (s.INFO) parts.push(p.cyan(`${s.INFO} info`));
  if (s.SKIP) parts.push(p.dim(`${s.SKIP} skipped`));
  let line = `Result: ${parts.join(', ')}`;
  if (report.firstFailure) line += `. First failure: step ${report.firstFailure.step}, ${report.firstFailure.title}`;
  out.push(line);
  return out.join('\n') + '\n';
}
