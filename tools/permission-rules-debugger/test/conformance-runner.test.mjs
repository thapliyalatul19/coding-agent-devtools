import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { quotaAllows, materialize, plannedCall, sameCall, selectHostDenyControl, loggingHookSource, echoServerSource, planCases, classify, correlateCall, verifyHookAttribution, HOOK_MARKER_SOURCE, createHookMarker } from '../dist/conformance.js';

for (const event of ['SessionStart', 'Stop']) {
  test(`${event} attribution preserves null versus literal tool-use IDs`, () => {
    const nonce = 'synthetic-final-lifecycle';
    for (const markerId of [null, '<null>']) {
      const stderr = JSON.stringify({ source: HOOK_MARKER_SOURCE, nonce, event, toolUseId: markerId });
      const stream = ['hook_started', 'hook_response'].map(subtype => ({
        type: 'system', subtype, hook_id: 'synthetic-hook', hook_name: `${event}:command`, hook_event: event,
        ...(subtype === 'hook_response' ? { stderr } : {}),
      }));
      const local = toolUseId => [{ event, marker: nonce, toolUseId }];
      assert.equal(verifyHookAttribution(stream, local(markerId), nonce).ok, true, 'matching ID remains accepted');
      const differentId = markerId === null ? '<null>' : null;
      assert.equal(verifyHookAttribution(stream, local(differentId), nonce).ok, false, 'null is not the literal string');
    }
  });
}

test('observation evidence requires the assessed call id and input, including denials',()=>{
  const cwd=resolve('synthetic-project'), call={name:'Bash',input:{command:'echo alderlime'}};
  const candidate={...call,type:'tool_use',id:'intended-call'};
  const events=['PreToolUse','PostToolUse'].map(event=>({event,tool:'Bash',toolUseId:'intended-call',input:call.input}));
  const trace=result=>({tool:'Bash',availableTools:['Bash'],events:result.assessedHooks.map(e=>e.event),denial:result.denials.length>0,explicitDenyText:false,matchingDenyDeclared:false,sentinel:true,mode:'default',actualCallMatches:result.observedInput.length===1});
  const positive=correlateCall(call,[candidate],events,[],cwd);
  assert.equal(classify(trace(positive)),'ALLOW');
  for(const bad of [events.map(e=>({...e,toolUseId:'other-call'})),events.map(e=>({...e,input:{command:'echo unrelated'}})),events.map(({toolUseId,...e})=>e)]) {
    assert.notEqual(classify(trace(correlateCall(call,[candidate],bad,[],cwd))),'ALLOW');
  }
  const denied={tool_name:'Bash',tool_use_id:'intended-call',tool_input:call.input};
  assert.equal(correlateCall(call,[candidate],[],[denied],cwd).denials.length,1);
  assert.equal(correlateCall(call,[candidate],[],[{...denied,tool_use_id:'other-call'}],cwd).denials.length,0);
  assert.equal(correlateCall(call,[candidate],[],[{...denied,tool_input:{command:'other'}}],cwd).denials.length,0);
  assert.equal(correlateCall(call,[],events,[],cwd).id,'intended-call','nested hooks can identify one child call');
  assert.equal(correlateCall(call,[],[...events,...events.map(e=>({...e,toolUseId:'other-call'}))],[],cwd).id,undefined,'ambiguous nested calls stay unknown');
  assert.equal(correlateCall(call,[candidate,{...candidate,id:'other-call'}],events,[],cwd).id,undefined);
});

test('quota requires a fresh finite reading at most eighty percent',()=>{
  const now=Date.parse('2026-12-18T20:00:00Z');
  const q={fiveHourPct:80,writtenAt:new Date(now).toISOString()};
  assert.equal(quotaAllows(q,now),true);
  for(const bad of [null,{}, {...q,fiveHourPct:81},{...q,fiveHourPct:-1},{...q,fiveHourPct:'5'},{...q,fiveHourPct:NaN},{...q,writtenAt:'invalid'}, {...q,writtenAt:new Date(now-900001).toISOString()},{...q,writtenAt:new Date(now+60001).toISOString()}]) assert.equal(quotaAllows(bad,now),false);
});

test('materialization keeps each case in its synthetic workspace and preserves input plan',()=>{
  const plan=planCases(), raw=JSON.stringify(plan);
  const cwd='C:/Synthetic Probe/case';
  const rows=plan.map(p=>materialize(p,cwd));
  assert.ok(!JSON.stringify(rows).includes('__CWD'));
  assert.ok(!JSON.stringify(rows).includes('__CASE__'));
  assert.equal(JSON.stringify(plan),raw);
  const row=rows.find(x=>x.id==='PD-S01-d-1');
  assert.equal(plannedCall(row,cwd,true).input.file_path,cwd+'/probe.txt');
  assert.match(rows.find(x=>x.id==='PD-F11-d-2').permissions.allow[0],/C:\\Synthetic Probe\\case\\probe.txt/);
  assert.equal(rows.find(x=>x.id==='PD-F11-d-4').permissions.allow[0],'Edit(//c/Synthetic Probe/case/probe.txt)');
});

