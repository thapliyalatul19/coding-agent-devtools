#!/usr/bin/env node
import { processIO, run } from './main.js';

run(process.argv.slice(2), processIO()).then(
  code => { process.exitCode = code; },
  err => { process.stderr.write(`agent-lockfile: ${err?.stack ?? err}\n`); process.exitCode = 2; },
);
