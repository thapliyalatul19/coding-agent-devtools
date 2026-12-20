import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { realpathSync } from 'node:fs';
import { loadHooks } from '../dist/sources.js';
import { exercise, prepareEvent } from '../dist/exercise.js';
import { combine, interpret, parseStdout, decisionFromJson } from '../dist/runner.js';
import { spawnPlan, findGitBash } from '../dist/command.js';
import { buildEvent, findSample } from '../dist/samples.js';
import { scriptProject } from '../scripts/fixture.mjs';
import { cmd, envFor, tempRoot } from './helpers.mjs';

const node = script => cmd(`node "$CLAUDE_PROJECT_DIR/.claude/hooks/${script}"`);

async function fire(hooks, sampleOrSpec, opts = {}) {
  const root = tempRoot();
  const cwd = scriptProject(root, hooks);
  const home = join(root, 'home');
  const loaded = loadHooks(envFor(home, cwd, { agents: ['claude'] }));
  const spec = typeof sampleOrSpec === 'string' ? findSample(sampleOrSpec) : sampleOrSpec;
  const ev = prepareEvent(spec, 'claude', 'x', { cwd, home });
  return { ex: await exercise(loaded, ev, { cwd, home, maxTimeout: opts.maxTimeout ?? 20 }), cwd };
}

test('exit 2 blocks a PreToolUse call and stderr is the reason', async () => {
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [node('block-rm.mjs')] }] }, 'bash-rm-rf');
  assert.equal(ex.decision, 'deny');
  assert.equal(ex.results[0].exitCode, 2);
  assert.match(ex.results[0].reason, /recursive delete/);
  assert.equal(ex.errors.length, 0);
});

test('JSON permissionDecision deny / ask / allow are read', async () => {
  assert.equal((await fire({ PreToolUse: [{ matcher: 'Write', hooks: [node('guard-env.mjs')] }] }, 'write-env')).ex.decision, 'deny');
  assert.equal((await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [node('ask-push.mjs')] }] }, 'bash-git-push-force')).ex.decision, 'ask');
  assert.equal((await fire({ PreToolUse: [{ matcher: 'Read', hooks: [node('allow.mjs')] }] }, 'read-env')).ex.decision, 'allow');
});

test('several hooks: deny wins over ask and allow', async () => {
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [node('allow.mjs'), node('ask-push.mjs'), node('block-rm.mjs')] }] }, { event: 'PreToolUse', tool: 'Bash', input: { command: 'rm -rf / && git push' } });
  assert.deepEqual(ex.results.map(r => r.decision).sort(), ['allow', 'ask', 'deny']);
  assert.equal(ex.decision, 'deny');
  assert.equal(combine([{ decision: 'allow' }, { decision: 'ask' }]), 'ask');
});

test('a crash (exit 1) is a non-blocking error, with a warning for PreToolUse', async () => {
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [node('crash.mjs')] }] }, 'bash-rm-rf');
  assert.equal(ex.decision, 'none');
  assert.equal(ex.errors.length, 1);
  assert.match(ex.results[0].stderr, /TypeError/);
  assert.ok(ex.results[0].warnings.some(w => /exit 1 does not block/.test(w)));
});

test('onFailure "block" turns a crash into a block', async () => {
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [{ ...node('crash.mjs'), onFailure: 'block' }] }] }, 'bash-npm-test');
  assert.equal(ex.decision, 'deny');
  assert.match(ex.results[0].reason, /onFailure/);
});

test('a hook that runs past its timeout is killed and decides nothing', async () => {
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [{ ...node('slow.mjs'), timeout: 1 }] }] }, 'bash-rm-rf');
  const r = ex.results[0];
  assert.equal(r.timedOut, true);
  assert.equal(r.status, 'timeout');
  assert.equal(ex.decision, 'none');
  assert.ok(r.durationMs < 5000, `took ${r.durationMs}ms`);
});

test('broken JSON on stdout is reported as invalid and ignored', async () => {
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [node('bad-json.mjs')] }] }, 'bash-rm-rf');
  assert.equal(ex.results[0].output, 'invalid-json');
  assert.equal(ex.decision, 'none');
  assert.equal(ex.errors.length, 1);
});

