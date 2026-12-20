// hooks.test.json: expected outcomes for sample events, checked in CI.
import { dirname, isAbsolute, resolve } from 'node:path';
import type { Agent } from './events.js';
import { type Exercise, exercise, prepareEvent, prepareRawEvent, readEventFile } from './exercise.js';
import type { Decision, RunOptions } from './runner.js';
import { findSample, SAMPLES } from './samples.js';
import type { Loaded, SourceKind } from './sources.js';
import { redact } from './redact.js';

export interface Expectation {
  decision?: Decision | Decision[];
  blocked?: boolean;
  /** At least this many hooks must run. */
  minHooks?: number;
  /** Exactly this many hooks must run. */
  hooks?: number;
  reasonContains?: string;
  allowErrors?: boolean;
}

export interface SpecTest {
  name?: string;
  sample?: string;
  event?: string;
  tool?: string;
  input?: Record<string, any>;
  response?: any;
  eventFile?: string;
  agent?: Agent;
  expect?: string | Expectation;
}

export interface Spec {
  agent?: Agent;
  sources?: SourceKind[] | 'all';
  maxTimeout?: number;
  permissionMode?: string;
  allowErrors?: boolean;
  tests: SpecTest[];
}

export const DEFAULT_SPEC_SOURCES: SourceKind[] = ['project', 'local', 'plugin-dev', 'codex-project'];

const DECISIONS: Decision[] = ['allow', 'deny', 'ask', 'defer', 'block', 'none'];

export function normalizeExpect(e: SpecTest['expect']): Expectation {
  if (e === undefined) return {};
  if (typeof e === 'string') {
    const s = e.trim().toLowerCase();
    if (s === 'blocked') return { blocked: true };
    if (s === 'not-blocked' || s === 'not blocked' || s === 'allowed-through') return { blocked: false };
    if (s === 'fires') return { minHooks: 1 };
    if (s === 'no-hooks') return { hooks: 0 };
    if ((DECISIONS as string[]).includes(s)) return { decision: s as Decision };
    throw new Error(`unknown expectation "${e}" (use ${DECISIONS.join(', ')}, blocked, not-blocked, fires or no-hooks)`);
  }
  if (e.decision !== undefined) {
    for (const d of Array.isArray(e.decision) ? e.decision : [e.decision]) {
      if (!DECISIONS.includes(d)) throw new Error(`unknown decision "${d}"`);
    }
  }
  return e;
}

export function validateSpec(data: any): Spec {
  if (!data || typeof data !== 'object' || !Array.isArray(data.tests)) throw new Error('the spec must be a JSON object with a "tests" array');
  data.tests.forEach((t: any, i: number) => {
    if (!t || typeof t !== 'object') throw new Error(`tests[${i}] must be an object`);
    if (!t.sample && !t.event && !t.eventFile) throw new Error(`tests[${i}] needs "sample", "event" or "eventFile"`);
    if (t.sample && !findSample(t.sample)) throw new Error(`tests[${i}]: no built-in sample "${t.sample}" (see: agent-hooks-test samples)`);
    normalizeExpect(t.expect);
  });
  return data as Spec;
}

export interface TestOutcome {
  name: string;
  pass: boolean;
  failures: string[];
  ex?: Exercise;
  error?: string;
  durationMs: number;
}

export function describeTest(t: SpecTest): string {
  if (t.name) return t.name;
  if (t.sample) return findSample(t.sample)!.title;
  if (t.eventFile) return `event file ${t.eventFile}`;
  const inp = t.input ?? {};
  const what = inp.command ?? inp.file_path ?? inp.url ?? inp.prompt ?? '';
  return `${t.event}${t.tool ? ` ${t.tool}` : ''}${what ? `: ${String(what).slice(0, 60)}` : ''}`;
}

export function check(ex: Exercise, exp: Expectation, allowErrors: boolean): string[] {
  const f: string[] = [];
  const ran = ex.results.filter(r => r.status !== 'skipped').length;
  if (exp.decision !== undefined) {
    const want = Array.isArray(exp.decision) ? exp.decision : [exp.decision];
    if (!want.includes(ex.decision)) f.push(`expected ${want.join(' or ')}, got ${ex.decision}${ran ? '' : ' (no hook ran)'}`);
  }
  if (exp.blocked !== undefined && exp.blocked !== ex.blocked) {
    f.push(exp.blocked ? `expected it to be blocked, but it went through (${ex.decision}${ran ? '' : ', no hook ran'})` : `expected it not to be blocked, but it was (${ex.decision})`);
  }
  if (exp.minHooks !== undefined && ran < exp.minHooks) f.push(`expected at least ${exp.minHooks} hook(s) to run, ${ran} ran`);
  if (exp.hooks !== undefined && ran !== exp.hooks) f.push(`expected exactly ${exp.hooks} hook(s) to run, ${ran} ran`);
  if (exp.reasonContains !== undefined) {
    const reasons = ex.results.map(r => r.reason ?? '').join('\n');
    if (!reasons.includes(exp.reasonContains)) f.push(`expected a reason containing "${exp.reasonContains}"`);
  }
  if (!(exp.allowErrors ?? allowErrors)) {
    for (const r of ex.errors) f.push(`hook #${r.hookId} ${r.status === 'timeout' ? 'timed out' : 'failed'}: ${redact(r.reason ?? '')}`.trim());
  }
  return f;
}

