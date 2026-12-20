import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { classify, scoreTrials, scoreRun, planCases } from '../dist/conformance.js';

const base={tool:'Write',availableTools:['Write'],events:[],denial:false,explicitDenyText:false,matchingDenyDeclared:false,sentinel:false,mode:'default'};
test('missing catalog cannot establish ALLOW and preserves no-attempt and denial evidence',()=>{
  const {availableTools,...missing}=base;
  assert.equal(classify({...missing,events:['PreToolUse','PostToolUse'],sentinel:true}),'UNKNOWN');
  assert.equal(classify(missing),'NOT_ATTEMPTED');
  assert.equal(classify({...missing,events:['PreToolUse','PermissionRequest'],denial:true}),'REQ');
  assert.equal(classify({...missing,denial:true,explicitDenyText:true,matchingDenyDeclared:true}),'DENY');
  assert.equal(classify({...missing,mode:'dontAsk',events:['PreToolUse'],denial:true}),'AUTO_DENY');
  assert.equal(classify({...base,events:['PreToolUse','PostToolUse'],sentinel:true}),'ALLOW');
});
test('observations distinguish request, denial, unattended refusal, unavailability and no attempt',()=>{
  assert.equal(classify({...base,events:['PreToolUse','PermissionRequest'],denial:true}),'REQ');
  assert.equal(classify({...base,denial:true,explicitDenyText:true,matchingDenyDeclared:true}),'DENY');
  assert.equal(classify({...base,denial:true,explicitDenyText:true}),'UNKNOWN','denial needs matching configured evidence');
  assert.equal(classify({...base,mode:'dontAsk',events:['PreToolUse'],denial:true}),'AUTO_DENY');
  assert.equal(classify({...base,availableTools:[]}),'UNAVAILABLE');
  assert.equal(classify(base),'NOT_ATTEMPTED');
  assert.equal(classify({...base,events:['PreToolUse','PostToolUse'],sentinel:true}),'ALLOW');
  assert.equal(classify({...base,events:['PreToolUse','PostToolUse'],sentinel:false}),'UNKNOWN');
  assert.equal(classify({...base,events:['PreToolUse','PostToolUseFailure']}),'EXEC_ERROR');
});
test('a different actual call cannot validate the requested call',()=>{
  assert.equal(classify({...base,events:['PreToolUse','PostToolUse'],sentinel:true,actualCallMatches:false}),'NOT_ATTEMPTED');
});
test('unknown and unattempted trials do not inflate agreement; false ALLOW is distinct',()=>{
  const trial={id:'synthetic',mode:'default',call:{name:'Write',input:{file_path:'/synthetic/project/probe.txt'}},env:{cwd:'/synthetic/project',home:'/synthetic',claudeDir:'/synthetic/.claude',platform:'linux'},permissions:{allow:['Edit(./probe.txt)']},trace:{...base,events:['PreToolUse','PermissionRequest'],denial:true}};
  const score=scoreTrials([trial,{...trial,id:'not-attempted',trace:base}]);
  assert.equal(score.valid,1); assert.equal(score.falseAllow,1); assert.equal(score.notAttempted,1); assert.equal(score.releaseGate,false);
});
test('live calls require an explicit cost acknowledgement and offline needs actual records',()=>{
  const live=spawnSync(process.execPath,['dist/cli.js','conformance','--live'],{encoding:'utf8'});
  assert.equal(live.status,2); assert.match(live.stderr,/yes-i-know-this-costs/);
  const offline=spawnSync(process.execPath,['dist/cli.js','conformance','--offline'],{encoding:'utf8'});
  assert.equal(offline.status,2); assert.match(offline.stderr,/No recorded live evidence/);
});
test('billable plan is bounded and includes six modes and varied tool shapes',()=>{
  const plan=planCases(); assert.equal(plan.length,151); assert.ok(plan.length+2+30<200);
  assert.deepEqual(Object.fromEntries(['F','B','W','S','M','N','P','H','A'].map(x=>[x,plan.filter(c=>c.id.startsWith('PD-'+x)).length])),{F:48,B:51,W:9,S:3,M:6,N:5,P:8,H:3,A:18});
  assert.equal(new Set(plan.map(c=>c.id)).size,plan.length);
  assert.equal(new Set(plan.map(c=>c.mode)).size,6);
});

test('deciding-rule mismatches and duplicate ids cannot pass the numeric gate',()=>{
  const trial={id:'synthetic',mode:'default',call:{name:'Write',input:{file_path:'/synthetic/project/probe.txt'}},env:{cwd:'/synthetic/project',home:'/synthetic',claudeDir:'/synthetic/.claude',platform:'linux'},permissions:{deny:['Edit(probe.txt)']},observedRule:'Edit(other.txt)',trace:{...base,denial:true,explicitDenyText:true,matchingDenyDeclared:true}};
  const mismatch=scoreTrials(Array.from({length:120},(_,i)=>({...trial,id:`synthetic-${i}`})));
  assert.equal(mismatch.valid,120); assert.equal(mismatch.ruleDisagreed,120); assert.equal(mismatch.releaseGate,false);
  const duplicate=scoreTrials(Array.from({length:120},()=>({...trial,observedRule:'Edit(probe.txt)'})));
  assert.equal(duplicate.valid,1); assert.equal(duplicate.duplicateIds,119); assert.equal(duplicate.releaseGate,false);
  const correct=Array.from({length:120},(_,i)=>({...trial,id:`synthetic-${i}`,observedRule:'Edit(probe.txt)'}));
  assert.equal(scoreTrials(correct).releaseGate,true,'positive instrument control is synthetic, not live evidence');
  assert.equal(scoreRun({trials:correct,complete:false}).releaseGate,false);
  assert.equal(scoreRun({trials:correct,complete:true,coverageLimit:'missing classes'}).releaseGate,false);
  assert.equal(scoreRun({trials:correct,complete:true}).releaseGate,true);
});
