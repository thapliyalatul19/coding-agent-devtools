import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {buildFixture,write,CART} from '../scripts/fixture.mjs';
import {Store as UndoStore,runHook as undoHook,takeSnapshot} from '../dist/undo-api.js';
import {Store} from '../dist/store.js';
import {changesSince,chooseBaseline,keepContent,baselineContent,pruneBaselines} from '../dist/baseline.js';
import {runHook as reviewHook} from '../dist/hook.js';
import {DEFAULT_LIMITS} from '../dist/scan.js';
test('Undo hook snapshots are shared; kept bytes do not modify snapshots or depend on blob GC',()=>{
 const fx=buildFixture();try {
  const o={agent:'claude-code',storeRoot:fx.store,limits:DEFAULT_LIMITS,keep:300,env:{CLAUDE_PROJECT_DIR:fx.project}};
  const event={hook_event_name:'UserPromptSubmit',cwd:fx.project,session_id:'s',prompt_id:'t',prompt:'change cart'};
  const r=undoHook(event,o);assert.equal(r.action,'snapshot');
  const core=new UndoStore(fx.project,fx.store),review=new Store(fx.project,fx.store);
  const original=readFileSync(core.manifestPath(r.id));
  assert.equal(reviewHook(event,o).action,'unchanged');assert.equal(core.readIndex().length,1);
  write(fx.project,'src/cart.js',CART+'// accepted\n');
  assert.equal(changesSince(fx.project,review,r.id).changes.length,1);
  keepContent(review,r.id,'src/cart.js',Buffer.from(CART+'// accepted\n'));
  core.withLock(()=>core.removeSnapshots(new Set()));
  assert.equal(baselineContent(review,r.id,'src/cart.js').toString(),CART+'// accepted\n');
  assert.deepEqual(changesSince(fx.project,review,r.id).changes,[]);
  assert.deepEqual(readFileSync(core.manifestPath(r.id)),original);
  assert.equal(core.getBlob(core.readManifest(r.id).files['src/cart.js'].h).toString(),CART);
 }finally{rmSync(fx.base,{recursive:true,force:true});}
});
test('shared explicit prune preserves the last Undo redo safety point',()=>{
 const fx=buildFixture();try {
  const core=new UndoStore(fx.project,fx.store),review=new Store(fx.project,fx.store);
  for(let n=0;n<3;n++){write(fx.project,'README.md',String(n));core.withLock(()=>takeSnapshot(fx.project,core,{source:'manual',kind:'manual',force:true}));}
  core.addTurn({time:new Date().toISOString(),source:'safety',snap:1,restore:true,target:2});
  assert.deepEqual(pruneBaselines(review,1),[2]);assert.ok(core.hasManifest(1));assert.ok(core.hasManifest(3));
 }finally{rmSync(fx.base,{recursive:true,force:true});}
});

test('shared dedup keeps the newest session marker for sessionStart and default review',()=>{
 const fx=buildFixture();try {
  const o={agent:'claude-code',storeRoot:fx.store,limits:DEFAULT_LIMITS,keep:300,env:{CLAUDE_PROJECT_DIR:fx.project}};
  const capture=(session,turn)=>undoHook({hook_event_name:'UserPromptSubmit',cwd:fx.project,session_id:session,prompt_id:turn,prompt:'test'},o);
  const first=capture('A','A1');
  write(fx.project,'src/cart.js','session A changes\n');
  const second=capture('A','A2');
  const third=capture('B','B1');
  assert.equal(first.action,'snapshot');assert.equal(second.action,'snapshot');assert.equal(third.action,'unchanged');
  const review=new Store(fx.project,fx.store),list=review.readIndex();
  assert.deepEqual(list.map(b=>[b.id,b.session,b.turn]),[[first.id,'A','A1'],[second.id,'B','B1']]);
  assert.equal(chooseBaseline(list,'sessionStart').id,third.id);
  assert.equal(chooseBaseline(list,'unreviewed').id,third.id);
  assert.deepEqual(changesSince(fx.project,review,third.id).changes,[],'the new session starts after A edits');
 }finally{rmSync(fx.base,{recursive:true,force:true});}
});

test('legacy ignore fails closed before capture and current reads, then canonical migration works',()=>{
 const fx=buildFixture();
 const allFiles=dir=>!existsSync(dir)?[]:readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?allFiles(join(dir,e.name)):[join(dir,e.name)]);
 try {
  const legacy=join(fx.project,'.agent-diff-review-ignore'),excluded=join(fx.project,'src','excluded.secret');
  write(fx.project,'.agent-diff-review-ignore','src/excluded.secret\n');write(fx.project,'src/excluded.secret','do not capture\n');
  const o={agent:'claude-code',storeRoot:fx.store,limits:DEFAULT_LIMITS,keep:300,env:{CLAUDE_PROJECT_DIR:fx.project}};
  const blocked=reviewHook({hook_event_name:'UserPromptSubmit',cwd:fx.project,session_id:'s',prompt_id:'p1',prompt:'blocked'},o);
  assert.equal(blocked.action,'skip');assert.match(blocked.reason,/legacy project ignore file/);assert.match(blocked.reason,/\.codex-undo-ignore/);assert.equal(new UndoStore(fx.project,fx.store).readIndex().length,0);
  const review=new Store(fx.project,fx.store);
  assert.equal(readdirSync(review.core.snaps).filter(x=>x.endsWith('.json')).length,0);
  assert.equal(allFiles(review.core.blobs).length,0);
  assert.match(readFileSync(join(review.dir,'hook-errors.log'),'utf8'),/legacy project ignore file/);

  rmSync(legacy);write(fx.project,'.codex-undo-ignore','src/excluded.secret\n');
  const captured=reviewHook({hook_event_name:'UserPromptSubmit',cwd:fx.project,session_id:'s',prompt_id:'p2',prompt:'migrated'},o);
  assert.equal(captured.action,'baseline');
  const manifest=review.readManifest(captured.id);assert.ok(manifest.files['src/cart.js']);assert.equal(manifest.files['src/excluded.secret'],undefined);
  write(fx.project,'.agent-diff-review-ignore','src/other.secret\n');
  assert.throws(()=>changesSince(fx.project,review,captured.id),/legacy project ignore file/);
 }finally{rmSync(fx.base,{recursive:true,force:true});}
});
