import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { analyzePowerShell } from '../dist/powershell.js';
import { Engine, prediction } from '../dist/decide.js';
import { groupPrompts } from '../dist/suggest.js';
import { parseCall } from '../dist/main.js';

function engine(mode='default', rules=[]) {
  const env={cwd:resolve('synthetic-project'),home:resolve('synthetic-home'),claudeDir:resolve('synthetic-home/.claude'),platform:process.platform};
  const settings={rules:rules.map(([kind,rule])=>({kind,rule,file:'synthetic-settings.json',scope:'project',base:env.cwd})),files:[],defaultMode:mode,additionalDirectories:[],denyInsteadOfPrompting:false};
  return new Engine(settings,env,mode);
}
const ps=command=>({name:'PowerShell',input:{command}});

test('PowerShell normalises aliases and case without splitting quoted operators',()=>{
  assert.deepEqual(analyzePowerShell(`gci .; DIR . | get-childitem .; echo "x;y|z"`).commands,
    ['Get-ChildItem .','Get-ChildItem .','Get-ChildItem .','Write-Output "x;y|z"']);
});
test('PowerShell explicit rules cover aliases; deny takes precedence',()=>{
  const e=engine('default',[['allow','PowerShell(Get-ChildItem *)'],['allow','PowerShell(Remove-Item *)'],['deny','PowerShell(Remove-Item *)']]);
  for(const command of ['gci .','dir .','ls .','get-childitem .']) assert.equal(e.decide(ps(command)).outcome,'allow');
  for(const command of ['rm x','del x','Remove-Item x']) assert.equal(e.decide(ps(command)).outcome,'deny');
  assert.equal(e.decide(ps('gci .; New-Item x')).outcome,'unknown');
});
test('opaque PowerShell expressions never produce a false allow',()=>{
  const e=engine('default',[['allow','PowerShell']]);
  for(const command of ['& { New-Item x }','Invoke-Expression "x"','Get-ChildItem $env:HOME','Start-Process tool','gci > output.txt']) {
    assert.equal(e.decide(ps(command)).outcome,'unknown',command);
  }
});
test('expandable quoted PowerShell strings are opaque; literal controls remain literal',()=>{
  const e=engine('default',[['allow','PowerShell(Write-Output *)'],['deny','PowerShell(Remove-Item *)']]);
  for (const command of ['Write-Output "$(Remove-Item synthetic-never-executed)"', 'Write-Output "$env:SYNTHETIC"']) {
    assert.equal(e.decide(ps(command)).outcome,'unknown',command);
  }
  assert.equal(e.decide(ps("Write-Output '$(Remove-Item synthetic-never-executed)'" )).outcome,'allow');
  assert.equal(e.decide(ps('Write-Output "`$(literal)"')).outcome,'allow');
});
test('PowerShell shorthand retains command text',()=>{
  assert.deepEqual(parseCall('PowerShell(gci .)'),ps('gci .'));
});
test('one PowerShell pipeline is one group and retains original spelling',()=>{
  const input=ps('gci . | gc file; dir .');
  const report=groupPrompts(engine(),[{...input,id:'made-up',session:'made-up',rejected:false,denied:false}]);
  assert.equal(report.groups.length,1);
  assert.equal(report.groups[0].count,1);
  assert.equal(report.groups[0].key,'PowerShell: Get-ChildItem + Get-Content');
  assert.equal(report.groups[0].examples[0],input.input.command);
  assert.equal(report.prompting,0,'unknown predictions are not counted as prompts');
});
test('auto classifier is not predicted; explicit deny remains visible',()=>{
  const e=engine('auto',[['deny','Edit(private.txt)']]);
  assert.equal(e.decide({name:'Bash',input:{command:'echo hello'}}).outcome,'unknown');
  assert.equal(e.decide({name:'Write',input:{file_path:resolve(e.env.cwd,'private.txt')}}).outcome,'deny');
});
test('whole-tool deny is unavailable, distinct from a scoped denial',()=>{
  const d=engine('default',[['deny','Write']]).decide({name:'Write',input:{file_path:'x'}});
  assert.equal(d.outcome,'unavailable');
  assert.equal(prediction(d,'default'),'UNAVAILABLE');
});
test('prediction vocabulary separates approval request and unattended refusal',()=>{
  assert.equal(prediction({outcome:'ask',reason:'ask rule'},'default'),'REQ');
  assert.equal(prediction({outcome:'ask',reason:'ask rule'},'dontAsk'),'AUTO_DENY');
  assert.equal(prediction({outcome:'unknown',reason:'unmeasured'},'default'),'UNKNOWN');
});
test('unattended ask rules never add approval requests to grouping',()=>{
  for(const mode of ['default','dontAsk']) {
    const e=engine(mode,[['ask','Bash(synthetic-command *)']]);
    const c={name:'Bash',input:{command:'synthetic-command x'},id:'one',session:'synthetic',mode,rejected:false,denied:false};
    assert.equal(groupPrompts(e,[c]).prompting,mode==='default'?1:0);
    assert.equal(prediction(e.decide(c),mode),mode==='default'?'REQ':'AUTO_DENY');
  }
  const e=engine('default',[['ask','Bash(synthetic-command *)']]); e.settings.denyInsteadOfPrompting=true;
  assert.equal(groupPrompts(e,[{name:'Bash',input:{command:'synthetic-command x'},id:'one',session:'synthetic',mode:'default',rejected:false,denied:false}]).prompting,0);
});
