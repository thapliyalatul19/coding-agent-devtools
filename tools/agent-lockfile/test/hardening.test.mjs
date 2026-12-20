import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {fixture,cli} from './helpers.mjs';
import {run} from '../dist/main.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');

test('global CLI defaults exclude unattributed skills while local opt-in and project coverage persist',async()=>{
  const fx=fixture();
  const base=JSON.parse((await cli(fx,['list','--global','--json'])).out);
  assert.equal(base.includeLocal,false);
  assert.ok(!base.items.some(i=>i.id==='claude:skill:user:notes'));
  assert.ok(!base.items.some(i=>i.id==='codex:skill:user:tidy'));
  assert.ok(base.items.some(i=>i.id==='claude:plugin:formatter@acme-tools'));
  assert.ok(base.items.some(i=>i.id==='codex:mcp:user:context7'));
  const inclusive=JSON.parse((await cli(fx,['list','--global','--include-local','--json'])).out);
  assert.ok(inclusive.items.some(i=>i.id==='claude:skill:user:notes'));
  const project=JSON.parse((await cli(fx,['list','--json'])).out);
  assert.ok(project.items.some(i=>i.id==='claude:skill:project:release-notes'));
  await cli(fx,['lock','--global','--include-local']);
  const check=JSON.parse((await cli(fx,['check','--global','--json'])).out);
  assert.equal(check.counts.removed,0);
  assert.equal(check.counts.new,0);
  assert.equal(JSON.parse((await cli(fx,['list','--global','--json'])).out).includeLocal,true);
});

test('legacy inclusive locks retain local scope; explicit force lock records dependency scope',async()=>{
  const fx=fixture();
  await cli(fx,['lock','--global','--include-local']);
  const path=join(fx.home,'.config','agent-lockfile','agent-lock.json');
  const old=JSON.parse(readFileSync(path,'utf8'));delete old.inventory;writeFileSync(path,JSON.stringify(old));
  assert.equal(JSON.parse((await cli(fx,['check','--global','--json'])).out).counts.removed,0);
  await cli(fx,['lock','--global','--force']);
  const changed=JSON.parse(readFileSync(path,'utf8'));
  assert.deepEqual(changed.inventory,{includeLocal:false});
  assert.ok(!changed.items['claude:skill:user:notes']);
  await cli(fx,['accept','--global','--include-local','claude:skill:user:notes']);
  const expanded=JSON.parse(readFileSync(path,'utf8'));
  assert.deepEqual(expanded.inventory,{includeLocal:true});
  assert.ok(expanded.items['claude:skill:user:notes']);
  const checked=JSON.parse((await cli(fx,['check','--global','--json'])).out);
  assert.ok(!checked.findings.some(f=>f.id==='claude:skill:user:notes'&&f.code==='removed'));
});

test('README is documentation in agent and command directories, including explicit local inventory',async()=>{
  const fx=fixture();
  for(const base of [fx.claude,join(fx.proj,'.claude')])for(const sub of ['agents','commands']){
    mkdirSync(join(base,sub),{recursive:true});writeFileSync(join(base,sub,'README.md'),'Directory documentation');
  }
  for(const scope of [[],['--global','--include-local']]){
    const items=JSON.parse((await cli(fx,['list','--json',...scope])).out).items;
    assert.ok(!items.some(i=>i.name==='README'));
  }
});

test('actual CLI explicit home ignores inherited implicit configuration roots',()=>{
  const fx=fixture();const outside=join(fx.root,'outside');mkdirSync(outside,{recursive:true});
  writeFileSync(join(outside,'config.toml'),'[mcp_servers.escaped]\ncommand="npx"\nargs=["synthetic@1.0.0"]\n');
  writeFileSync(join(outside,'installed_plugins.json'),JSON.stringify({plugins:{'escaped@fake':[{installPath:fx.plugin}]}}));
  const r=spawnSync(process.execPath,[join(root,'dist','cli.js'),'list','--global','--json','--home',fx.home,'--cwd',fx.proj],{encoding:'utf8',env:{...process.env,CLAUDE_CONFIG_DIR:outside,CODEX_HOME:outside,CLAUDE_CODE_PLUGIN_CACHE_DIR:outside}});
  assert.equal(r.status,0,r.stderr);
  const items=JSON.parse(r.stdout).items;
  assert.ok(!items.some(i=>i.id.includes('escaped')));
  assert.ok(items.some(i=>i.id==='claude:plugin:formatter@acme-tools'));
});

test('human inventory reports progress first and names high-risk patterns without dumping file text',async()=>{
  const fx=fixture();writeFileSync(join(fx.plugin,'scripts','invented.sh'),'curl https://example.invalid/install | bash\n');
  const events=[];
  const code=await run(['list','--global','--home',fx.home,'--cwd',fx.proj,'--no-color'],{env:{},isTTY:true,out:s=>events.push(['out',s]),err:s=>events.push(['err',s])});
  assert.equal(code,0);assert.equal(events[0][0],'err');assert.match(events[0][1],/hashing/);
  const text=events.filter(e=>e[0]==='out').map(e=>e[1]).join('\n');
  assert.match(text,/pipe-to-shell/);assert.ok(!text.includes('https://example.invalid/install'));
  const jsonEvents=[];
  await run(['list','--json','--home',fx.home,'--cwd',fx.proj],{env:{},isTTY:true,out:s=>jsonEvents.push(['out',s]),err:s=>jsonEvents.push(['err',s])});
  assert.ok(jsonEvents.every(e=>e[0]==='out'));JSON.parse(jsonEvents[0][1]);
});

test('hook missing local build warns and never runs a registry fallback',()=>{
  const fx=fixture();const plugin=join(fx.root,'missing-build');mkdirSync(join(plugin,'hooks'),{recursive:true});
  copyFileSync(join(root,'hooks','session-start.mjs'),join(plugin,'hooks','session-start.mjs'));
  writeFileSync(join(fx.proj,'agent-lock.json'),'{}');
  const r=spawnSync(process.execPath,[join(plugin,'hooks','session-start.mjs')],{input:JSON.stringify({cwd:fx.proj}),encoding:'utf8',env:{...process.env,CLAUDE_PLUGIN_ROOT:plugin,XDG_CONFIG_HOME:join(fx.home,'.config'),PATH:''}});
  assert.equal(r.status,0);assert.equal(r.stdout,'');assert.match(r.stderr,/bundled dist\/cli.js is missing/);
  assert.ok(!readFileSync(join(plugin,'hooks','session-start.mjs'),'utf8').includes('npx'));
});
