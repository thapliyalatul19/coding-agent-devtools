// Builds a throwaway home folder and project with settings files and a Claude Code transcript,
// for the demo and the tests. Claude Code keys transcript folders by absolute project path,
// so the fixture has to be generated at run time.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function folderName(cwd) {
  return cwd.replace(/[^A-Za-z0-9]/g, '-');
}

export function buildFixture(root = mkdtempSync(join(tmpdir(), 'permission-rules-debugger-'))) {
  const home = join(root, 'home');
  const cwd = join(home, 'code', 'shop-api');
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(cwd, '.claude'), { recursive: true });
  mkdirSync(join(cwd, 'src'), { recursive: true });

  writeFileSync(join(home, '.claude', 'settings.json'), JSON.stringify({
    permissions: {
      allow: ['Bash(git status)', 'Bash(git diff *)', 'Write(src/**)', 'mcp__github(list_issues)'],
      deny: ['Bash(git push --force *)'],
    },
  }, null, 2));
  writeFileSync(join(cwd, '.claude', 'settings.json'), JSON.stringify({
    permissions: {
      allow: ['Bash(npm run lint)', 'Bash(npx:*)', 'Bash(npm install && npm test)'],
      ask: ['Bash(git push *)'],
    },
  }, null, 2));

  const calls = [];
  const add = (name, input, result = 'ok', isError = false) => calls.push({ name, input, result, isError });
  for (let i = 0; i < 14; i++) add('Bash', { command: i % 3 === 0 ? 'npm test -- --coverage' : 'npm test' });
  for (let i = 0; i < 9; i++) add('Bash', { command: `npm run build && npm test` });
  for (let i = 0; i < 6; i++) add('Bash', { command: 'npx tsc --noEmit' });
  for (let i = 0; i < 7; i++) add('Edit', { file_path: join(cwd, 'src', `orders${i % 3}.ts`), old_string: 'a', new_string: 'b' });
  for (let i = 0; i < 4; i++) add('Write', { file_path: join(cwd, 'test', `orders${i}.test.ts`), content: 'x' });
  for (let i = 0; i < 5; i++) add('Bash', { command: 'git add -A && git commit -m "wip"' });
  for (let i = 0; i < 3; i++) add('Bash', { command: 'rm -rf dist coverage' }, "The user doesn't want to proceed with this tool use. The tool use was rejected.", true);
  add('Bash', { command: 'curl -s https://api.example.com/health' });
  add('Bash', { command: 'git push origin feature/orders' }, "The user doesn't want to proceed with this tool use. The tool use was rejected.", true);
  for (let i = 0; i < 4; i++) add('WebFetch', { url: 'https://docs.stripe.com/api/charges', prompt: 'x' });
  for (let i = 0; i < 5; i++) add('mcp__github__list_issues', { repo: 'shop-api' });
  add('mcp__github__create_issue', { title: 'x' });
  add('Read', { file_path: join(home, 'notes', 'api-keys.md') });
  for (let i = 0; i < 12; i++) add('Read', { file_path: join(cwd, 'src', 'orders.ts') });
  for (let i = 0; i < 6; i++) add('Bash', { command: 'ls src && cat package.json | head -20' });
  add('Bash', { command: 'git status' });
  add('Bash', { command: 'git push --force origin main' }, 'Permission to use Bash with command git push --force origin main has been denied.', true);

  const dir = join(home, '.claude', 'projects', folderName(cwd));
  mkdirSync(dir, { recursive: true });
  const session = '7f3c9a2e-1b4d-4c8e-9a51-2d0f6e8b4c11';
  const now = Date.now();
  const lines = [];
  lines.push({ type: 'user', uuid: 'u0', permissionMode: 'default', sessionId: session, cwd, timestamp: new Date(now - 3600_000).toISOString(), message: { role: 'user', content: 'add pagination to the orders endpoint and keep tests green' } });
  calls.forEach((c, i) => {
    const ts = new Date(now - 3600_000 + i * 20_000).toISOString();
    const id = `toolu_${String(i).padStart(4, '0')}`;
    lines.push({ type: 'assistant', uuid: `a${i}`, sessionId: session, cwd, timestamp: ts, message: { role: 'assistant', content: [{ type: 'text', text: 'Working on it.' }, { type: 'tool_use', id, name: c.name, input: c.input }] } });
    lines.push({ type: 'user', uuid: `r${i}`, sessionId: session, cwd, timestamp: ts, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: c.result, is_error: c.isError }] } });
  });
  writeFileSync(join(dir, `${session}.jsonl`), lines.map(l => JSON.stringify(l)).join('\n') + '\n{not json\n');
  return { root, home, cwd, calls: calls.length };
}