test('call identity rejects substitutions while allowing equivalent file paths',()=>{
  const cwd=resolve('synthetic-project');
  const write={name:'Write',input:{file_path:join(cwd,'probe.txt'),content:'alderlime'}};
  assert.equal(sameCall(write,{file_path:'probe.txt'},cwd),true);
  assert.equal(sameCall(write,{file_path:'other.txt'},cwd),false);
  assert.equal(sameCall({name:'Bash',input:{command:'echo hi'}},{command:'echo hi && pwd'},cwd),false);
  assert.equal(sameCall({name:'WebFetch',input:{url:'https://example.com'}},{url:'https://example.com/'},cwd),true);
  assert.equal(sameCall({name:'mcp__echo__ping',input:{message:'alderlime'}},{message:'other'},cwd),false);
  assert.equal(sameCall(write,null,cwd),false);
});

test('host-deny isolation selects only a harmless synthetic user-rule witness',()=>{
  const cwd=resolve('synthetic-project'), env={cwd,home:resolve('synthetic-home'),claudeDir:resolve('synthetic-home/.claude'),platform:process.platform};
  const rule={kind:'deny',rule:'Read(**/.env)',scope:'user',file:'synthetic-settings.json',base:env.home};
  const settings={files:[],rules:[rule],additionalDirectories:[],denyInsteadOfPrompting:false};
  const selected=selectHostDenyControl(settings,env);
  assert.equal(selected.tool,'Read'); assert.equal(selected.argument,'.env');
  assert.equal(JSON.stringify(selected).includes(rule.rule),false);
  assert.equal(selectHostDenyControl({...settings,rules:[{...rule,scope:'project'}]},env),undefined);
  assert.equal(selectHostDenyControl({...settings,rules:[]},env),undefined);
});

