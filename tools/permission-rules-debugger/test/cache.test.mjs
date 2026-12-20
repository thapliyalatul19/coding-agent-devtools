import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Engine } from '../dist/decide.js';
import { scanCached, clearCache } from '../dist/cache.js';
import { projectFolderName } from '../dist/transcript.js';

function fixture(t) {
  const home=mkdtempSync(join(tmpdir(),'prd-cache-')); t.after(()=>rmSync(home,{recursive:true,force:true}));
  const cwd=join(home,'project'); const claudeDir=join(home,'.claude'); const dir=join(claudeDir,'projects',projectFolderName(cwd)); mkdirSync(dir,{recursive:true});
  const file=join(dir,'session.jsonl'); const cacheDir=join(home,'cache');
  const engine=new Engine({files:[],rules:[],defaultMode:'default',additionalDirectories:[],denyInsteadOfPrompting:false},{cwd,home,claudeDir,platform:process.platform});
  const opts={claudeDir,cwd,allProjects:false,days:14,cacheDir};
  const entry=id=>JSON.stringify({type:'assistant',permissionMode:'default',message:{content:[{type:'tool_use',id,name:'Bash',input:{command:'node --eval "never-cache-this-synthetic-text"'}}]}})+'\n';
  return {file,cacheDir,engine,opts,entry};
}
test('cache reuses derived replay contributions without storing raw tool input',t=>{
  const f=fixture(t); writeFileSync(f.file,f.entry('one'));
  const cold=scanCached(f.opts,f.engine); assert.equal(cold.cache.rebuilt,1);
  const warm=scanCached(f.opts,f.engine); assert.equal(warm.cache.hits,1); assert.equal(warm.calls.length,1);
  const bytes=readdirSync(f.cacheDir).map(n=>readFileSync(join(f.cacheDir,n),'utf8')).join('');
  assert.ok(!bytes.includes('never-cache-this-synthetic-text'));
  assert.deepEqual(warm.calls[0].input,{});
});
test('environment assignment values and arbitrary command tokens do not survive serialization',t=>{
  const f=fixture(t); const marker=['SYNTHETIC','CACHE','VALUE','0182'].join('_');
  const input={command:'API_TOKEN='+marker+' node never-executed.js'};
  writeFileSync(f.file,JSON.stringify({type:'assistant',permissionMode:'default',message:{content:[{type:'tool_use',id:'synthetic-env',name:'Bash',input}]}})+'\n');
  const result=scanCached(f.opts,f.engine);
  const bytes=readdirSync(f.cacheDir).map(n=>readFileSync(join(f.cacheDir,n),'utf8')).join('');
  assert.ok(!bytes.includes(marker)); assert.ok(!bytes.includes('API_TOKEN='));
  assert.equal(result.calls.length,1); assert.equal(result.calls[0].cachedDecision.outcome,'prompt');
});
test('append resumes after the saved complete line, including delayed results',t=>{
  const f=fixture(t); writeFileSync(f.file,f.entry('one')); const cold=scanCached(f.opts,f.engine);
  appendFileSync(f.file,JSON.stringify({type:'user',message:{content:[{type:'tool_result',tool_use_id:'one',is_error:true,content:'The user denied this call'}]}})+'\n'+f.entry('two'));
  const next=scanCached(f.opts,f.engine);
  assert.equal(next.cache.appended,1); assert.equal(next.calls.length,2); assert.equal(next.lines,cold.lines+2);
  assert.equal(next.calls[0].refusalKind,'user rejection');
});
test('truncation and changed prefixes rebuild; corrupt cache is not trusted',t=>{
  const f=fixture(t); writeFileSync(f.file,f.entry('one')+f.entry('two')); scanCached(f.opts,f.engine);
  writeFileSync(f.file,f.entry('new')); const truncated=scanCached(f.opts,f.engine);
  assert.equal(truncated.cache.rebuilt,1); assert.deepEqual(truncated.calls.map(c=>c.id),['new']);
  writeFileSync(f.file,f.entry('replacement')+f.entry('extra')); const replaced=scanCached(f.opts,f.engine);
  assert.equal(replaced.cache.rebuilt,1); assert.deepEqual(replaced.calls.map(c=>c.id),['replacement','extra']);
  const file=join(f.cacheDir,readdirSync(f.cacheDir)[0]); writeFileSync(file,'invalid JSON');
  assert.equal(scanCached(f.opts,f.engine).cache.rebuilt,1);
});
test('changed rule options invalidate cached predictions and clear leaves foreign files',t=>{
  const f=fixture(t); writeFileSync(f.file,f.entry('one')); scanCached(f.opts,f.engine);
  const settings={...f.engine.settings,rules:[{kind:'deny',rule:'Bash',scope:'project',file:'made-up',base:f.engine.env.cwd}]};
  const changed=scanCached(f.opts,new Engine(settings,f.engine.env));
  assert.equal(changed.cache.rebuilt,1); assert.equal(changed.calls[0].cachedDecision.outcome,'unavailable');
  writeFileSync(join(f.cacheDir,'keep.json'),'{}'); assert.equal(clearCache(f.cacheDir),1);
  assert.deepEqual(readdirSync(f.cacheDir),['keep.json']);
});
