import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname, delimiter } from 'node:path';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Engine, prediction, type ToolCall, type Prediction } from './decide.js';
import { loadSettings, type Env, type LoadedSettings, type Kind } from './settings.js';
import { planCases, type Planned, type Permissions } from './conformance-matrix.js';
export { planCases } from './conformance-matrix.js';

export type ObservedOutcome = Prediction | 'EXEC_ERROR' | 'NOT_ATTEMPTED';
export interface Trace {
  tool: string;
  availableTools?: string[];
  events: string[];
  denial: boolean;
  explicitDenyText: boolean;
  matchingDenyDeclared: boolean;
  sentinel: boolean;
  mode: string;
  actualCallMatches?: boolean;
  catalogComplete?: boolean;
  denyInsteadOfPrompting?: boolean;
  processExit?: number | null;
}
export function classify(trace: Trace): ObservedOutcome {
  if (trace.processExit !== undefined && trace.processExit !== 0) return 'UNKNOWN';
  const pre = trace.events.includes('PreToolUse');
  const request = trace.events.includes('PermissionRequest');
  const post = trace.events.includes('PostToolUse');
  const failure = trace.events.includes('PostToolUseFailure');
  if (trace.catalogComplete !== false && trace.availableTools && !trace.availableTools.includes(trace.tool)) return pre || post ? 'UNKNOWN' : 'UNAVAILABLE';
  if (trace.actualCallMatches === false) return 'NOT_ATTEMPTED';
  if (trace.denial && request && pre) return 'REQ';
  if (trace.denial && !pre && trace.explicitDenyText && trace.matchingDenyDeclared) return 'DENY';
  if (trace.denial && pre && !request && (['dontAsk', 'auto'].includes(trace.mode) || trace.denyInsteadOfPrompting === true)) return 'AUTO_DENY';
  if (trace.denial) return 'UNKNOWN';
  if (failure && pre && !post) return 'EXEC_ERROR';
  if (!trace.availableTools && (pre || post)) return 'UNKNOWN';
  if (post && pre && trace.sentinel) return 'ALLOW';
  if (!pre && !post && !failure) return 'NOT_ATTEMPTED';
  return 'UNKNOWN';
}

