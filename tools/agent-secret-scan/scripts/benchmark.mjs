// Synthetic only. Usage: node scripts/benchmark.mjs <new-output-directory> [files] [bytes-per-file]
import {mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {parseArgs,runScan} from '../dist/main.js';
const root=process.argv[2]&&resolve(process.argv[2]);
const count=Number(process.argv[3]??2000), size=Number(process.argv[4]??102400);
if(!root||existsSync(root)||!Number.isInteger(count)||count<1||count>2000||!Number.isInteger(size)||size<100||size>1048576) throw new Error('Use a new directory, 1..2000 files and 100..1048576 bytes per file.');
mkdirSync(root,{recursive:true});const inputs=join(root,'inputs');mkdirSync(inputs);
const prefix='{"type":"message","content":"', suffix='"}\n';
const text=prefix+'ordinary text '.repeat(Math.ceil(size/14)).slice(0,size-prefix.length-suffix.length)+suffix;
const files=Array.from({length:count},(_,i)=>join(inputs,`synthetic-${i}.jsonl`));
for(const file of files)writeFileSync(file,text);
const env={CLAUDE_CONFIG_DIR:'',CODEX_HOME:'',APPDATA:''};
const options=parseArgs(['--home',root,'--cwd',root,'--no-home','--cache-dir',join(root,'cache'),...files.flatMap(f=>['--include',f])],env,false);
const rows=[];
for(const mode of ['cold','warm']){
 const start=performance.now(),result=await runScan(options,env);
 rows.push({mode,seconds:(performance.now()-start)/1000,files:result.scanner.stats.files,bytes:result.scanner.stats.bytes,findings:result.findings.length,skipped:result.scanner.stats.skipped.length,cacheHits:result.scanner.stats.cacheHits??0});
}
const report={node:process.version,platform:process.platform,synthetic:true,generatedFiles:count,generatedBytes:count*Buffer.byteLength(text),rows};
writeFileSync(join(root,'benchmark.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
