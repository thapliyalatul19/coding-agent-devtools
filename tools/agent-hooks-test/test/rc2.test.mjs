import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tempRoot, writeJson } from './helpers.mjs';

test('RC2 default/match leave marker absent; explicit execution prints script first and creates it', () => {
  const root = tempRoot('rc2-hook-'), home = join(root, 'home');
  mkdirSync(home);
  const marker = join(root, 'marker.txt'), script = join(root, 'harmless.mjs'), settings = join(root, 'settings.json');
  writeFileSync(script, `import {writeFileSync} from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'invented marker');`);
  writeJson(settings, { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: `node "${script}"` }] }] } });
  const run = args => spawnSync(process.execPath, [resolve('dist/cli.js'), ...args, '--file', settings, '--home', home, '--cwd', root, '--managed-dir', 'none', '--no-color'], { encoding: 'utf8' });
  for (const args of [[], ['check'], ['list'], ['match', 'PreToolUse', 'Bash']]) { const r = run(args); assert.equal(r.status, 0, r.stderr); assert.equal(existsSync(marker), false); assert.match(r.stdout, /Read-only: no hook script was run\.\s*$/); }
  writeJson(settings, { hooks: { PreToolUse: [{ matcher: 'bash', hooks: [{ type: 'command', command: `node "${script}"` }] }] } });
  const correction = run(['match', 'PreToolUse', 'Bash']);
  assert.equal(correction.status, 0, correction.stderr);
  assert.match(correction.stdout, /Suggested spelling: "bash" -> "Bash"/);
  assert.match(correction.stdout, /--sample bash-npm-test/);
  assert.match(correction.stdout, /Preview with that spelling: would fire/);
  assert.equal(existsSync(marker), false);
  writeJson(settings, { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: `node "${script}"` }] }] } });
  console.log('RC2 Hook suggestion PASS: lowercase bash explained, Bash spelling and relevant example offered, effect previewed with no script execution or settings mutation.');
  const preview = run(['run', '--event', 'PreToolUse', '--tool', 'Bash', '--dry-run']);
  assert.equal(preview.status, 0, preview.stderr);
  assert.equal(existsSync(marker), false);
  const result = run(['run', '--event', 'PreToolUse', '--tool', 'Bash']);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stdout.indexOf(script) < result.stdout.indexOf('Running your own hook commands'));
  assert.equal(existsSync(marker), true);
  console.log('RC2 Hook PASS: default/match/preview made no marker; explicit run named script first and created the harmless marker.');
});


test('D4 test announces full script path while marker is absent, then executes it', async () => {
  const { main } = await import('../dist/main.js');
  const root = tempRoot('rc2-test-order-'), home = join(root, 'home');
  mkdirSync(home);
  const marker = join(root, 'marker.txt');
  const script = join(root, 'long-full-script-path-that-must-not-be-truncated-by-the-display.mjs');
  const settings = join(root, 'settings.json');
  writeFileSync(script, `import {writeFileSync} from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'ran');`);
  writeJson(settings, {hooks: {PreToolUse: [{matcher: 'Bash', hooks: [{type: 'command', command: `node "${script}"`}]}]}});
  writeJson(join(root, 'hooks.test.json'), {tests: [{event: 'PreToolUse', tool: 'Bash', expect: 'fires'}]});
  const events = [], originalWrite = process.stdout.write, previousExit = process.exitCode;
  let stdout = '';
  try {
    process.stdout.write = function(chunk, ...args) {
      const text = String(chunk); stdout += text;
      if (text.includes(script)) events.push({event: 'path printed', marker: existsSync(marker)});
      return originalWrite.call(this, chunk, ...args);
    };
    await main(['test', '--file', settings, '--home', home, '--cwd', root, '--managed-dir', 'none', '--no-color']);
    assert.equal(process.exitCode, 0);
    assert.match(stdout, /Script paths \/ commands selected/);
    assert.ok(events.length > 0);
    assert.deepEqual(events[0], {event: 'path printed', marker: false});
    assert.equal(existsSync(marker), true);
  } finally { process.stdout.write = originalWrite; process.exitCode = previousExit; }
  console.log('D4 PASS: full path observed in stdout with marker absent; marker exists after test execution.');
});


test('D6 help uses the monorepo documentation URL', () => {
  const r = spawnSync(process.execPath, [resolve('dist/cli.js'), '--help'], {encoding: 'utf8'});
  assert.equal(r.status, 0);
  assert.ok(r.stdout.includes('Docs: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-hooks-test'));
});
