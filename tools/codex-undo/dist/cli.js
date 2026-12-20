#!/usr/bin/env node
import { main } from './main.js';
main(process.argv.slice(2)).then(code => { process.exitCode = code; }, err => {
    process.stderr.write(`codex-undo: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 2;
});