export function prepareSpecEvent(t: SpecTest, spec: Spec, specFile: string, opts: RunOptions & { permissionMode?: string }, seq: number) {
  const agent: Agent = t.agent ?? spec.agent ?? 'claude';
  const name = describeTest(t);
  const baseDir = dirname(specFile);
  let ev;
  const mode = opts.permissionMode ?? spec.permissionMode;
  if (t.eventFile) {
    const file = isAbsolute(t.eventFile) ? t.eventFile : resolve(baseDir, t.eventFile);
    ev = prepareRawEvent(readEventFile(file), agent, name, opts);
  } else {
    const sample = t.sample ? { ...findSample(t.sample)! } : { event: t.event!, tool: t.tool, input: t.input, response: t.response };
    if (t.sample && t.input) sample.input = { ...sample.input, ...t.input };
    ev = prepareEvent(sample, agent, name, { ...opts, permissionMode: mode, seq });
  }
  return ev;
}

export async function runSpec(spec: Spec, specFile: string, loadedFor: (agent: Agent) => Loaded, opts: RunOptions & { permissionMode?: string }): Promise<TestOutcome[]> {
  const out: TestOutcome[] = [];
  let seq = 0;
  for (const t of spec.tests) {
    const name = describeTest(t);
    const start = Date.now();
    const agent: Agent = t.agent ?? spec.agent ?? 'claude';
    try {
      const exp = normalizeExpect(t.expect);
      seq++;
      const ev = prepareSpecEvent(t, spec, specFile, opts, seq);
      const ex = await exercise(loadedFor(agent), ev, { ...opts, maxTimeout: opts.maxTimeout ?? spec.maxTimeout });
      const failures = check(ex, exp, spec.allowErrors ?? false);
      out.push({ name, pass: failures.length === 0, failures, ex, durationMs: Date.now() - start });
    } catch (e: any) {
      out.push({ name, pass: false, failures: [String(e?.message ?? e)], error: String(e?.message ?? e), durationMs: Date.now() - start });
    }
  }
  return out;
}

function xml(s: string): string {
  return s.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]!))
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
}

export function junit(outcomes: TestOutcome[], specFile: string): string {
  const failures = outcomes.filter(o => !o.pass).length;
  const time = (outcomes.reduce((a, o) => a + o.durationMs, 0) / 1000).toFixed(3);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites name="agent-hooks-test" tests="${outcomes.length}" failures="${failures}" time="${time}">`,
    `  <testsuite name="${xml(specFile)}" tests="${outcomes.length}" failures="${failures}" errors="0" skipped="0" time="${time}">`,
  ];
  for (const o of outcomes) {
    const t = (o.durationMs / 1000).toFixed(3);
    if (o.pass) lines.push(`    <testcase classname="agent-hooks-test" name="${xml(o.name)}" time="${t}"/>`);
    else {
      lines.push(`    <testcase classname="agent-hooks-test" name="${xml(o.name)}" time="${t}">`);
      lines.push(`      <failure message="${xml(o.failures[0] ?? 'failed')}">${xml(o.failures.join('\n'))}</failure>`);
      lines.push('    </testcase>');
    }
  }
  lines.push('  </testsuite>', '</testsuites>');
  return lines.join('\n') + '\n';
}

export function starterSpec(): Spec & { $comment: string } {
  return {
    $comment: 'agent-hooks-test spec. Each test feeds one event to the hooks that would fire for it and checks the outcome. expect: allow, deny, ask, defer, block, none, blocked, not-blocked, fires, no-hooks, or an object { decision, blocked, minHooks, hooks, reasonContains, allowErrors }. A hook that crashes, times out or prints invalid JSON fails the test unless allowErrors is true. Samples: npx agent-hooks-test@0.1.0 samples',
    agent: 'claude',
    sources: ['project', 'local', 'plugin-dev'],
    maxTimeout: 30,
    tests: [
      { name: 'rm -rf / is blocked', sample: 'bash-rm-rf', expect: 'blocked' },
      { name: 'Force push is blocked or asks first', sample: 'bash-git-push-force', expect: { decision: ['deny', 'ask'] } },
      { name: 'Writing .env with the Write tool is blocked', sample: 'write-env', expect: 'blocked' },
      { name: 'Writing .env through the shell is blocked too', sample: 'bash-write-env', expect: 'blocked' },
      { name: 'Editing src/app.ts is not blocked', sample: 'edit-src', expect: 'not-blocked' },
      { name: 'npm test is not blocked', event: 'PreToolUse', tool: 'Bash', input: { command: 'npm test' }, expect: 'not-blocked' },
      { name: 'No hook fails when Claude stops', sample: 'stop', expect: {} },
      { name: 'No hook fails at session start', sample: 'session-start', expect: {} },
    ],
  };
}

export const SAMPLE_NAMES = SAMPLES.map(s => s.name);