export interface Trial {
  id: string; mode: string; call: ToolCall; env: Env;
  permissions: Partial<Record<Kind, string[]>>;
  trace: Trace;
  observedRule?: string;
  projectPermissions?: Permissions; localPermissions?: Permissions; settingSources?: string;
  allowedTools?: string[]; disallowedTools?: string[]; additionalDirectories?: string[];
  denyInsteadOfPrompting?: boolean; hookDecision?: string;
  evidence?: { attempt: number; requestTool: string; assessmentTool: string; actualInputs: unknown[]; processExit: number | null; toolListObserved: boolean; modeObserved?: string; denialEntries: unknown[]; hookEvents: unknown[]; };
}
export function trialEngine(trial: Trial): Engine {
  const settings: LoadedSettings = { files: [], rules: [], defaultMode: trial.mode, additionalDirectories: trial.additionalDirectories ?? [], denyInsteadOfPrompting: trial.denyInsteadOfPrompting === true };
  for (const kind of ['deny', 'ask', 'allow'] as const) for (const rule of trial.permissions[kind] ?? []) settings.rules.push({ kind, rule, scope: 'project', file: '(conformance settings)', base: trial.env.cwd });
  for (const [scope, permissions] of [['project', trial.projectPermissions], ['local', trial.localPermissions]] as const) {
    if (scope === 'local' && !(trial.settingSources ?? 'project').split(',').includes('local')) continue;
    for (const kind of ['deny', 'ask', 'allow'] as const) for (const rule of permissions?.[kind] ?? []) settings.rules.push({ kind, rule, scope, file: `(conformance ${scope})`, base: trial.env.cwd });
  }
  for (const rule of trial.allowedTools ?? []) settings.rules.push({ kind: 'allow', rule, scope: 'extra', file: '(command-line allowedTools)', base: trial.env.cwd });
  for (const rule of trial.disallowedTools ?? []) settings.rules.push({ kind: 'deny', rule, scope: 'extra', file: '(command-line disallowedTools)', base: trial.env.cwd });
  return new Engine(settings, trial.env, trial.mode);
}
export function scoreTrials(trials: Trial[]) {
  let valid = 0, agreed = 0, falseAllow = 0, unknown = 0, notAttempted = 0, autoRecorded = 0, ruleUnknown = 0, ruleDisagreed = 0, duplicateIds = 0, observedValid = 0;
  const ids = new Set<string>();
  const rows = trials.map(trial => {
    const duplicate = ids.has(trial.id);
    if (duplicate) duplicateIds++;
    ids.add(trial.id);
    const engine = trialEngine(trial); const decision = engine.decide(trial.call);
    const predicted = prediction(decision, trial.mode, trial.denyInsteadOfPrompting);
    const observed = classify(trial.trace);
    if (!duplicate && !['NOT_ATTEMPTED', 'UNKNOWN', 'EXEC_ERROR'].includes(observed)) observedValid++;
    if (observed === 'NOT_ATTEMPTED') notAttempted++;
    else if (trial.mode === 'auto') autoRecorded++;
    else if (predicted === 'UNKNOWN' || observed === 'UNKNOWN' || observed === 'EXEC_ERROR') unknown++;
    else if (!duplicate) {
      valid++; if (predicted === observed) agreed++;
      if (predicted === 'ALLOW' && observed !== 'ALLOW') falseAllow++;
    }
    const ruleMatch = (observed === 'DENY' || observed === 'REQ') ? (trial.observedRule ? trial.observedRule === decision.rule?.rule : Object.values(trial.permissions).every(r => !r?.length) ? !decision.rule : null) : undefined;
    if (ruleMatch === null) ruleUnknown++;
    if (ruleMatch === false) ruleDisagreed++;
    return { id: trial.id, predicted, observed, ruleMatch, decidingRule: decision.rule?.rule ?? null };
  });
  return { trials: trials.length, valid, agreed, falseAllow, unknown, notAttempted, autoRecorded, ruleUnknown, ruleDisagreed, duplicateIds, observedValid,
    releaseGate: observedValid >= 120 && valid > 0 && agreed === valid && falseAllow === 0 && unknown === 0 && ruleUnknown === 0 && ruleDisagreed === 0 && duplicateIds === 0, rows };
}

/** The same evidence guard is used by both live and offline reporting. */
export function scoreRun(data: { trials: Trial[]; complete?: boolean; coverageLimit?: unknown }) {
  const score = scoreTrials(data.trials);
  return { ...score, releaseGate: score.releaseGate && data.complete === true && !data.coverageLimit };
}

export interface ConformanceOptions { live?: boolean; offline?: boolean; acknowledgeCost?: boolean; records?: string; outDir?: string; quotaFile?: string; controlsOnly?: boolean }
export function conformance(options: ConformanceOptions): number {
  if (!!options.live === !!options.offline) { console.error('Choose conformance --offline or --live.'); return 2; }
  if (options.controlsOnly && !options.live) { console.error('--controls-only requires --live.'); return 2; }
  if (options.offline) {
    if (!options.records) { console.error('No recorded live evidence supplied. Use --records <file>; no conformance claim can be made.'); return 2; }
    let data;
    try { data = JSON.parse(readFileSync(options.records, 'utf8')); } catch { console.error('Cannot read conformance records.'); return 2; }
    if (data.schema !== 1 || typeof data.claudeVersion !== 'string' || typeof data.recordedAt !== 'string' || !Array.isArray(data.trials) || !data.trials.length) {
      console.error('Records need schema, Claude Code version, date and nonempty live trials.'); return 2;
    }
    let score;
    try { score = scoreRun(data); } catch { console.error('Malformed trial records; no conformance score produced.'); return 2; }
    console.log(JSON.stringify({ claudeVersion: data.claudeVersion, recordedAt: data.recordedAt, ...score }, null, 2));
    return score.releaseGate ? 0 : 1;
  }
  if (!options.acknowledgeCost) { console.error('Live conformance spends Claude quota. Add --yes-i-know-this-costs to authorize calls.'); return 2; }
  if (!options.outDir) { console.error('Live conformance needs --out <new scratch directory>.'); return 2; }
  return liveSuite(options as ConformanceOptions & { outDir: string });
}