test('a missing script counts as a broken hook', async () => {
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [node('nope.mjs')] }] }, 'bash-rm-rf');
  assert.equal(ex.results[0].status, 'error');
  assert.ok(ex.results[0].warnings.some(w => /could not find/.test(w)));
});

test('Stop: decision "block" keeps Claude working', async () => {
  const { ex } = await fire({ Stop: [{ hooks: [node('stop-block.mjs')] }] }, 'stop');
  assert.equal(ex.decision, 'block');
  assert.match(ex.results[0].reason, /Run the tests/);
});

test('hooks get CLAUDE_PROJECT_DIR, the project as cwd, and absolute file paths', async () => {
  const { ex, cwd } = await fire({ PreToolUse: [{ matcher: 'Edit', hooks: [node('echo-env.mjs')] }] }, 'edit-src');
  const seen = JSON.parse(ex.results[0].stderr);
  assert.equal(seen.project, cwd);
  // macOS temp folders are symlinks (/var -> /private/var); the hook sees the resolved path.
  assert.equal(realpathSync(seen.cwd).toLowerCase(), realpathSync(cwd).toLowerCase());
  assert.equal(seen.tool, 'Edit');
  assert.equal(seen.file, join(cwd, 'src', 'app.ts'));
});

test('exec form (args) spawns the program directly, with placeholders substituted', async () => {
  const hook = { type: 'command', command: 'node', args: ['${CLAUDE_PROJECT_DIR}/.claude/hooks/block-rm.mjs'] };
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [hook] }] }, 'bash-rm-rf');
  assert.equal(ex.results[0].how, 'exec');
  assert.equal(ex.decision, 'deny');
});

test('async hooks run but do not count toward the decision', async () => {
  const { ex } = await fire({ PreToolUse: [{ matcher: 'Bash', hooks: [{ ...node('block-rm.mjs'), async: true }] }] }, 'bash-rm-rf');
  assert.equal(ex.results[0].decision, 'deny');
  assert.equal(ex.decision, 'none');
});

test('spawn plan: sh -c on POSIX, Git Bash or PowerShell on Windows, exec with args', () => {
  const v = { CLAUDE_PROJECT_DIR: '/p', HOME: '/h' };
  const h = { type: 'command', command: 'echo hi', raw: {} };
  assert.deepEqual(spawnPlan(h, 'claude', 'linux', v), { file: '/bin/sh', args: ['-c', 'echo hi'], how: 'sh -c' });
  const withBash = { exists: p => p === 'C:\\Program Files\\Git\\bin\\bash.exe', env: {}, which: () => undefined };
  assert.equal(spawnPlan(h, 'claude', 'win32', v, withBash).how, 'Git Bash');
  const noBash = { exists: () => false, env: {}, which: () => undefined };
  const ps = spawnPlan(h, 'claude', 'win32', v, noBash);
  assert.equal(ps.file, 'powershell.exe');
  assert.match(ps.note, /Git Bash not found/);
  assert.equal(spawnPlan({ ...h, shell: 'powershell' }, 'claude', 'win32', v, withBash).how, 'PowerShell');
  const custom = { exists: p => p === 'D:\\git\\bash.exe', env: { CLAUDE_CODE_GIT_BASH_PATH: 'D:\\git\\bash.exe' }, which: () => undefined };
  assert.equal(findGitBash(custom), 'D:\\git\\bash.exe');
  const exec = spawnPlan({ ...h, command: 'node', args: ['${CLAUDE_PROJECT_DIR}/a.js'] }, 'claude', 'win32', v, noBash);
  assert.deepEqual(exec, { file: 'node', args: ['/p/a.js'], how: 'exec' });
  assert.equal(spawnPlan({ ...h, commandWindows: 'echo win' }, 'codex', 'win32', v, withBash).args[1], 'echo win');
});

