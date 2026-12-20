import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchPath } from '../dist/rules.js';
import { Engine } from '../dist/decide.js';

test('Windows drive paths, separators, case, and project boundaries', () => {
  const ctx = { cwd: 'C:/work/project', home: 'C:/users/example', base: 'C:/work/project', kind: 'allow' };
  for (const rule of ['C:/work/project/src/**', 'c:\\work\\project\\src\\**', '//c/work/project/src/**', '//C:/work/project/src/**', '/src/**', './src/**']) {
    assert.ok(matchPath(rule, 'C:\\WORK\\project\\src\\entry.ts', ctx), rule);
    assert.ok(!matchPath(rule, 'C:/work/project-other/src/entry.ts', ctx), rule);
  }
  assert.ok(matchPath('~/.ssh/**', 'C:/users/example/.ssh/config', ctx));
  assert.ok(!matchPath('~/.ssh/**', 'C:/users/other/.ssh/config', ctx));
});

test('UNC paths keep the server/share boundary', () => {
  const ctx = { cwd: '\\\\server\\share\\project', home: '\\\\server\\share\\home', base: '\\\\server\\share\\project', kind: 'deny' };
  assert.ok(matchPath('//server/share/project/private/**', '\\\\SERVER\\SHARE\\project\\private\\a.txt', ctx));
  assert.ok(!matchPath('//server/share/project/private/**', '\\\\other\\share\\project\\private\\a.txt', ctx));
});

test('POSIX paths remain case sensitive on every host', () => {
  const ctx = { cwd: '/work/project', home: '/home/example', base: '/work/project', kind: 'allow' };
  assert.ok(matchPath('./src/**', '/work/project/src/a.ts', ctx));
  assert.ok(!matchPath('./src/**', '/work/project/SRC/a.ts', ctx));
});
test('Engine preserves recorded POSIX cwd when replayed on a Windows host',()=>{
  const env={cwd:'/synthetic/project',home:'/synthetic/home',claudeDir:'/synthetic/home/.claude',platform:'linux'};
  const settings={files:[],rules:[{kind:'allow',rule:'Edit(./probe.txt)',scope:'project',file:'synthetic',base:env.cwd}],defaultMode:'default',additionalDirectories:[],denyInsteadOfPrompting:false};
  const e=new Engine(settings,env);
  assert.equal(e.decide({name:'Write',input:{file_path:'/synthetic/project/probe.txt'}}).outcome,'allow');
  assert.equal(e.decide({name:'Write',input:{file_path:'/synthetic/other/probe.txt'}}).outcome,'prompt');
});
