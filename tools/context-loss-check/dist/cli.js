#!/usr/bin/env node
// context-loss-check CLI entry point.
import { main } from './main.js';
main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
}, (err) => {
    process.stderr.write(`context-loss-check: ${err?.message ?? err}\n`);
    process.exitCode = 2;
});