test('stdout parsing follows the documented rules', () => {
  assert.equal(parseStdout('').output, 'empty');
  assert.equal(parseStdout('hello').output, 'text');
  assert.equal(parseStdout('[1,2]').output, 'text');
  assert.equal(parseStdout('{"a":1}').output, 'json');
  assert.equal(parseStdout('{"a":1,}').output, 'invalid-json');
  assert.equal(parseStdout('{"a":1}\n{"b":2}').output, 'text');
  assert.equal(parseStdout('{"a":1}\n{"decision":"block"}').output, 'invalid-json');
});

test('interpret: exit codes and JSON per the hooks reference table', () => {
  const pre = { agent: 'claude', event: 'PreToolUse', handler: { type: 'command', raw: {} } };
  const base = { timedOut: false, stderr: '', signal: null };
  // exit 2 with JSON allow stays blocked
  const allowJson = JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow' } });
  assert.equal(interpret(pre, { ...base, exitCode: 2, stdout: allowJson, stderr: 'no' }).decision, 'deny');
  // exit 1 with valid JSON: the fields decide
  const denyJson = JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny' } });
  assert.equal(interpret(pre, { ...base, exitCode: 1, stdout: denyJson }).decision, 'deny');
  // deprecated top-level decision
  const r = interpret(pre, { ...base, exitCode: 0, stdout: '{"decision":"block","reason":"x"}' });
  assert.equal(r.decision, 'deny');
  assert.ok(r.warnings.some(w => /deprecated/.test(w)));
  // PermissionRequest: exit 2 is not a decision
  const perm = { ...pre, event: 'PermissionRequest' };
  assert.equal(interpret(perm, { ...base, exitCode: 2, stdout: '', stderr: 'x' }).decision, 'none');
  assert.equal(interpret(perm, { ...base, exitCode: 0, stdout: '{"hookSpecificOutput":{"hookEventName":"PermissionRequest","decision":{"behavior":"deny"}}}' }).decision, 'deny');
  // PostToolUse cannot block with exit 2
  assert.equal(interpret({ ...pre, event: 'PostToolUse' }, { ...base, exitCode: 2, stdout: '', stderr: 'lint failed' }).decision, 'none');
  // Stop: exit 2 with a missing-script message is non-blocking
  assert.equal(interpret({ ...pre, event: 'Stop' }, { ...base, exitCode: 2, stdout: '', stderr: "can't open file x.py" }).decision, 'none');
  // bad permissionDecision value
  assert.match(decisionFromJson('claude', 'PreToolUse', { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'block' } }).invalid, /not one of/);
});

test('interpret: Codex rejects ask and treats other exit codes as failures', () => {
  const pre = { agent: 'codex', event: 'PreToolUse', handler: { type: 'command', raw: {} } };
  const base = { timedOut: false, stderr: '', signal: null };
  const ask = JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask' } });
  const r = interpret(pre, { ...base, exitCode: 0, stdout: ask });
  assert.equal(r.status, 'error');
  assert.equal(r.decision, 'none');
  assert.equal(interpret(pre, { ...base, exitCode: 2, stdout: '', stderr: 'no' }).decision, 'deny');
});

test('sample events carry the documented fields; Codex gets apply_patch', () => {
  const claude = buildEvent(findSample('mcp-tool'), { agent: 'claude', cwd: '/p', home: '/h' });
  for (const k of ['session_id', 'transcript_path', 'cwd', 'permission_mode', 'hook_event_name', 'tool_name', 'tool_input', 'tool_use_id']) assert.ok(k in claude, k);
  assert.deepEqual(claude.mcp_server, { name: 'github', source: 'project' });
  const codex = buildEvent(findSample('edit-src'), { agent: 'codex', cwd: '/p', home: '/h' });
  assert.equal(codex.tool_name, 'apply_patch');
  assert.match(codex.tool_input.command, /\*\*\* Update File: .*app\.ts/);
  const pr = buildEvent(findSample('permission-request-bash'), { agent: 'claude', cwd: '/p', home: '/h' });
  assert.ok(!('tool_use_id' in pr));
  assert.deepEqual(pr.permission_suggestions, []);
});