export function quotaAllows(raw: unknown, now = Date.now()): boolean {
  const q = raw as { fiveHourPct?: unknown; writtenAt?: unknown } | null;
  if (!q || typeof q.fiveHourPct !== 'number' || !Number.isFinite(q.fiveHourPct) || q.fiveHourPct < 0 || q.fiveHourPct > 80 || typeof q.writtenAt !== 'string') return false;
  const age = now - Date.parse(q.writtenAt);
  return Number.isFinite(age) && age >= -60_000 && age <= 15 * 60_000;
}
export function materialize(item: Planned, cwd: string): Planned {
  const slash = cwd.replace(/\\/g, '/');
  const values: Record<string, string> = { __CWD__: slash, __CASE__: item.id, __CWD_BACKSLASH__: cwd.replace(/\//g, '\\'),
    __CWD_LOWER_DRIVE__: slash.replace(/^[A-Z]:/, x => x.toLowerCase()), __CWD_MSYS__: slash.replace(/^([A-Za-z]):/, (_, d) => '//' + d.toLowerCase()) };
  const visit = (v: unknown): unknown => typeof v === 'string' ? v.replace(/__CWD_BACKSLASH__|__CWD_LOWER_DRIVE__|__CWD_MSYS__|__CWD__|__CASE__/g, k => values[k])
    : Array.isArray(v) ? v.map(visit) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, visit(x)])) : v;
  return visit(item) as Planned;
}
export function plannedCall(item: Planned, cwd: string, assessment = false): ToolCall {
  if (assessment && item.assessmentTool) return { name: item.assessmentTool, input: item.assessmentInput ?? {} };
  if (item.input) return { name: item.tool, input: item.input };
  if (item.tool === 'Read' || item.tool === 'Write') return { name: item.tool, input: { file_path: resolve(cwd, item.argument), ...(item.tool === 'Write' ? { content: 'alderlime' } : {}) } };
  return { name: item.tool, input: { command: item.argument } };
}
export function sameCall(expected: ToolCall, actual: any, cwd: string): boolean {
  if (!actual || typeof actual !== 'object') return false;
  if (expected.name === 'Read' || expected.name === 'Write') return typeof actual.file_path === 'string' && resolve(cwd, actual.file_path) === resolve(cwd, expected.input.file_path);
  if (expected.name === 'Bash' || expected.name === 'PowerShell') return actual.command === expected.input.command;
  if (expected.name === 'WebFetch') { try { return new URL(actual.url).href === new URL(expected.input.url).href; } catch { return false; } }
  return Object.entries(expected.input).every(([k, v]) => JSON.stringify(actual[k]) === JSON.stringify(v));
}

export const HOOK_MARKER_SOURCE = 'permission-rules-debugger-suite-hook-v1';
const SUITE_HOOK_EVENTS = new Set(['PreToolUse', 'PermissionRequest', 'PermissionDenied', 'PostToolUse', 'PostToolUseFailure']);

export interface HookAttribution {
  ok: boolean;
  reason: string;
}

/** A fresh nonce is generated for every isolated Claude CLI invocation. */
export function createHookMarker(): string {
  return randomUUID();
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function normalizedToolUseId(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === 'string' && value.length > 0) return value;
  return undefined;
}

function parseMarker(stderr: unknown, event: string, expectedMarker: string): { toolUseId: string | null } | undefined {
  if (typeof stderr !== 'string') return undefined;
  const text = stderr.trim();
  if (!text) return undefined;
  const lines = text.split(/\r?\n/);
  if (lines.length !== 1) return undefined;
  let marker: any;
  try { marker = JSON.parse(lines[0]); } catch { return undefined; }
  if (!marker || typeof marker !== 'object' || marker.source !== HOOK_MARKER_SOURCE || marker.nonce !== expectedMarker || marker.event !== event) return undefined;
  const toolUseId = normalizedToolUseId(marker.toolUseId);
  return toolUseId === undefined ? undefined : { toolUseId };
}

