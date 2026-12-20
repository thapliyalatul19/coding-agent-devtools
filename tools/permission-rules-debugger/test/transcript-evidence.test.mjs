import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { scanTranscripts, projectFolderName, jsonLines } from '../dist/transcript.js';
import { spawnSync } from 'node:child_process';

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'prd-evidence-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cwd = join(home, 'project');
  const claudeDir = join(home, '.claude');
  const dir = join(claudeDir, 'projects', projectFolderName(cwd));
  mkdirSync(dir, { recursive: true });
  const call = (id, mode) => ({ type: 'assistant', permissionMode: mode, cwd, message: { content: [{ type: 'tool_use', id, name: 'Write', input: { file_path: join(cwd, 'made-up.txt') } }] } });
  return { home, cwd, claudeDir, dir, call };
}

test('RC2 recent selection shows deciding rule, narrow preview, rejected calls first and unknown decisions apart', t => {
  const f = fixture(t);
  mkdirSync(f.cwd, { recursive: true });
  mkdirSync(join(f.cwd, '.claude'), { recursive: true });
  const settings = join(f.cwd, '.claude', 'settings.json');
  writeFileSync(settings, JSON.stringify({ permissions: { ask: ['Bash(git status)'] } }));
  const call = (id, command) => ({ type: 'assistant', permissionMode: 'default', cwd: f.cwd, message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } });
  writeFileSync(join(f.dir, 'calls.jsonl'), [call('rejected', 'git diff'), { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'rejected', is_error: true, content: 'The user denied this call' }] } }, call('unknown', 'git diff'), call('ask-rule', 'git status')].map(JSON.stringify).join('\n'));
  const run = args => spawnSync(process.execPath, ['dist/cli.js', ...args, '--home', f.home, '--cwd', f.cwd, '--no-color'], { encoding: 'utf8' });
  const recent = JSON.parse(run(['recent', '--json']).stdout);
  assert.ok(recent.calls.some(c => c.id === 'rejected'));
  const before = run(['inspect', 'ask-rule']);
  assert.match(before.stdout, /Bash\(git status\)/);
  assert.match(before.stdout, /settings.json/);
  const preview = run(['inspect', 'rejected']);
  assert.match(preview.stdout, /Narrow exact-match preview: Bash\(git diff\)/);
  assert.ok(preview.stdout.indexOf('previously rejected:') < preview.stdout.indexOf('unknown past decision:'));
  const json = JSON.parse(run(['inspect', 'rejected', '--json']).stdout);
  assert.equal(json.proposedRule, 'Bash(git diff)');
  assert.equal(json.examples[0].evidence, 'previously rejected');
  assert.equal(json.writes, false);
  assert.equal(JSON.parse(readFileSync(settings, 'utf8')).permissions.ask[0], 'Bash(git status)');
  console.log('RC2 Permission selection PASS: selected recent call, deciding ask rule/source shown, exact git diff preview, rejected examples first, unknown decisions separate; no settings write or command execution.');
});
test('mode evidence stays attached to calls; duplicate prefixes and unknown shapes counted', t => {
  const f=fixture(t);
  writeFileSync(join(f.dir,'a.jsonl'),[f.call('one','auto'),f.call('two','bypassPermissions'),f.call('three','default'),{type:'future-shape'}].map(JSON.stringify).join('\n'));
  const sub=join(f.dir,'session','subagents'); mkdirSync(sub,{recursive:true});
  writeFileSync(join(sub,'b.jsonl'),[f.call('one','auto'),f.call('four',undefined)].map(JSON.stringify).join('\n'));
  let progress=0;
  const scan=scanTranscripts({...f,allProjects:false,days:14,progress:()=>progress++});
  assert.equal(scan.calls.length,4);
  assert.equal(scan.duplicates,1);
  assert.equal(scan.unknownEntries,1);
  assert.equal(scan.calls.find(c=>c.id==='four').mode,'auto','a mode recorded earlier in this branch is retained');
  assert.ok(progress>=3);
});
test('report keeps observations separate and excludes unknown, auto and bypass modes', t => {
  const f=fixture(t);
  for(const [id,mode] of [['auto','auto'],['bypass','bypassPermissions'],['known','default'],['unknown',undefined]]) {
    writeFileSync(join(f.dir,id+'.jsonl'),JSON.stringify(f.call(id,mode))+'\n');
  }
  const r=spawnSync(process.execPath,['dist/cli.js','report','--json','--home',f.home,'--cwd',f.cwd],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  const out=JSON.parse(r.stdout);
  assert.equal(out.toolCalls,4);
  assert.equal(out.counterfactual.calls,1);
  assert.equal(out.counterfactual.needsApproval,1);
  assert.equal(out.observed.unknownModeCalls,1);
  assert.equal(out.observed.autoOrBypassCallsExcluded,2);
  assert.equal(out.observed.approvalEvents,null,'missing observation capability is unknown, not zero approvals');
  assert.match(r.stderr,/Reading transcripts/);
});
test('denial, rejection, hook and execution errors retain distinct evidence kinds', t => {
  const f=fixture(t);
  const messages=['File is denied by your permission settings','The user denied this call','Hook blocked this tool','Process exited 4'];
  const entries=messages.flatMap((content,i)=>[f.call(String(i),'default'),{type:'user',message:{content:[{type:'tool_result',tool_use_id:String(i),content,is_error:true}]}}]);
  writeFileSync(join(f.dir,'a.jsonl'),entries.map(JSON.stringify).join('\n'));
  const scan=scanTranscripts({...f,allProjects:false,days:14});
  assert.deepEqual(scan.calls.map(c=>c.refusalKind),['explicit deny','user rejection','hook decision','execution failure']);
  assert.ok(scan.calls.every(c=>!c.approvalObserved));
});
test('streaming lines preserve multibyte text and a final line without newline', t => {
  const f=fixture(t); const path=join(f.dir,'stream.jsonl');
  const lines=['a'.repeat(65535)+'é','snowman ☃','last'];
  writeFileSync(path,lines.join('\n'));
  assert.deepEqual([...jsonLines(path)],lines);
});
