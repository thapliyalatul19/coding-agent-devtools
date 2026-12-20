import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

test('D6 help uses the monorepo documentation URL', () => {
  const r = spawnSync(process.execPath, [resolve('dist/cli.js'), '--help'], {encoding: 'utf8'});
  assert.equal(r.status, 0);
  assert.ok(r.stdout.includes('Docs: https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile'));
});
