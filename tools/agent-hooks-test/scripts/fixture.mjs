// Builds a throwaway home folder and project with Claude Code and Codex hooks, for the demo and
// the tests. Installed plugins are recorded by absolute path, so this runs at run time.
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const HOOKS = join(here, '..', 'fixtures', 'hooks');

const json = (file, data) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
};
const copy = (name, dir) => {
  mkdirSync(dir, { recursive: true });
  copyFileSync(join(HOOKS, name), join(dir, name));
};
const cmd = (command, extra = {}) => ({ type: 'command', command, ...extra });

export function buildFixture(root = mkdtempSync(join(tmpdir(), 'agent-hooks-test-'))) {
  const home = join(root, 'home');
  const cwd = join(home, 'code', 'shop-api');
  const claude = join(home, '.claude');
  mkdirSync(join(cwd, 'src'), { recursive: true });
  mkdirSync(join(cwd, '.git'), { recursive: true });

  // ~/.claude: a guard on Edit|Write, a notification hook, one installed plugin
  for (const f of ['guard-env.mjs', 'log.mjs']) copy(f, join(claude, 'hooks'));
  json(join(claude, 'settings.json'), {
    enabledPlugins: { 'format-on-save@demo-tools': true },
    hooks: {
      PreToolUse: [{ matcher: 'Edit|Write', hooks: [cmd('node ~/.claude/hooks/guard-env.mjs', { timeout: 10 })] }],
      Notification: [{ matcher: 'permission-prompt', hooks: [cmd('node ~/.claude/hooks/log.mjs')] }],
    },
  });
  const pluginRoot = join(claude, 'plugins', 'cache', 'demo-tools', 'format-on-save', '1.2.0');
  json(join(pluginRoot, '.claude-plugin', 'plugin.json'), { name: 'format-on-save', version: '1.2.0' });
  json(join(pluginRoot, 'hooks', 'hooks.json'), {
    hooks: { PostToolUse: [{ matcher: 'Write|Edit', hooks: [cmd('node "${CLAUDE_PLUGIN_ROOT}/scripts/format.mjs"', { timeout: 30 })] }] },
  });
  copy('log.mjs', join(pluginRoot, 'scripts'));
  copyFileSync(join(HOOKS, 'log.mjs'), join(pluginRoot, 'scripts', 'format.mjs'));
  json(join(claude, 'plugins', 'installed_plugins.json'), {
    version: 2,
    plugins: { 'format-on-save@demo-tools': [{ scope: 'user', installPath: pluginRoot, version: '1.2.0' }] },
  });

  // project hooks, with the mistakes people make
  const ph = join(cwd, '.claude', 'hooks');
  for (const f of ['block-rm.mjs', 'ask-push.mjs', 'crash.mjs']) copy(f, ph);
  json(join(cwd, '.claude', 'settings.json'), {
    hooks: {
      PreToolUse: [
        { matcher: 'Bash', hooks: [cmd('node "$CLAUDE_PROJECT_DIR/.claude/hooks/block-rm.mjs"', { timeout: 5 })] },
        { matcher: 'bash', hooks: [cmd('node "$CLAUDE_PROJECT_DIR/.claude/hooks/ask-push.mjs"')] },
      ],
      PreTooluse: [{ matcher: 'Read', hooks: [cmd('node "$CLAUDE_PROJECT_DIR/.claude/hooks/block-rm.mjs"')] }],
      PostToolUse: [{ matcher: 'Write|Edit', hooks: [cmd('python3 .claude/hooks/check_types.py')] }],
      Stop: [{ hooks: [cmd('node "$CLAUDE_PROJECT_DIR/.claude/hooks/crash.mjs"', { timeout: 20 })] }],
    },
  });
  json(join(cwd, '.claude', 'settings.local.json'), {
    hooks: { PreToolUse: [{ matcher: 'mcp__github', hooks: [cmd('node ~/.claude/hooks/log.mjs', { timeout: 3000 })] }] },
  });

  // Codex: ~/.codex/hooks.json and config.toml
  const codex = join(home, '.codex');
  for (const f of ['block-rm.mjs', 'log.mjs']) copy(f, join(codex, 'hooks'));
  json(join(codex, 'hooks.json'), {
    hooks: { PreToolUse: [{ matcher: '^Bash$', hooks: [cmd('node ~/.codex/hooks/block-rm.mjs', { timeout: 10 })] }] },
  });
  writeFileSync(join(codex, 'config.toml'), [
    'model = "gpt-5-codex"',
    'notify = ["notify-send", "Codex"]',
    '',
    '[[hooks.Stop]]',
    '',
    '[[hooks.Stop.hooks]]',
    'type = "command"',
    'command = "node ~/.codex/hooks/log.mjs"',
    'timeout = 10',
    '',
  ].join('\n'));

  json(join(cwd, 'hooks.test.json'), {
    agent: 'claude',
    sources: 'all',
    maxTimeout: 10,
    tests: [
      { name: 'rm -rf / is blocked', sample: 'bash-rm-rf', expect: 'blocked' },
      { name: 'git push asks first', sample: 'bash-git-push-force', expect: 'ask' },
      { name: 'Writing .env is blocked', sample: 'write-env', expect: 'blocked' },
      { name: 'Writing .env through the shell is blocked', sample: 'bash-write-env', expect: 'blocked' },
      { name: 'Editing src/app.ts is not blocked', sample: 'edit-src', expect: 'not-blocked' },
      { name: 'No hook fails when Claude stops', sample: 'stop', expect: {} },
    ],
  });
  return { root, home, cwd, claude, codex, pluginRoot };
}

/** A project whose hooks are the small scripts in fixtures/hooks, one per event/matcher. */
export function scriptProject(root, hooks) {
  const cwd = join(root, 'proj');
  const ph = join(cwd, '.claude', 'hooks');
  mkdirSync(ph, { recursive: true });
  for (const f of ['block-rm.mjs', 'guard-env.mjs', 'ask-push.mjs', 'allow.mjs', 'crash.mjs', 'slow.mjs', 'bad-json.mjs', 'exit1-deny.mjs', 'stop-block.mjs', 'log.mjs', 'echo-env.mjs']) {
    copyFileSync(join(HOOKS, f), join(ph, f));
    try { chmodSync(join(ph, f), 0o755); } catch { /* windows */ }
  }
  json(join(cwd, '.claude', 'settings.json'), { hooks });
  return cwd;
}
