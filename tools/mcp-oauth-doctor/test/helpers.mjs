// Test helpers: run the CLI asynchronously (the fake servers live in this process, so a
// synchronous spawn would block them) and collect checks from JSON output.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');

export function run(args, env = {}) {
  return new Promise(resolve => {
    const p = spawn(process.execPath, [cli, ...args], { env: { ...process.env, NO_COLOR: '1', CLAUDE_CONFIG_DIR: '', MCP_REMOTE_CONFIG_DIR: '', XDG_CONFIG_HOME: '', ...env } });
    let stdout = '';
    let stderr = '';
    p.stdout.on('data', d => (stdout += d));
    p.stderr.on('data', d => (stderr += d));
    p.on('close', code => {
      let json;
      try { json = JSON.parse(stdout); } catch { /* human output */ }
      resolve({ code, stdout, stderr, json });
    });
  });
}

export function checks(report, step) {
  return report.steps.filter(s => step === undefined || s.n === step).flatMap(s => s.checks);
}

export function find(report, step, status, re) {
  return checks(report, step).find(c => c.status === status && re.test(c.title));
}
