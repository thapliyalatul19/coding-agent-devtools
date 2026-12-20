#!/usr/bin/env node
import {
  main
} from "./chunk-5Q6WT736.js";
import "./chunk-TYEBVFYF.js";
import "./chunk-FRQHNZPJ.js";
import "./chunk-YLMLG57X.js";
import "./chunk-PVFNZYWP.js";
import "./chunk-GKDAEDM5.js";
import "./chunk-ZWS3H3M5.js";
import "./chunk-QAH254GK.js";
import "./chunk-4QJIF4C7.js";
import "./chunk-GLARKLOL.js";
import "./chunk-EYEKMRHZ.js";
import "./chunk-SC5RDWJ3.js";
import "./chunk-VZ2SNUID.js";
import "./chunk-SSGDEVJO.js";
import "./chunk-YRWLUCDT.js";

// src/cli.ts
main(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
}, (err) => {
  process.stderr.write(`agent-diff-review: ${err instanceof Error ? err.message : String(err)}
`);
  process.exitCode = 2;
});
