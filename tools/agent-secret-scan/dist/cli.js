#!/usr/bin/env node
import { main } from './main.js';
main(process.argv.slice(2)).then(code => { process.exitCode = code; }, err => {
    process.stderr.write(`agent-secret-scan: ${err?.message ?? err}\n`);
    process.exitCode = 2;
});