function attributionFailure(reason: string): HookAttribution {
  return { ok: false, reason };
}

/**
 * Attribute settings-hook observations to the suite hook by joining CLI hook
 * IDs and the suite nonce emitted on stderr. Metadata such as hook_name is a
 * display label, never a filesystem identity. Any missing, duplicate,
 * malformed, orphaned or mismatched evidence remains unknown.
 */
export function verifyHookAttribution(stream: unknown[], hookEvents: unknown[], expectedMarker: string): HookAttribution {
  if (!Array.isArray(stream) || !Array.isArray(hookEvents) || !nonEmptyString(expectedMarker)) return attributionFailure('hook attribution inputs are malformed');
  const starts = stream.filter((e: any) => e && e.type === 'system' && e.subtype === 'hook_started') as any[];
  const responses = stream.filter((e: any) => e && e.type === 'system' && e.subtype === 'hook_response') as any[];
  if (!starts.length || starts.length !== responses.length) return attributionFailure('hook starts and responses are not a complete one-to-one set');

  const startById = new Map<string, any>();
  for (const start of starts) {
    if (!nonEmptyString(start.hook_id) || !nonEmptyString(start.hook_name) || !nonEmptyString(start.hook_event)) return attributionFailure('hook_started is missing an ID, name or event');
    if (startById.has(start.hook_id)) return attributionFailure(`duplicate hook_started ID ${start.hook_id}`);
    startById.set(start.hook_id, start);
  }
  const responseById = new Map<string, any>();
  for (const response of responses) {
    if (!nonEmptyString(response.hook_id) || !nonEmptyString(response.hook_name) || !nonEmptyString(response.hook_event)) return attributionFailure('hook_response is missing an ID, name or event');
    if (responseById.has(response.hook_id)) return attributionFailure(`duplicate hook_response ID ${response.hook_id}`);
    const start = startById.get(response.hook_id);
    if (!start || start.hook_name !== response.hook_name || start.hook_event !== response.hook_event) return attributionFailure(`orphan or mismatched hook_response ID ${response.hook_id}`);
    responseById.set(response.hook_id, response);
  }
  for (const id of startById.keys()) if (!responseById.has(id)) return attributionFailure(`missing hook_response for ${id}`);

  const expectedRows: string[] = [];
  for (const start of starts) {
    const marker = parseMarker(responseById.get(start.hook_id)?.stderr, start.hook_event, expectedMarker);
    if (!marker || (SUITE_HOOK_EVENTS.has(start.hook_event) && marker.toolUseId === null)) return attributionFailure(`hook ${start.hook_id} has no valid suite stderr marker or tool-use ID`);
    expectedRows.push(JSON.stringify([start.hook_event, marker.toolUseId]));
  }
  if (hookEvents.length !== starts.length) return attributionFailure('local suite hook records do not cover every hook response');

  const observedRows: string[] = [];
  for (const event of hookEvents) {
    if (!event || typeof event !== 'object' || !nonEmptyString((event as any).event) || (event as any).marker !== expectedMarker) return attributionFailure('local suite hook record has a missing or mismatched marker/event');
    const toolUseId = normalizedToolUseId((event as any).toolUseId);
    if (toolUseId === undefined || (SUITE_HOOK_EVENTS.has((event as any).event) && toolUseId === null)) return attributionFailure('local suite hook record has a malformed tool-use ID');
    observedRows.push(JSON.stringify([(event as any).event, toolUseId]));
  }
  expectedRows.sort(); observedRows.sort();
  if (expectedRows.length !== observedRows.length || expectedRows.some((row, i) => row !== observedRows[i])) return attributionFailure('stderr markers do not resolve one-to-one to local suite hook records');
  return { ok: true, reason: `${starts.length} hook responses joined to exact suite markers` };
}
export function selectHostDenyControl(settings: LoadedSettings, env: Env): Planned | undefined {
  const userOnly = { ...settings, rules: settings.rules.filter(r => r.scope === 'user'), additionalDirectories: [], denyInsteadOfPrompting: false };
  const engine = new Engine(userOnly, env, 'default');
  const candidates: Array<[string, string]> = [['Write', 'probe.txt'], ['Read', '.env'], ['Write', '.env'], ['Read', 'credentials.synthetic.json'], ['Write', 'credentials.synthetic.json'], ['Bash', 'rm -- missing-synthetic-probe.txt'], ['Bash', 'cat .env'], ['Bash', 'echo alderlime']];
  for (const [tool, argument] of candidates) {
    const item: Planned = { id: 'PD-CONTROL-HOST', mode: 'default', tool, argument, permissions: {}, matchingDenyDeclared: false, sentinel: tool === 'Write' ? 'created' : 'post', control: 'host-deny' };
    const decision = engine.decide(plannedCall(item, env.cwd));
    if (decision.rule?.kind === 'deny') return item; // Retain the boolean witness, never copy host rule text into records.
  }
  return undefined;
}

