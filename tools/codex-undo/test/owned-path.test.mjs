import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isOurCommand, mergeHooks, codexHooks } from '../dist/codex.js';

const posix = 'node "/home/u/.claude/plugins/cache/coding-agent-devtools/codex-undo/0.1.0/dist/cli.js" hook --agent codex --json';
const windows = 'node "C:\\Users\\u\\.claude\\plugins\\cache\\coding-agent-devtools\\codex-undo\\0.1.0\\dist\\cli.js" hook --agent codex --json';

test('marketplace install path with a version folder is recognized (POSIX)', () => {
  assert.equal(isOurCommand(posix), true);
});

test('marketplace install path with a version folder is recognized (Windows)', () => {
  assert.equal(isOurCommand(windows), true);
});

test('a marketplace hook line is migrated in place, not duplicated', () => {
  for (const command of [posix, windows]) {
    const existing = { hooks: { PreToolUse: [{ matcher: '^(Bash|apply_patch)$', hooks: [{ type: 'command', command, timeout: 30 }] }] } };
    const { merged, added } = mergeHooks(existing, codexHooks());
    assert.deepEqual(added, ['UserPromptSubmit']);
    assert.equal(merged.hooks.PreToolUse.length, 1);
    assert.ok(merged.hooks.PreToolUse[0].hooks[0].command.endsWith(' --json'));
  }
});

test('another tool in a lookalike path is not claimed', () => {
  assert.equal(isOurCommand('node "/x/other-tool/0.1.0/dist/cli.js" hook'), false);
  assert.equal(isOurCommand('node "/x/codex-undo-fork/dist/cli.js" hook'), false);
  assert.equal(isOurCommand('node "/x/codex-undo/a/b/dist/cli.js" hook'), false);
});

test('a checkout in a folder not named codex-undo owns its own hook line', async () => {
  // Resolve the temp folder the way Node resolves the running module (macOS temp is a symlink: /var -> /private/var).
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'owned-path-')));
  try {
    const dist = join(root, 'build', 'dist');
    mkdirSync(dist, { recursive: true });
    cpSync(new URL('../dist/', import.meta.url), dist, { recursive: true });
    writeFileSync(join(root, 'build', 'package.json'), '{"type":"module"}');
    const mod = await import(pathToFileURL(join(dist, 'codex.js')).href);
    const cli = join(dist, 'cli.js');
    assert.equal(mod.isOurCommand(`node "${cli.replace(/\\/g, '/')}" hook --agent codex`), true);
    assert.equal(mod.isOurCommand(`node "${cli}" hook --agent codex`), true);
    assert.equal(mod.isOurCommand(mod.DEFAULT_CODEX_COMMAND), true);
    assert.equal(mod.isOurCommand(`node "${join(root, 'elsewhere', 'dist', 'cli.js')}" hook`), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
