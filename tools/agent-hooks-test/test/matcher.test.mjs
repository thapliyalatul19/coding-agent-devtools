import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planMatcher, testMatcher } from '../dist/matcher.js';
import { evalIf } from '../dist/ifrule.js';
import { parseToml } from '../dist/toml.js';
import { closest } from '../dist/events.js';

const fires = (m, tool, event = 'PreToolUse', agent = 'claude') => testMatcher(agent, event, m, tool).matches;

test('"*", "" and a missing matcher match everything', () => {
  for (const m of ['*', '', undefined]) assert.equal(fires(m, 'Bash'), true);
});

test('letters, digits, _, -, spaces, comma and pipe make an exact list', () => {
  assert.deepEqual(planMatcher('claude', 'PreToolUse', 'Edit|Write').names, ['Edit', 'Write']);
  assert.deepEqual(planMatcher('claude', 'PreToolUse', 'Edit, Write').names, ['Edit', 'Write']);
  assert.equal(fires('Edit|Write', 'Write'), true);
  assert.equal(fires('Edit, Write', 'Edit'), true);
  assert.equal(fires('Edit|Write', 'NotebookEdit'), false, 'exact list does not match substrings');
});

test('exact names are case-sensitive and the reason says so', () => {
  assert.equal(fires('bash', 'Bash'), false);
  assert.match(testMatcher('claude', 'PreToolUse', 'edit|write', 'Edit').why, /case-sensitive/);
});

test('other characters make an unanchored JavaScript regex', () => {
  assert.equal(planMatcher('claude', 'PreToolUse', 'Edit.*').kind, 'regex');
  assert.equal(fires('Edit.*', 'NotebookEdit'), true, 'unanchored: Edit.* also matches NotebookEdit');
  assert.equal(fires('^Edit$', 'NotebookEdit'), false);
  assert.equal(fires('^Notebook', 'NotebookEdit'), true);
});

test('MCP tools need the full mcp__server__tool name or a regex', () => {
  assert.equal(fires('mcp__memory__.*', 'mcp__memory__create_entities'), true);
  assert.equal(fires('mcp__memory', 'mcp__memory__create_entities'), false);
  assert.match(testMatcher('claude', 'PreToolUse', 'mcp__memory', 'mcp__memory__x').why, /mcp__memory__\.\*/);
  assert.equal(fires('mcp__.*__write.*', 'mcp__fs__write_file'), true);
});

test('an invalid regex never matches', () => {
  const r = testMatcher('claude', 'PreToolUse', 'Bash(', 'Bash');
  assert.equal(r.matches, false);
  assert.match(r.why, /invalid/);
});

test('a matcher on an event without matcher support is ignored', () => {
  assert.equal(planMatcher('claude', 'Stop', 'Bash').kind, 'ignored');
  assert.equal(fires('Bash', undefined, 'UserPromptSubmit'), true);
});

test('FileChanged and StopFailure use the narrow exact set', () => {
  assert.equal(planMatcher('claude', 'StopFailure', 'rate_limit|server_error').kind, 'exact');
  assert.equal(planMatcher('claude', 'StopFailure', 'rate-limit').kind, 'regex');
  assert.equal(planMatcher('claude', 'PreToolUse', 'code-reviewer').kind, 'exact');
});

test('a Bash matcher also runs for Monitor on PreToolUse', () => {
  assert.equal(fires('Bash', 'Monitor'), true);
  assert.equal(fires('Bash', 'Monitor', 'PostToolUse'), false);
});

test('Codex: regex matcher, and Edit/Write are aliases of apply_patch', () => {
  assert.equal(planMatcher('codex', 'PreToolUse', 'Bash').kind, 'regex');
  assert.equal(fires('^Bash$', 'Bash', 'PreToolUse', 'codex'), true);
  assert.equal(fires('Edit|Write', 'apply_patch', 'PreToolUse', 'codex'), true);
  assert.equal(fires('^apply_patch$', 'apply_patch', 'PreToolUse', 'codex'), true);
});

test('if: Bash patterns check every subcommand, $() and wrappers', () => {
  const ctx = { cwd: '/p', home: '/h' };
  assert.equal(evalIf('Bash(git *)', 'Bash', { command: 'FOO=bar git push' }, ctx).matches, true);
  assert.equal(evalIf('Bash(git *)', 'Bash', { command: 'npm test && git push' }, ctx).matches, true);
  assert.equal(evalIf('Bash(rm *)', 'Bash', { command: 'echo $(rm -rf /)' }, ctx).matches, true);
  assert.equal(evalIf('Bash(rm *)', 'Bash', { command: 'echo $(date)' }, ctx).matches, false);
  assert.equal(evalIf('Bash(git push *)', 'Bash', { command: 'echo $(date)' }, ctx).matches, true, 'longer patterns run on $()');
  assert.equal(evalIf('Bash(git *)', 'Edit', { file_path: '/p/a.ts' }, ctx).matches, false);
});