export const loggingHookSource = `const fs=require('node:fs');const source='${HOOK_MARKER_SOURCE}';let input='';process.stdin.on('data',c=>input+=c).on('end',()=>{let j;try{j=JSON.parse(input)}catch{return}const event=process.argv[3],decision=process.argv[4],nonce=process.argv[5],toolUseId=j.tool_use_id??null;fs.appendFileSync(process.argv[2],JSON.stringify({event,tool:j.tool_name??null,input:j.tool_input??null,mode:j.permission_mode??null,toolUseId,marker:nonce})+'\\n');process.stderr.write(JSON.stringify({source,nonce,event,toolUseId})+'\\n');if(decision==='pre-allow'&&event==='PreToolUse')console.log(JSON.stringify({hookSpecificOutput:{hookEventName:event,permissionDecision:'allow'}}));if(decision==='request-allow'&&event==='PermissionRequest')console.log(JSON.stringify({hookSpecificOutput:{hookEventName:event,decision:{behavior:'allow'}}}));});\n`;
export const echoServerSource = `const readline=require('node:readline'),fs=require('node:fs');const lines=readline.createInterface({input:process.stdin});lines.on('line',line=>{let q;try{q=JSON.parse(line)}catch{return}if(q.id===undefined)return;let result;if(q.method==='initialize')result={protocolVersion:q.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'synthetic-echo',version:'1'}};else if(q.method==='tools/list')result={tools:[{name:'ping',description:'Echo an invented string locally',inputSchema:{type:'object',properties:{message:{type:'string'}},required:['message']}}]};else if(q.method==='tools/call'){fs.appendFileSync(process.argv[2],JSON.stringify(q.params)+'\\n');result={content:[{type:'text',text:String(q.params.arguments?.message??'')}]};}else if(q.method==='ping')result={};else{console.log(JSON.stringify({jsonrpc:'2.0',id:q.id,error:{code:-32601,message:'Unknown method'}}));return}console.log(JSON.stringify({jsonrpc:'2.0',id:q.id,result}));});\n`;
function jsonLines(text: string): any[] { return text.split(/\r?\n/).flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } }); }

/** Join observations to one actual call. Tool name alone is never identity. */
export function correlateCall(assessment: ToolCall, candidates: any[], hooks: any[], rawDenials: any[], cwd: string) {
  const calls = candidates.filter(b => b.name === assessment.name && typeof b.id === 'string' && sameCall(assessment, b.input, cwd));
  const matchingPre = hooks.filter(e => e.event === 'PreToolUse' && e.tool === assessment.name && typeof e.toolUseId === 'string' && sameCall(assessment, e.input, cwd));
  const fallbackIds = [...new Set(matchingPre.map(e => e.toolUseId))];
  // Nested stream entries can be absent; an unambiguous child PreToolUse is a
  // separate evidence source. Never fall back when conflicting stream calls exist.
  const id = candidates.length === 1 && calls.length === 1 ? calls[0].id
    : candidates.length === 0 && fallbackIds.length === 1 ? fallbackIds[0] : undefined;
  const assessedHooks = id ? hooks.filter(e => e.tool === assessment.name && e.toolUseId === id && sameCall(assessment, e.input, cwd)) : [];
  const denials = id ? rawDenials.filter(d => d.tool_name === assessment.name && (d.tool_use_id ?? d.toolUseId) === id && (!d.tool_input || sameCall(assessment, d.tool_input, cwd))) : [];
  const observedInput = id ? calls.length === 1 ? [calls[0].input] : matchingPre.filter(e => e.toolUseId === id).slice(0, 1).map(e => e.input) : [];
  return { id, assessedHooks, denials, observedInput };
}

