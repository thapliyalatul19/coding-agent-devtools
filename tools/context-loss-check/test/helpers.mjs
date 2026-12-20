import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const cli = join(root, 'dist', 'cli.js');
export const fixtureHome = join(root, 'fixtures', 'home');
export const mainSession = join(fixtureHome, '.claude', 'projects', '-home-dev-shop-api', '7c1e4b52-9a0d-4f3e-8b21-5d6a0c9e1f42.jsonl');
export const weird = join(root, 'fixtures', 'edge', 'weird-shapes.jsonl');
export const none = join(root, 'fixtures', 'edge', 'no-compaction.jsonl');
