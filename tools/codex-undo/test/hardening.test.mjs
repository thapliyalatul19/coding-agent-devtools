import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,writeFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {buildFixture,write} from '../scripts/fixture.mjs';
import {detectAgent} from '../dist/hook.js';
import {Store} from '../dist/store.js';
import {takeSnapshot} from '../dist/snapshot.js';
import {enforceRetention} from '../dist/prune.js';

const snap=(fx,store,kind='manual')=>store.withLock(()=>takeSnapshot(fx.project,store,{source:'manual',kind,force:true}));
const cli=(fx,...args)=>spawnSync(process.execPath,['dist/cli.js',...args,'--cwd',fx.project,'--store',fx.store,'--no-color'],{encoding:'utf8',env:{...process.env,CODEX_UNDO_HOME:fx.store,CODEX_HOME:join(fx.base,'synthetic-codex')}});

test('auto agent provenance uses evidence and never guesses an ambiguous hook',()=>{
 assert.equal(detectAgent('auto',{tool_name:'PowerShell',transcript_path:'C:\\synthetic\\.claude\\projects\\p\\s.jsonl'},{}),'claude-code');
 assert.equal(detectAgent('auto',{tool_name:'Bash'},{}),'unknown');
 assert.equal(detectAgent('auto',{tool_name:'apply_patch'},{}),'codex');
 assert.equal(detectAgent('codex',{prompt_id:'x',transcript_path:'/synthetic/.claude/projects/x'},{}),'codex');
});

test('automatic count retention preserves newest and last redo safety content',()=>{
 const fx=buildFixture();try{
  const store=new Store(fx.project,fx.store), ids=[];
  for(let i=0;i<5;i++){write(fx.project,'version.txt',String(i));ids.push(snap(fx,store).id);}
  store.withLock(()=>store.addTurn({time:new Date().toISOString(),source:'codex-undo',restore:true,target:ids[0],snap:ids[2],label:'synthetic restore'}));
  const result=enforceRetention(store,{keep:2});
  assert.equal(result.withinBudget,true);assert.deepEqual(store.readIndex().map(e=>e.id),[ids[2],ids[4]]);
  assert.equal(store.getBlob(store.readManifest(ids[2]).files['version.txt'].h).toString(),'2');
  assert.equal(store.getBlob(store.readManifest(ids[4]).files['version.txt'].h).toString(),'4');
 }finally{fx.cleanup();}
});

test('byte retention frees unreferenced blobs and explicitly reports protected overflow',()=>{
 const fx=buildFixture();try{
  const store=new Store(fx.project,fx.store);
  for(let i=0;i<3;i++){write(fx.project,'random.bin',randomBytes(64000));snap(fx,store);}
  const last=store.readIndex().at(-1).id,before=store.diskUsage().bytes;
  const result=enforceRetention(store,{maxBytes:before-32000});
  assert.ok(result.removed.length>0);assert.equal(result.withinBudget,true);assert.ok(result.bytes<before);assert.ok(store.hasManifest(last));
  const tiny=enforceRetention(store,{maxBytes:1});assert.equal(tiny.withinBudget,false);assert.ok(store.hasManifest(last));
  assert.ok(store.getBlob(store.readManifest(last).files['random.bin'].h).length===64000);
 }finally{fx.cleanup();}
});

test('byte retention accounts for metadata rewritten with the oldest snapshot',()=>{
 const fx=buildFixture();try{
  const store=new Store(fx.project,fx.store),ids=[];
  for(let i=0;i<3;i++){write(fx.project,'version.txt',`synthetic version ${i}`);ids.push(snap(fx,store).id);}
  store.addNote({snap:ids[0],time:'2026-12-18',label:'synthetic '.repeat(12000)});
  const before=store.diskUsage().bytes;
  const afterOldest=store.projectedDiskUsage(new Set([ids[0]])).bytes;
  const oldest=store.readManifest(ids[0]);
  const live=new Set(ids.slice(1).flatMap(id=>Object.values(store.readManifest(id).files).map(file=>file.h)));
  let freedBlobs=0;
  for(const hash of new Set(Object.values(oldest.files).map(file=>file.h))) if(!live.has(hash)) freedBlobs+=statSync(store.blobPath(hash)).size;
  const legacyAfterOldest=before-statSync(store.manifestPath(ids[0])).size-freedBlobs;
  assert.ok(legacyAfterOldest>afterOldest);
  const budget=afterOldest+Math.floor((legacyAfterOldest-afterOldest)/2);
  const result=enforceRetention(store,{keep:3,maxBytes:budget});
  assert.deepEqual(result.removed,[ids[0]]);
  assert.deepEqual(store.readIndex().map(entry=>entry.id),ids.slice(1));
  assert.equal(result.bytes,store.diskUsage().bytes);
  assert.ok(result.bytes<=budget);
 }finally{fx.cleanup();}
});

test('manual CLI snapshots prune automatically and invalid budgets write nothing',()=>{
 const fx=buildFixture();try{
  const invalid=cli(fx,'snapshot','--max-store-mb','0');assert.equal(invalid.status,2);assert.equal(existsSync(fx.store),false);
  for(let i=0;i<3;i++){write(fx.project,'version.txt',String(i));const run=cli(fx,'snapshot','--keep','2','--json');assert.equal(run.status,0,run.stderr);assert.equal(JSON.parse(run.stdout).retention.withinBudget,true);}
  assert.equal(new Store(fx.project,fx.store).readIndex().length,2);
 }finally{fx.cleanup();}
});

test('unchanged-call notes stay bounded and retain the latest valid record',()=>{
 const fx=buildFixture();try{
  const store=new Store(fx.project,fx.store);store.init();
  const row=JSON.stringify({time:'2026-12-18',snap:1,label:'synthetic note '.repeat(30)})+'\n';
  writeFileSync(store.notesFile,row.repeat(1000));
  store.addNote({time:'2026-12-19',snap:1,label:'latest'});
  assert.ok(statSync(store.notesFile).size<=256*1024);assert.equal(store.readNotes().at(-1).label,'latest');
 }finally{fx.cleanup();}
});

test('undo explains exclusions while restoring tracked files and preserving ignored edits',()=>{
 const fx=buildFixture();try{
  assert.equal(cli(fx,'snapshot').status,0);write(fx.project,'src/cart.js','changed');write(fx.project,'.env','changed ignored data');
  const run=cli(fx,'undo','--yes','--json');assert.equal(run.status,0,run.stderr);assert.match(run.stderr.split('\n')[0],/^Gitignored files/);
  assert.equal(readFileSync(join(fx.project,'.env'),'utf8'),'changed ignored data');assert.notEqual(readFileSync(join(fx.project,'src/cart.js'),'utf8'),'changed');
  assert.equal(cli(fx,'redo','--yes','--json').status,0);assert.equal(readFileSync(join(fx.project,'src/cart.js'),'utf8'),'changed');
 }finally{fx.cleanup();}
});
