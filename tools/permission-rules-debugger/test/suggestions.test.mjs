import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Engine } from '../dist/decide.js';
import { bashRisk, bashKey, groupPrompts } from '../dist/suggest.js';

const env = { cwd: resolve('fixture-project'), home: resolve('fixture-home'), platform: process.platform, claudeDir: resolve('fixture-home/.claude') };
const settings = { rules: [], files: [], defaultMode: 'default', additionalDirectories: [], denyInsteadOfPrompting: false };
const engine = new Engine(settings, env);
const call = (name, input) => ({ id: 'synthetic-call', name, input, session: 'synthetic-session', rejected: false, denied: false });

test('general execution and mutable project scripts never get low-risk rules', () => {
  for (const command of ['python script.py', 'python3 -m pytest', 'node app.js', 'pwsh script.ps1', 'bash script.sh', 'npx tool', 'npm test', 'npm install a', 'sed -n p file', 'find .', 'xargs echo', 'unknown-program']) {
    assert.equal(bashRisk(command).risk, 'high', command);
    const report = groupPrompts(engine, [call('Bash', { command })]);
    assert.ok(report.groups.every(g => g.suggestion === undefined), command);
  }
});

test('compound commands count once, even repeated constituents', () => {
  const report = groupPrompts(engine, [call('Bash', { command: 'node first.js | node second.js | node third.js' })]);
  assert.equal(report.total, 1);
  assert.equal(report.prompting, 1);
  assert.equal(report.groups.length, 1);
  assert.equal(report.groups[0].count, 1);
  assert.equal(report.groups[0].suggestion, undefined);
});

test('syntax words are not suggested as commands, effectful builtins remain visible', () => {
  for (const word of ['for x in a', 'if true', 'then', 'do', 'done', '[ -f file ]', 'break']) assert.equal(bashKey(word), '');
  for (const word of ['cd somewhere', 'source file', 'eval value', 'exec tool']) assert.ok(bashKey(word));
});

test('cloud, credential and home-wide edits do not produce directory grants', () => {
  for (const path of ['OneDrive/folder/a.txt', '.ssh/config', '.aws/config', '.env', '../outside.txt']) {
    const report = groupPrompts(engine, [call('Write', { file_path: resolve(env.cwd, path) })]);
    assert.equal(report.groups.length, 1, path);
    assert.equal(report.groups[0].risk, 'high', path);
    assert.equal(report.groups[0].suggestion, undefined, path);
  }
});