// Measured on Claude Code 2.1.295 with live marker hooks (REPORT-HARDEN.md, rounds 2-4): the tool in an `if`
// rule must be the called tool itself; Edit(...) does not cover Write or NotebookEdit.
test('if: Edit(path) covers Edit only; Write(path) and NotebookEdit(path) cover their own tools', () => {
  const ctx = { cwd: '/p', home: '/h' };
  assert.equal(evalIf('Edit(*.ts)', 'Write', { file_path: '/p/src/a.ts' }, ctx).matches, false);
  assert.equal(evalIf('Edit', 'NotebookEdit', { notebook_path: '/p/n.ipynb' }, ctx).matches, false);
  assert.equal(evalIf('Write(*.ts)', 'Write', { file_path: '/p/src/a.ts' }, ctx).matches, true);
  assert.equal(evalIf('NotebookEdit(*.ipynb)', 'NotebookEdit', { notebook_path: '/p/n.ipynb' }, ctx).matches, true);
  assert.equal(evalIf('Read', 'Grep', { pattern: 'x', path: 'src' }, ctx).matches, false);
  assert.equal(evalIf('Edit(src/**)', 'Edit', { file_path: '/p/src/a.ts' }, ctx).matches, true);
  assert.equal(evalIf('Edit(src/**)', 'Edit', { file_path: '/p/lib/src/a.ts' }, ctx).matches, false);
  assert.equal(evalIf('Task', 'Agent', { prompt: 'x' }, ctx).matches, true);
  // docs behaviour; the live run could not confirm it (see README "Limits")
  assert.equal(evalIf('WebFetch(domain:example.com)', 'WebFetch', { url: 'https://example.com/x' }, ctx).matches, true);
});

test('if: Windows paths (live-measured rules)', () => {
  const ctx = { cwd: 'C:\\Work\\proj', home: 'C:\\Users\\me', platform: 'win32' };
  const f = 'C:\\Work\\proj\\src\\a.txt';
  assert.equal(evalIf('Edit(src/**)', 'Edit', { file_path: f }, ctx).matches, true);
  assert.equal(evalIf('Edit(./src/**)', 'Edit', { file_path: f }, ctx).matches, true);
  assert.equal(evalIf('Edit(/src/**)', 'Edit', { file_path: f }, ctx).matches, true);
  assert.equal(evalIf('Edit(*.txt)', 'Edit', { file_path: f }, ctx).matches, true);
  assert.equal(evalIf('Edit(//c/Work/**)', 'Edit', { file_path: f }, ctx).matches, true);
  assert.equal(evalIf('Edit(//c/work/**)', 'Edit', { file_path: f }, ctx).matches, true);
  assert.equal(evalIf('Edit(C:/Work/**)', 'Edit', { file_path: f }, ctx).matches, true);
  assert.equal(evalIf('Edit(src\\**)', 'Edit', { file_path: f }, ctx).matches, false);
  assert.equal(evalIf('Edit(~/**)', 'Edit', { file_path: f }, ctx).matches, false);
  assert.equal(evalIf('Edit(docs/**)', 'Edit', { file_path: f }, ctx).matches, false);
  assert.equal(evalIf('Edit(src/**)', 'Edit', { file_path: 'C:/Work/proj/src/a.txt' }, ctx).matches, true);
});

test('TOML reader handles Codex hook tables, arrays and strings', () => {
  const t = parseToml([
    'model = "gpt-5" # comment',
    "notify = ['notify-send', \"Codex\"]",
    '[features]',
    'hooks = false',
    '[[hooks.PreToolUse]]',
    'matcher = "^Bash$"',
    '[[hooks.PreToolUse.hooks]]',
    'type = "command"',
    'command = """',
    'python3 "x.py"',
    '"""',
    'timeout = 30',
    'inline = { a = 1, "b c" = [1, 2] }',
  ].join('\n'));
  assert.equal(t.model, 'gpt-5');
  assert.deepEqual(t.notify, ['notify-send', 'Codex']);
  assert.equal(t.features.hooks, false);
  assert.equal(t.hooks.PreToolUse[0].matcher, '^Bash$');
  assert.equal(t.hooks.PreToolUse[0].hooks[0].command, 'python3 "x.py"\n');
  assert.equal(t.hooks.PreToolUse[0].hooks[0].timeout, 30);
  assert.deepEqual(t.hooks.PreToolUse[0].hooks[0].inline, { a: 1, 'b c': [1, 2] });
  assert.throws(() => parseToml('a = '), /line 1/);
});

test('closest name: case-only and small typos', () => {
  assert.deepEqual(closest('pretooluse', ['PreToolUse', 'Stop']), { name: 'PreToolUse', caseOnly: true });
  assert.equal(closest('PreTolUse', ['PreToolUse', 'Stop'])?.name, 'PreToolUse');
  assert.equal(closest('Banana', ['PreToolUse', 'Stop']), undefined);
});

test('Task is the old name of Agent and still matches it (live, Claude Code 2.1.295)', () => {
  for (const m of ['Task', '^Task$', 'Tas.*', 'Agent|Task', 'Agent']) {
    assert.equal(testMatcher('claude', 'PreToolUse', m, 'Agent').matches, true, m);
  }
  assert.equal(testMatcher('claude', 'PostToolUse', 'Task', 'Agent').matches, true);
  assert.equal(testMatcher('claude', 'PreToolUse', 'MultiEdit', 'Edit').matches, false);
  assert.equal(testMatcher('claude', 'PreToolUse', 'NotebookRead', 'Read').matches, false);
});
