import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, utimesSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gatherEvidence, projectSlug, scanToolUses } from '../dist/evidence.js';
import { loadHooks } from '../dist/sources.js';
import { lint } from '../dist/lint.js';
import { CLAUDE_TOOLS, CLAUDE_TOOLS_SOURCE, DEAD_CLAUDE_TOOLS } from '../dist/events.js';
import { cmd, envFor, tempRoot, writeJson } from './helpers.mjs';

// Made-up transcript lines with the shape Claude Code writes; the text is invented.
const line = (id, name) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input: { secret: 'never-read-this' } }] } });

function transcripts(claudeDir, cwd, lines, ageDays = 0) {
  const dir = join(claudeDir, 'projects', projectSlug(cwd));
  mkdirSync(dir, { recursive: true });
  const f = join(dir, `s${Math.random().toString(16).slice(2)}.jsonl`);
  writeFileSync(f, lines.join('\n') + '\n');
  const t = (Date.now() - ageDays * 86400_000) / 1000;
  utimesSync(f, t, t);
  return f;
}

test('project folder name: every non letter or digit becomes "-"', () => {
  assert.equal(projectSlug('C:\\Users\\me\\my app'), 'C--Users-me-my-app');
  assert.equal(projectSlug('/home/me/a.b'), '-home-me-a-b');
});

test('scanToolUses reads ids and names only', () => {
  const got = [];
  scanToolUses(Buffer.from(line('t1', 'Bash') + '\n' + line('t2', 'mcp__srv__x')), (id, name) => got.push([id, name]));
  assert.deepEqual(got, [['t1', 'Bash'], ['t2', 'mcp__srv__x']]);
});

test('evidence counts real calls per tool, once per id, only inside the window', () => {
  const home = tempRoot();
  const cwd = join(home, 'proj');
  const claudeDir = join(home, '.claude');
  transcripts(claudeDir, cwd, [line('a', 'Bash'), line('a', 'Bash'), line('b', 'Read'), line('c', 'MyTool')]);
  transcripts(claudeDir, cwd, [line('d', 'Bash')], 30);
  transcripts(claudeDir, join(home, 'other'), [line('e', 'Edit')]);
  const ev = gatherEvidence({ claudeDir, cwd, days: 14, allProjects: false, platform: process.platform, cacheFile: null });
  assert.equal(ev.calls, 3);
  assert.deepEqual(Object.fromEntries(ev.byTool), { Bash: 1, Read: 1, MyTool: 1 });
  const all = gatherEvidence({ claudeDir, cwd, days: 14, allProjects: true, platform: process.platform, cacheFile: null });
  assert.equal(all.calls, 4);
  assert.equal(all.projects.length, 2);
});

test('evidence cache: second run reads counts from the cache; the cache holds no transcript text', () => {
  const home = tempRoot();
  const cwd = join(home, 'proj');
  const claudeDir = join(home, '.claude');
  transcripts(claudeDir, cwd, [line('a', 'Bash'), line('b', 'Grep')]);
  const cacheFile = join(home, 'cache', 'ev.json');
  const one = gatherEvidence({ claudeDir, cwd, days: 14, allProjects: false, platform: process.platform, cacheFile });
  const two = gatherEvidence({ claudeDir, cwd, days: 14, allProjects: false, platform: process.platform, cacheFile });
  assert.equal(one.cached, 0);
  assert.equal(two.cached, 1);
  assert.deepEqual(Object.fromEntries(two.byTool), Object.fromEntries(one.byTool));
  assert.ok(existsSync(cacheFile));
  assert.ok(!readFileSync(cacheFile, 'utf8').includes('never-read-this'));
});

test('lint with evidence: a non-built-in name with 0 real calls is a WARNING; one with real calls is fine', () => {
  const home = tempRoot();
  const cwd = join(home, 'proj');
  const claudeDir = join(home, '.claude');
  transcripts(claudeDir, cwd, [line('a', 'Bash'), line('b', 'MyTool')]);
  writeJson(join(claudeDir, 'settings.json'), { hooks: { PreToolUse: [
    { matcher: 'MyTool', hooks: [cmd('node -e 0')] },
    { matcher: 'OldTool', hooks: [cmd('node -e 0')] },
    { matcher: 'MultiEdit', hooks: [cmd('node -e 0')] },
    { matcher: 'Agent|Task', hooks: [cmd('node -e 0')] },
  ] } });
  const loaded = loadHooks(envFor(home, cwd, { agents: ['claude'] }));
  const evidence = gatherEvidence({ claudeDir, cwd, days: 14, allProjects: false, platform: process.platform, cacheFile: null });
  const f = lint(loaded, { home, platform: process.platform, evidence });
  const by = rule => f.filter(x => x.rule === rule);
  assert.equal(by('matcher-no-calls').length, 1);
  assert.match(by('matcher-no-calls')[0].message, /"OldTool" never matched in 14 days of your own sessions \(0 of 2 calls\)/);
  assert.equal(by('matcher-dead-tool').length, 1);
  assert.equal(by('matcher-dead-tool')[0].level, 'warn');
  assert.match(by('matcher-dead-tool')[0].message, /this hook never fires/);
  assert.equal(by('matcher-old-name').length, 1);
  assert.equal(by('matcher-old-name')[0].level, 'info');
  // without evidence an unknown name stays a note
  const f0 = lint(loaded, { home, platform: process.platform });
  assert.equal(f0.find(x => x.message.includes('"OldTool"')).level, 'info');
});

test('built-in tool list: names its source and the Claude Code version it was checked on', () => {
  assert.match(CLAUDE_TOOLS_SOURCE, /Claude Code 2\.1\.\d+/);
  assert.match(CLAUDE_TOOLS_SOURCE, /tools reference/);
  for (const t of ['Agent', 'Bash', 'Edit', 'Write', 'Read', 'Grep', 'Glob', 'NotebookEdit', 'PowerShell', 'WebFetch', 'Skill']) assert.ok(CLAUDE_TOOLS.includes(t), t);
  for (const t of Object.keys(DEAD_CLAUDE_TOOLS)) assert.ok(!CLAUDE_TOOLS.includes(t), t);
  assert.ok(!CLAUDE_TOOLS.includes('Task'));
});
