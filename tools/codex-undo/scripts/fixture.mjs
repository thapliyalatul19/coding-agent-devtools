// Builds a throwaway sample project (and an empty snapshot store) in a temp folder.
// Used by the tests and the demo; everything is fake and deleted afterwards.
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function write(root, rel, content, mode) {
  const p = join(root, ...rel.split('/'));
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, content);
  if (mode !== undefined && process.platform !== 'win32') chmodSync(p, mode);
  return p;
}

export function buildFixture() {
  const base = mkdtempSync(join(tmpdir(), 'codex-undo-fx-'));
  const project = join(base, 'shop-app');
  const store = join(base, 'store');
  mkdirSync(project, { recursive: true });
  write(project, '.gitignore', '# build output\nnode_modules/\ndist/\n*.log\n!keep.log\n.env\n');
  write(project, 'README.md', '# Shop app\n\nA tiny sample project.\n');
  write(project, 'package.json', JSON.stringify({ name: 'shop-app', version: '1.0.0', scripts: { test: 'node --test' } }, null, 2) + '\n');
  write(project, 'src/cart.js', [
    'export function total(items) {',
    '  let sum = 0;',
    '  for (const item of items) sum += item.price * item.qty;',
    '  return sum;',
    '}',
    '',
    'export function count(items) {',
    '  return items.length;',
    '}',
    '',
  ].join('\n'));
  write(project, 'src/checkout.js', "import { total } from './cart.js';\n\nexport const checkout = items => ({ amount: total(items) });\n");
  write(project, 'scripts/deploy.sh', '#!/bin/sh\necho "deploying"\n', 0o755);
  write(project, 'assets/logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4]));
  write(project, 'debug.log', 'ignored log\n');
  write(project, 'keep.log', 'kept log\n');
  write(project, '.env', 'SHOP_DB_URL=postgres://localhost/shop\n');
  write(project, 'dist/bundle.js', 'console.log("built")\n');
  write(project, 'node_modules/left-pad/index.js', 'module.exports = s => s;\n');
  return { base, project, store, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}
