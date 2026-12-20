import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,readdirSync,rmSync,existsSync,utimesSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import * as zlib from 'node:zlib';
import {parseArgs,runScan} from '../dist/main.js';
import {ScanCache,clearScanCache} from '../dist/cache.js';
import {Scanner} from '../dist/scan.js';
import {redactFile} from '../dist/redact.js';
import {fakeSecrets} from '../scripts/fixture.mjs';

const env={CLAUDE_CONFIG_DIR:'',CODEX_HOME:'',APPDATA:''};
const temp=()=>mkdtempSync(join(tmpdir(),'secret-hardening-'));
const source=path=>({path,agent:'other',label:'Synthetic',format:'jsonl',scope:'project',transcript:true});
const options=(root,extra=[])=>parseArgs(['--home',root,'--cwd',root,'--no-home',...extra],env,false);

test('cache reuses only unchanged clear files, rescans findings, invalidates updates and stores no content',async()=>{
 const root=temp();try{
  const file=join(root,'synthetic.jsonl'), cache=join(root,'cache');
  writeFileSync(file,JSON.stringify({message:'UNIQUE_PRIVATE_TEXT_SENTINEL',count:1})+'\n');
  const opt=options(root,['--include',file,'--cache-dir',cache]);
  const cold=await runScan(opt,env), warm=await runScan(opt,env);
  assert.equal(cold.scanner.stats.cacheHits??0,0);assert.equal(warm.scanner.stats.cacheHits,1);
  assert.equal(warm.scanner.stats.lines,1);assert.equal(warm.findings.length,0);
  assert.ok(!readFileSync(join(cache,'agent-secret-scan-v1.json'),'utf8').includes('UNIQUE_PRIVATE_TEXT_SENTINEL'));
  const secret=fakeSecrets().githubToken;
  writeFileSync(file,JSON.stringify({message:secret})+'\n');
  const changed=await runScan(opt,env), again=await runScan(opt,env);
  assert.equal(changed.findings.length,1);assert.equal(again.findings.length,1);assert.equal(again.scanner.stats.cacheHits??0,0);
  const saved=readFileSync(join(cache,'agent-secret-scan-v1.json'),'utf8'); assert.ok(!saved.includes(secret)); assert.ok(!saved.includes(secret.slice(0,8)));
  assert.equal(clearScanCache(cache),1);assert.equal(clearScanCache(cache),0);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('cache rejects stale schema, changed-during-scan stamps and preserves unrelated files',()=>{
 const root=temp();try{
  const file=join(root,'file.jsonl'),dir=join(root,'cache');mkdirSync(dir);writeFileSync(file,'{}\n');
  writeFileSync(join(dir,'agent-secret-scan-v1.json'),'{"schema":99,"version":"0.1.0","entries":{}}');
  const cache=new ScanCache(dir),src=source(file),stamp=cache.stamp(src);
  writeFileSync(file,'{"changed":true}\n');cache.set(src,1,true,undefined,stamp);assert.equal(cache.get(src),undefined);
  cache.set(src,1,true,undefined,cache.stamp(src));cache.save();assert.equal(new ScanCache(dir).get(src).lines,1);
  writeFileSync(join(dir,'keep.txt'),'keep');clearScanCache(dir);assert.equal(readFileSync(join(dir,'keep.txt'),'utf8'),'keep');
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('default and no-cache scans remain read-only and redaction bypasses cached clears',async()=>{
 const root=temp();try{
  const file=join(root,'input.jsonl'), cache=join(root,'cache');writeFileSync(file,'{}\n');
  const before=readdirSync(root);await runScan(options(root,['--include',file]),env);assert.deepEqual(readdirSync(root),before);
  await runScan(options(root,['--include',file,'--cache-dir',cache,'--no-cache']),env);assert.equal(existsSync(cache),false);
  const redact=options(root,['redact','--include',file,'--cache-dir',cache]);await runScan(redact,env);assert.equal(existsSync(cache),false);
  assert.equal(parseArgs(['--json'],env,true).progress,false);assert.equal(parseArgs(['--sarif'],env,true).progress,false);assert.equal(parseArgs([],env,false).progress,false);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('settings are scanned before transcripts and progress starts before the first file',async()=>{
 const root=temp();try{
  const transcript=join(root,'input.jsonl'), config=join(root,'config.json');writeFileSync(transcript,'{}\n');writeFileSync(config,'{}');
  const seen=[];await runScan(options(root,['--include',transcript,'--include',config]),env,(done,total,s)=>seen.push({done,total,path:s?.path}));
  assert.deepEqual(seen[0],{done:0,total:2,path:undefined});assert.equal(seen[1].path,config);assert.equal(seen[2].path,transcript);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('streaming zstd preserves findings and malformed streams become a visible skip',{skip:typeof zlib.zstdCompressSync!=='function'},async()=>{
 const root=temp();try{
  const file=join(root,'input.jsonl.zst'), secret=fakeSecrets().githubToken;
  writeFileSync(file,zlib.zstdCompressSync(Buffer.from(JSON.stringify({message:'多字 '+secret})+'\n')));
  const scanner=new Scanner();await scanner.scanSource({...source(file),compressed:true});assert.equal(scanner.findings.length,1);assert.equal(scanner.findings[0].value,secret);assert.equal(scanner.stats.skipped.length,0);
  writeFileSync(file,Buffer.from('invalid compressed stream'));const bad=new Scanner();await bad.scanSource({...source(file),compressed:true});assert.equal(bad.stats.skipped.length,1);
 }finally{rmSync(root,{recursive:true,force:true});}
});

const keys=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(keys):Object.fromEntries(Object.keys(v).sort().map(k=>[k,keys(v[k])])):typeof v;
test('Claude and Codex redaction preserves JSON keys, line counts, backups and second-run bytes',async()=>{
 const root=temp();try{
  const secret=fakeSecrets().githubToken;
  for(const agent of ['claude','codex']){
   const file=join(root,agent+'.jsonl');
   const rows=[{type:agent==='claude'?'user':'session_meta',payload:{cwd:'synthetic',count:1}},JSON.parse('{"type":"message","__proto__":{"retained":true},"payload":{}}')];
   rows[1].payload={text:secret,untouched:'keep',nested:[true,17,null]};const text=rows.map(JSON.stringify).join('\n');writeFileSync(file,text);
   const dry=await redactFile(file,'jsonl',[[secret,'github-token']],{dryRun:true,backup:true,force:true});assert.equal(dry.written,false);assert.equal(readFileSync(file,'utf8'),text);assert.equal(existsSync(file+'.bak'),false);
   const changed=await redactFile(file,'jsonl',[[secret,'github-token']],{dryRun:false,backup:true,force:true});assert.equal(changed.written,true);assert.equal(readFileSync(file+'.bak','utf8'),text);
   const after=readFileSync(file,'utf8'), parsed=after.split('\n').map(JSON.parse);assert.equal(parsed.length,rows.length);assert.deepEqual(parsed.map(keys),rows.map(keys));assert.equal(parsed[1].payload.untouched,'keep');assert.ok(!after.includes(secret));
   const second=await redactFile(file,'jsonl',[[secret,'github-token']],{dryRun:false,backup:true,force:true});assert.equal(second.written,false);assert.equal(readFileSync(file,'utf8'),after);assert.equal(existsSync(file+'.bak.1'),false);
  }
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('CLI scan/redact/rescan handles short and full Unicode JSON escapes',()=>{
 const root=temp();try{
  const secret=fakeSecrets().githubToken;
  const escaped=[...secret].map(ch=>`\\u${ch.charCodeAt(0).toString(16).padStart(4,'0')}`).join('');
  const short=JSON.stringify({nested:{text:secret}}).replace(secret[0],`\\u${secret.charCodeAt(0).toString(16).padStart(4,'0')}`);
  const full=JSON.stringify({nested:{text:secret}}).replace(secret,escaped);
  const file=join(root,'escaped.jsonl'),original=`${short}\n${full}`;writeFileSync(file,original);
  const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
  const childEnv={...process.env,...env,TEMP:root,TMP:root};
  const run=cmd=>spawnSync(process.execPath,[cli,cmd,'--include',file,'--home',root,'--cwd',root,'--no-home','--force','--json'],{encoding:'utf8',env:childEnv});
  const scan=run('scan');assert.equal(scan.status,1,scan.stderr);assert.equal(JSON.parse(scan.stdout).summary.secrets,1);
  const redacted=run('redact');assert.equal(redacted.status,0,redacted.stderr);assert.equal(JSON.parse(redacted.stdout).changes[0].replacements,2);
  const after=readFileSync(file,'utf8');assert.equal(after.split('\n').length,2);assert.ok(!after.includes(secret));assert.ok(existsSync(file+'.bak'));after.split('\n').forEach(JSON.parse);
  const rescan=run('scan');assert.equal(rescan.status,0,rescan.stderr);assert.equal(JSON.parse(rescan.stdout).summary.secrets,0);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('nested JSON strings with Unicode-escaped tokens redact without changing their types',()=>{
 const root=temp();try{
  const secret=fakeSecrets().githubToken;
  const escaped=[...secret].map(ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0')).join('');
  const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
  for(const depth of [1,2]){
   let payload='{"text":"'+escaped+'","keep":1}';
   if(depth===2) payload=JSON.stringify({inner:payload,keep:true});
   const file=join(root,`nested-${depth}.jsonl`),original=JSON.stringify({payload,untouched:['x',1,null]})+'\n'+JSON.stringify({keep:'plain'});
   writeFileSync(file,original);
   const run=(cmd,...extra)=>spawnSync(process.execPath,[cli,cmd,'--include',file,'--home',root,'--cwd',root,'--no-home','--force','--json',...extra],{encoding:'utf8',env:{...process.env,...env,TEMP:root,TMP:root}});
   const scan=run('scan');assert.equal(scan.status,1,scan.stderr);
   const dry=run('redact','--dry-run');assert.equal(dry.status,0,dry.stderr);assert.equal(readFileSync(file,'utf8'),original);assert.equal(existsSync(file+'.bak'),false);
   const red=run('redact');assert.equal(red.status,0,red.stderr);assert.equal(JSON.parse(red.stdout).changes[0].written,true);
   const rescan=run('scan');assert.equal(rescan.status,0,rescan.stderr);assert.equal(JSON.parse(rescan.stdout).summary.secrets,0);
   const after=readFileSync(file,'utf8'),rows=after.split('\n').map(JSON.parse);assert.equal(rows.length,2);assert.equal(typeof rows[0].payload,'string');assert.deepEqual(rows[0].untouched,['x',1,null]);assert.deepEqual(rows[1],{keep:'plain'});
   let inner=JSON.parse(rows[0].payload);if(depth===2){assert.equal(typeof inner.inner,'string');assert.equal(inner.keep,true);inner=JSON.parse(inner.inner);}assert.equal(inner.keep,1);assert.match(inner.text,/^\[REDACTED:/);
   assert.equal(readFileSync(file+'.bak','utf8'),original);
   const second=run('redact');assert.equal(second.status,0,second.stderr);assert.equal(readFileSync(file,'utf8'),after);assert.equal(existsSync(file+'.bak.1'),false);
  }
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('CLI --home bounds implicit roots but keeps an explicit outside --include',()=>{
 const root=temp();try{
  const secret=fakeSecrets().githubToken;
  const home=join(root,'home-a'),cwd=join(root,'project'),external=join(root,'home-b');
  mkdirSync(join(home,'.claude'),{recursive:true});mkdirSync(join(home,'.codex'),{recursive:true});mkdirSync(join(cwd),{recursive:true});
  mkdirSync(join(external,'claude'),{recursive:true});mkdirSync(join(external,'codex'),{recursive:true});mkdirSync(join(external,'appdata','Claude'),{recursive:true});
  writeFileSync(join(home,'.claude','settings.json'),JSON.stringify({env:{GITHUB_TOKEN:secret}}));
  writeFileSync(join(home,'.codex','config.toml'),`api_key = "${secret}"`);
  writeFileSync(join(external,'claude','settings.json'),JSON.stringify({env:{GITHUB_TOKEN:secret}}));
  writeFileSync(join(external,'codex','config.toml'),`api_key = "${secret}"`);
  writeFileSync(join(external,'appdata','Claude','claude_desktop_config.json'),JSON.stringify({mcpServers:{x:{env:{GITHUB_TOKEN:secret}}}}));
  const included=join(external,'included.jsonl');writeFileSync(included,JSON.stringify({token:secret})+'\n');
  const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
  const childEnv={...process.env,...env,CLAUDE_CONFIG_DIR:join(external,'claude'),CODEX_HOME:join(external,'codex'),APPDATA:join(external,'appdata'),TEMP:root,TMP:root};
  const result=spawnSync(process.execPath,[cli,'scan','--home',home,'--cwd',cwd,'--include',included,'--json'],{encoding:'utf8',env:childEnv});
  assert.equal(result.status,1,result.stderr);const out=JSON.parse(result.stdout);assert.equal(out.scanned.files,3);
  const paths=out.findings.map(f=>f.path);assert.ok(paths.some(p=>p===join(home,'.claude','settings.json')));assert.ok(paths.some(p=>p===join(home,'.codex','config.toml')));assert.ok(paths.some(p=>p===included));
  assert.ok(paths.every(p=>p.startsWith(home) || p===included));assert.ok(!paths.some(p=>p.startsWith(external) && p!==included));
 }finally{rmSync(root,{recursive:true,force:true});}
});

test('redact retries a transient EPERM rename and leaves the original intact when it never succeeds',async()=>{
 const root=temp();try{
  const secret=fakeSecrets().githubToken;
  const body=JSON.stringify({message:secret})+'\n';
  const seen=[], eperm=()=>Object.assign(new Error('EPERM: operation not permitted, rename'),{code:'EPERM'});
  // realWait: the success case renames the real file, and Windows (antivirus, indexer) can hold a just-written file for a few ms,
  // so that case waits for real between tries, as the product does; the failure cases stay instant.
  const opts=(rename,realWait)=>({dryRun:false,backup:false,force:true,rename,sleep:ms=>{seen.push(ms);if(realWait)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms);}});
  // fails EPERM 3 times, then succeeds
  const a=join(root,'a.jsonl');writeFileSync(a,body);let calls=0;
  const okRename=(from,to)=>{if(++calls<=3)throw eperm();renameSync(from,to);};
  const ch=await redactFile(a,'jsonl',[[secret,'github-token']],opts(okRename,true));
  assert.equal(ch.written,true);assert.ok(calls>=4&&calls<=10,'calls '+calls);assert.ok(seen.length===calls-1&&seen.every(ms=>ms>0));
  assert.ok(!readFileSync(a,'utf8').includes(secret));assert.ok(!existsSync(a+'.agent-secret-scan.tmp'));
  // fails every time: original byte-identical, temp removed, error surfaces
  const b=join(root,'b.jsonl');writeFileSync(b,body);let n=0;
  await assert.rejects(redactFile(b,'jsonl',[[secret,'github-token']],opts(()=>{n++;throw eperm();})),/EPERM/);
  assert.equal(n,10);assert.equal(readFileSync(b,'utf8'),body);assert.ok(!existsSync(b+'.agent-secret-scan.tmp'));
  // a non-transient error is not retried
  const c=join(root,'c.jsonl');writeFileSync(c,body);let m=0;
  await assert.rejects(redactFile(c,'jsonl',[[secret,'github-token']],opts(()=>{m++;throw Object.assign(new Error('ENOSPC'),{code:'ENOSPC'});})),/ENOSPC/);
  assert.equal(m,1);assert.equal(readFileSync(c,'utf8'),body);assert.ok(!existsSync(c+'.agent-secret-scan.tmp'));
 }finally{rmSync(root,{recursive:true,force:true});}
});