test('generated hooks emit parseable separate records and only the requested decision',()=>{
  const dir=mkdtempSync(join(tmpdir(),'prd-hook-'));
  try {
    const hook=join(dir,'hook.cjs'), log=join(dir,'events.jsonl'); writeFileSync(hook,loggingHookSource);
    const input=JSON.stringify({tool_name:'Write',tool_input:{file_path:'probe.txt'},permission_mode:'default',tool_use_id:'synthetic-1'});
    assert.notEqual(createHookMarker(),createHookMarker());
    const before=spawnSync(process.execPath,[hook,log,'PreToolUse','pre-allow','synthetic-marker'],{input,encoding:'utf8'});
    assert.equal(before.status,0,before.stderr);
    assert.equal(JSON.parse(before.stdout).hookSpecificOutput.permissionDecision,'allow');
    assert.deepEqual(JSON.parse(before.stderr),{source:HOOK_MARKER_SOURCE,nonce:'synthetic-marker',event:'PreToolUse',toolUseId:'synthetic-1'});
    const request=spawnSync(process.execPath,[hook,log,'PermissionRequest','request-allow','synthetic-marker'],{input,encoding:'utf8'});
    assert.equal(request.status,0,request.stderr);
    assert.equal(JSON.parse(request.stdout).hookSpecificOutput.decision.behavior,'allow');
    assert.deepEqual(JSON.parse(request.stderr),{source:HOOK_MARKER_SOURCE,nonce:'synthetic-marker',event:'PermissionRequest',toolUseId:'synthetic-1'});
    const after=spawnSync(process.execPath,[hook,log,'PostToolUse','observe','synthetic-marker'],{input,encoding:'utf8'});
    assert.equal(after.status,0,after.stderr); assert.equal(after.stdout,'');
    assert.deepEqual(JSON.parse(after.stderr),{source:HOOK_MARKER_SOURCE,nonce:'synthetic-marker',event:'PostToolUse',toolUseId:'synthetic-1'});
    const records=readFileSync(log,'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(records.length,3); assert.ok(records.every(r=>r.marker==='synthetic-marker'&&r.toolUseId==='synthetic-1'));
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('hook attribution joins metadata IDs to exact suite stderr markers and fails closed',()=>{
  const marker='synthetic-hook-nonce';
  const markerLine=(event,toolUseId)=>JSON.stringify({source:HOOK_MARKER_SOURCE,nonce:marker,event,toolUseId});
  const stream=[
    {type:'system',subtype:'hook_started',hook_id:'h-pre',hook_name:'PreToolUse:command',hook_event:'PreToolUse'},
    {type:'system',subtype:'hook_response',hook_id:'h-pre',hook_name:'PreToolUse:command',hook_event:'PreToolUse',stderr:markerLine('PreToolUse','call-1')},
    {type:'system',subtype:'hook_started',hook_id:'h-post',hook_name:'PostToolUse:command',hook_event:'PostToolUse'},
    {type:'system',subtype:'hook_response',hook_id:'h-post',hook_name:'PostToolUse:command',hook_event:'PostToolUse',stderr:markerLine('PostToolUse','call-1')}
  ];
  const local=[{event:'PreToolUse',toolUseId:'call-1',marker},{event:'PostToolUse',toolUseId:'call-1',marker}];
  assert.equal(verifyHookAttribution(stream,local,marker).ok,true);
  for(const event of ['SessionStart','Stop']) {
    const foreign=[...stream,
      {type:'system',subtype:'hook_started',hook_id:`foreign-${event}`,hook_name:`${event}:host`,hook_event:event},
      {type:'system',subtype:'hook_response',hook_id:`foreign-${event}`,hook_name:`${event}:host`,hook_event:event,stderr:''}
    ];
    assert.equal(verifyHookAttribution(foreign,local,marker).ok,false,event);
  }
  const cases=[
    [...stream.slice(0,-1)],
    [...stream,{...stream[3],hook_id:'h-post'}],
    stream.map(e=>e.hook_id==='h-pre'&&e.subtype==='hook_response'?{...e,stderr:'not-json'}:e),
    stream.map(e=>e.hook_id==='h-pre'&&e.subtype==='hook_response'?{...e,stderr:markerLine('PreToolUse','other-call')}:e),
    stream.map(e=>e.hook_id==='h-pre'&&e.subtype==='hook_response'?{...e,hook_event:'PostToolUse'}:e),
    stream.map(e=>e.hook_id==='h-pre'&&e.subtype==='hook_response'?{...e,hook_id:'orphan'}:e),
    stream.map(e=>e.hook_id==='h-pre'&&e.subtype==='hook_started'?{...e,hook_id:'h-post'}:e),
    stream.map(e=>e.hook_id==='h-pre'&&e.subtype==='hook_started'?{...e,hook_event:'Unexpected'}:e)
  ];
  for(const bad of cases) assert.equal(verifyHookAttribution(bad,local,marker).ok,false);
  assert.equal(verifyHookAttribution(stream,[{...local[0],marker:'other'}],marker).ok,false);
  assert.equal(verifyHookAttribution(stream,[],marker).ok,false);
});

test('generated local MCP server implements initialization, discovery and echo without network',()=>{
  const dir=mkdtempSync(join(tmpdir(),'prd-mcp-'));
  try {
    const server=join(dir,'server.cjs'), log=join(dir,'calls.jsonl'); writeFileSync(server,echoServerSource);
    const requests=[{id:1,method:'initialize',params:{protocolVersion:'2025-03-26'}},{method:'notifications/initialized'}, {id:2,method:'tools/list'}, {id:3,method:'tools/call',params:{name:'ping',arguments:{message:'invented-only'}}}];
    const run=spawnSync(process.execPath,[server,log],{input:requests.map(q=>JSON.stringify({jsonrpc:'2.0',...q})).join('\n')+'\n',encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);
    const replies=run.stdout.trim().split('\n').map(JSON.parse);
    assert.deepEqual(replies.map(r=>r.id),[1,2,3]); assert.equal(replies[0].result.protocolVersion,'2025-03-26');
    assert.equal(replies[1].result.tools[0].name,'ping'); assert.equal(replies[2].result.content[0].text,'invented-only');
    assert.equal(JSON.parse(readFileSync(log,'utf8')).arguments.message,'invented-only');
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('process failure and incomplete MCP catalogs do not become successful observations',()=>{
  const trace={tool:'mcp__echo__ping',availableTools:[],events:[],denial:false,explicitDenyText:false,matchingDenyDeclared:false,sentinel:false,mode:'default',catalogComplete:false};
  assert.equal(classify(trace),'NOT_ATTEMPTED');
  assert.equal(classify({...trace,events:['PreToolUse','PostToolUse'],sentinel:true,processExit:1}),'UNKNOWN');
});

test('controls flag reaches live guard without launching a billable process',()=>{
  const dir=mkdtempSync(join(tmpdir(),'prd-guard-'));
  try {
    const quota=join(dir,'quota.json'), out=join(dir,'uncreated'); writeFileSync(quota,JSON.stringify({fiveHourPct:97,writtenAt:new Date().toISOString()}));
    const run=spawnSync(process.execPath,['dist/cli.js','conformance','--live','--controls-only','--yes-i-know-this-costs','--quota-file',quota,'--out',out],{encoding:'utf8'});
    assert.equal(run.status,3,run.stderr); assert.match(run.stderr,/QUOTA-STOP/); assert.equal(existsSync(out),false);
    const offline=spawnSync(process.execPath,['dist/cli.js','conformance','--offline','--controls-only'],{encoding:'utf8'});
    assert.equal(offline.status,2); assert.match(offline.stderr,/requires --live/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