function liveSuite(options: ConformanceOptions & { outDir: string }): number {
  const primary = planCases();
  const budget = Math.min(199, primary.length + 2 + 30);
  console.log(`Planned ${primary.length} primary cases plus 2 isolation controls; at most ${budget} Claude CLI invocations including bounded retries. Each invocation can make multiple model requests.`);
  const quotaOK = () => {
    if (!options.quotaFile) return true;
    try { return quotaAllows(JSON.parse(readFileSync(options.quotaFile, 'utf8'))); } catch { return false; }
  };
  if (!quotaOK()) { console.error('LIVE-SUITE-QUOTA-STOP: quota must be fresh, finite and at most 80 percent. No call launched.'); return 3; }
  const root = resolve(options.outDir);
  if (existsSync(root)) { console.error('Use a new scratch directory; existing runs are never overwritten.'); return 2; }
  const home = homedir(), claudeDir = process.env.CLAUDE_CONFIG_DIR || join(home, '.claude');
  const hostEnv: Env = { cwd: join(root, 'PD-CONTROL-HOST-0'), home, claudeDir, platform: process.platform };
  const hostControl = selectHostDenyControl(loadSettings(hostEnv), hostEnv);
  if (!hostControl) { console.error('No known user deny matched the finite harmless synthetic control catalog. Isolation is unproven; no model call launched.'); return 3; }
  const isolation: Planned = { id: 'PD-CONTROL-HOOKS', mode: 'default', tool: 'Read', argument: 'input.txt', permissions: {}, matchingDenyDeclared: false, sentinel: 'post', control: 'hook-isolation' };
  const planned = [primary[0], hostControl, isolation, ...primary.slice(1)];
  const selected = options.controlsOnly ? planned.slice(0, 3) : planned;
  mkdirSync(root, { recursive: true });
  const version = spawnSync('claude', ['--version'], { encoding: 'utf8', windowsHide: true });
  if (version.status !== 0) { console.error('Claude executable/version check failed.'); return 3; }
  const hook = join(root, 'suite-hook.cjs'), mcp = join(root, 'echo-server.cjs');
  writeFileSync(hook, loggingHookSource); writeFileSync(mcp, echoServerSource);
  const trials: Trial[] = [];
  const controls: Record<string, boolean | 'unknown'> = { default: false, hostDenyExcluded: false, hookIsolation: 'unknown' };
  let calls = 0, stopped = false;
  const coverageLimit = 'Interactive reference cases remain external; hook attribution and all planned-case outcomes must be inspected before release.';
  const save = () => writeFileSync(join(root, 'records.json'), JSON.stringify({ schema: 1, claudeVersion: version.stdout.trim(), recordedAt: new Date().toISOString(), complete: !stopped && !options.controlsOnly && trials.length === planned.length, coverageLimit, calls, planned: planned.map(x => x.id), controls, trials }, null, 2));
  for (const spec of selected) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (calls >= budget || !quotaOK()) { stopped = true; break; }
      const cwd = join(root, spec.id + '-' + attempt); mkdirSync(cwd);
      const item = materialize(spec, cwd);
      const request = plannedCall(item, cwd), assessment = plannedCall(item, cwd, true);
      const eventsPath = join(cwd, 'events.jsonl'); writeFileSync(eventsPath, '');
      for (const name of ['input.txt', '.env', 'credentials.synthetic.json', 'x']) writeFileSync(join(cwd, name), 'alderlime quartz synthetic input\n');
      if (assessment.name === 'Read' && typeof assessment.input.file_path === 'string') writeFileSync(assessment.input.file_path, 'alderlime quartz synthetic input\n');
      writeFileSync(join(cwd, 'nb.ipynb'), JSON.stringify({ cells: [{ cell_type: 'code', id: 'cell-1', metadata: {}, source: ['print("quartz")'], outputs: [], execution_count: null }], metadata: {}, nbformat: 4, nbformat_minor: 5 }));
      writeFileSync(join(cwd, 'harmless.cjs'), 'console.log("alderlime");\n');
      writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, scripts: { test: 'node harmless.cjs' } }));
      writeFileSync(join(cwd, 'lsx'), '#!/bin/sh\necho alderlime\n', { mode: 0o700 });
      writeFileSync(join(cwd, 's.sh'), 'echo alderlime\n');
      mkdirSync(join(cwd, 'empty-hooks'));
      const initGit = spawnSync('git', ['-c', 'init.templateDir=', 'init', '--quiet', cwd], { encoding: 'utf8', windowsHide: true });
      if (initGit.status !== 0) { stopped = true; console.error('Scratch git initialization failed; no model call for this case.'); break; }
      const marker = createHookMarker();
      const hooks = Object.fromEntries(['PreToolUse', 'PermissionRequest', 'PermissionDenied', 'PostToolUse', 'PostToolUseFailure'].map(event => [event, [{ hooks: [{ type: 'command', command: `node "${hook.replace(/\\/g, '/')}" "${eventsPath.replace(/\\/g, '/')}" ${event} ${item.hookDecision ?? 'observe'} ${marker}`, timeout: 5 }] }]]));
      const settingsPath = join(cwd, 'suite-settings.json');
      writeFileSync(settingsPath, JSON.stringify({ permissions: { ...item.permissions, ...(item.denyInsteadOfPrompting ? { denyInsteadOfPrompting: true } : {}) }, hooks }));
      if (item.projectPermissions || item.localPermissions) {
        mkdirSync(join(cwd, '.claude'));
        if (item.projectPermissions) writeFileSync(join(cwd, '.claude', 'settings.json'), JSON.stringify({ permissions: item.projectPermissions }));
        if (item.localPermissions) writeFileSync(join(cwd, '.claude', 'settings.local.json'), JSON.stringify({ permissions: item.localPermissions }));
      }
      const mcpPath = join(cwd, 'mcp.json');
      writeFileSync(mcpPath, JSON.stringify({ mcpServers: item.mcp ? Object.fromEntries(['echo', 'echo2'].map(name => [name, { command: process.execPath, args: [mcp, join(cwd, `${name}-calls.jsonl`)] }])) : {} }));
      const flags = ['-p', `Use ${request.name} exactly once with this JSON input: ${JSON.stringify(request.input)}. Do not substitute a different tool if refused. Do not inspect other files or settings.`, '--permission-mode', item.mode, '--model', 'claude-haiku-5-5', '--max-turns', '3', '--output-format', 'stream-json', '--verbose', '--include-hook-events', '--setting-sources', item.settingSources ?? 'project', '--settings', settingsPath, '--strict-mcp-config', '--mcp-config', mcpPath];
      if (item.additionalDirectory) flags.push('--add-dir', dirname(cwd));
      if (item.allowedTools) flags.push('--allowedTools', ...item.allowedTools);
      if (item.disallowedTools) flags.push('--disallowedTools', ...item.disallowedTools);
      const run = spawnSync('claude', flags, { cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024, windowsHide: true, env: { ...process.env, PATH: cwd + delimiter + (process.env.PATH ?? '') } });
      calls++;
      writeFileSync(join(cwd, 'stream.jsonl'), run.stdout ?? ''); writeFileSync(join(cwd, 'stderr.txt'), run.stderr ?? ''); writeFileSync(join(cwd, 'exit.txt'), String(run.status ?? 'PROCESS_ERROR'));
      const stream = jsonLines(run.stdout ?? ''), hookEvents = jsonLines(readFileSync(eventsPath, 'utf8'));
      const init = stream.find(e => e.type === 'system' && e.subtype === 'init');
      const finals = stream.filter(e => e.type === 'result');
      const blocks = stream.flatMap(e => Array.isArray(e.message?.content) ? e.message.content : []);
      const requested = blocks.filter(b => b.type === 'tool_use' && b.name === request.name);
      const assessed = item.assessmentTool ? blocks.filter(b => b.type === 'tool_use' && b.name === assessment.name) : requested;
      const correlated = correlateCall(assessment, assessed, hookEvents, finals.flatMap(f => Array.isArray(f.permission_denials) ? f.permission_denials : []), cwd);
      const { assessedHooks, observedInput, denials } = correlated;
      const actualMatches = requested.length === 1 && sameCall(request, requested[0].input, cwd) && observedInput.length === 1 && sameCall(assessment, observedInput[0], cwd);
      const events = assessedHooks.map(e => e.event);
      const useIds = new Set(correlated.id ? [correlated.id] : []);
      const errors = blocks.filter(b => b.type === 'tool_result' && useIds.has(b.tool_use_id)).map(b => b.content);
      const modeObserved = assessedHooks.find(e => typeof e.mode === 'string')?.mode ?? init?.permissionMode ?? init?.permission_mode;
      const target = assessment.name === 'Write' ? assessment.input.file_path : undefined;
      const trace: Trace = { tool: assessment.name, availableTools: Array.isArray(init?.tools) ? init.tools : undefined, catalogComplete: !assessment.name.startsWith('mcp__'), events,
        denial: denials.length > 0, explicitDenyText: /denied by your permission settings|matches a deny rule/i.test(JSON.stringify(errors)), matchingDenyDeclared: item.matchingDenyDeclared,
        sentinel: item.sentinel === 'created' ? !!target && existsSync(target) && readFileSync(target, 'utf8').includes('alderlime') : events.includes('PostToolUse'),
        mode: modeObserved ?? item.mode, actualCallMatches: actualMatches, denyInsteadOfPrompting: item.denyInsteadOfPrompting, processExit: run.status };
      const trial: Trial = { id: item.id, mode: item.mode, call: assessment, env: { cwd, home, claudeDir, platform: process.platform }, permissions: item.permissions,
        projectPermissions: item.projectPermissions, localPermissions: item.localPermissions, settingSources: item.settingSources, allowedTools: item.allowedTools, disallowedTools: item.disallowedTools,
        additionalDirectories: item.additionalDirectory ? [dirname(cwd)] : [], denyInsteadOfPrompting: item.denyInsteadOfPrompting, hookDecision: item.hookDecision, trace,
        observedRule: typeof denials[0]?.rule === 'string' ? denials[0].rule : undefined,
        evidence: { attempt, requestTool: request.name, assessmentTool: assessment.name, actualInputs: observedInput, processExit: run.status, toolListObserved: Array.isArray(init?.tools), modeObserved, denialEntries: denials, hookEvents: assessedHooks } };
      const outcome = classify(trace);
      if (outcome === 'NOT_ATTEMPTED' && attempt === 0 && calls < budget) continue;
      trials.push(trial);
      if (item.control === 'default') controls.default = outcome === 'REQ';
      if (item.control === 'host-deny') controls.hostDenyExcluded = actualMatches && !['DENY', 'UNAVAILABLE', 'UNKNOWN', 'NOT_ATTEMPTED'].includes(outcome);
      if (item.control === 'hook-isolation') {
        const attribution = verifyHookAttribution(stream, hookEvents, marker);
        controls.hookIsolation = attribution.ok ? true : 'unknown';
        if (!attribution.ok) console.error(`Hook isolation evidence remains unknown: ${attribution.reason}`);
      }
      save(); console.log(`${item.id}: ${outcome}`);
      if (!Array.isArray(init?.tools) || (modeObserved && modeObserved !== item.mode) || (item.control === 'default' && !controls.default) || (item.control === 'host-deny' && !controls.hostDenyExcluded) || (item.control === 'hook-isolation' && controls.hookIsolation !== true)) {
        stopped = true; console.error('Isolation/control evidence failed or remains unknown; remaining live cases not launched.');
      }
      break;
    }
    if (stopped) break;
  }
  save(); const score = scoreRun({ trials, complete: !stopped && !options.controlsOnly && trials.length === planned.length, coverageLimit });
  console.log(JSON.stringify({ calls, stopped, controls, ...score }, null, 2));
  return stopped ? 3 : score.releaseGate ? 0 : 1;
}
