import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, utimesSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../dist/main.js';
import { fakeSecrets } from '../scripts/fixture.mjs';

test('F6 one scan-preview-apply preserves project, date and unreadable-header boundaries together', async t => {
  const root = mkdtempSync(join(tmpdir(), 'secret-combined-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home=join(root,'home'), a=join(root,'project-a'), b=join(root,'project-b');
  for (const dir of [a,b]) mkdirSync(join(dir,'.claude'),{recursive:true});
  const logs=join(home,'.codex','sessions'); mkdirSync(logs,{recursive:true});
  const secret=fakeSecrets().githubToken;
  const settings=JSON.stringify({permissions:{allow:[`Bash(echo ${secret})`]}});
  const fileA=join(a,'.claude','settings.json'), fileB=join(b,'.claude','settings.json');
  writeFileSync(fileA,settings); writeFileSync(fileB,settings);
  const recent=join(logs,'rollout-a-recent.jsonl'), old=join(logs,'rollout-a-old.jsonl');
  const other=join(logs,'rollout-b-recent.jsonl'), unreadable=join(logs,'rollout-unreadable.jsonl');
  const body=project=>JSON.stringify({type:'session_meta',payload:{cwd:project}})+'\n'+JSON.stringify({type:'event_msg',payload:{message:secret}})+'\n';
  writeFileSync(recent,body(a)); writeFileSync(old,body(a)); writeFileSync(other,body(b));
  writeFileSync(unreadable,'{invalid session header\n'+JSON.stringify({message:secret})+'\n');
  const stale=new Date(Date.now()-60*86400_000); utimesSync(old,stale,stale);
  const files=[fileA,fileB,recent,old,other,unreadable];
  const before=new Map(files.map(p=>[p,readFileSync(p)]));
  const args=['--cwd',a,'--home',home,'--project-only','--days','7','--force','--no-color','--progress','off'];
  const run=async command=>{
    let out='',err='';
    const code=await main([...command,...args],{out:s=>out+=s,err:s=>err+=s,stdin:async()=>''},{});
    assert.ok(!(out+err).includes(secret),'synthetic token is masked in all output');
    return {code,out,err};
  };
  const scan=await run(['scan','--json']); assert.equal(scan.code,1, 'findings trigger the scan fail-on threshold');
  const scanned=JSON.parse(scan.out);
  assert.ok(scanned.findings.some(f=>f.file.includes('rollout-a-recent')));
  assert.ok(!scanned.findings.some(f=>/rollout-a-old|rollout-b-recent|rollout-unreadable/.test(f.file)));
  assert.match(scan.out,/Skipped.*rollout-unreadable.*header/i);
  const preview=await run(['redact','--dry-run']); assert.equal(preview.code,0,preview.err);
  for(const p of files) assert.deepEqual(readFileSync(p),before.get(p),'preview leaves every file unchanged');
  const apply=await run(['redact']); assert.equal(apply.code,0,apply.err);
  for(const p of [fileA,recent]) {
    assert.notDeepEqual(readFileSync(p),before.get(p));
    assert.deepEqual(readFileSync(p+'.bak'),before.get(p));
  }
  for(const p of [fileB,old,other,unreadable]) {
    assert.deepEqual(readFileSync(p),before.get(p));
    assert.equal(existsSync(p+'.bak'),false);
  }
  console.log('F6 PASS: scan -> redact --dry-run -> redact; project A recent files changed with backups; project B, 60-day-old transcript and unreadable-header file byte-identical; unreadable file explicitly reported skipped; same --project-only --days 7 throughout.');
});
