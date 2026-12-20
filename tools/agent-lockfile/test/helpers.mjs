import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../dist/main.js';
import { buildFixture } from '../scripts/fixture.mjs';

export const NOW = new Date('2026-12-18T12:00:00Z');

/** Runs the CLI in-process against a fixture. Returns { code, out, err }. */
export async function cli(fx, args, extra = {}) {
  let out = '';
  let err = '';
  const io = {
    env: { HOME: fx.home, ...(extra.env ?? {}) },
    out: s => { out += s + '\n'; },
    err: s => { err += s + '\n'; },
    now: extra.now ?? NOW,
    fetch: extra.fetch,
    stdin: extra.stdin ? () => extra.stdin : undefined,
    clock: extra.clock,
    isTTY: extra.isTTY,
  };
  const code = await run([...args, '--home', fx.home, '--cwd', fx.proj, '--no-color', '--cache-dir', join(fx.root, 'cache')], io);
  return { code, out, err };
}

export function fixture() {
  const fx = buildFixture();
  process.on('exit', () => rmSync(fx.root, { recursive: true, force: true }));
  return fx;
}

export function tempDir() {
  const d = mkdtempSync(join(tmpdir(), 'agent-lockfile-t-'));
  process.on('exit', () => rmSync(d, { recursive: true, force: true }));
  return d;
}

/** A fake fetch that answers from a map of URL -> JSON (404 for anything else) and records calls. */
export function fakeFetch(routes) {
  const calls = [];
  const f = async url => {
    calls.push(url);
    if (url in routes) return { ok: true, status: 200, json: async () => routes[url] };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  f.calls = calls;
  return f;
}
