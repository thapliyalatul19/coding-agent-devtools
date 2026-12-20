import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compatibility } from '../dist/compatibility.js';

test('no version is called tested until live matrix evidence records it',()=>{
  assert.equal(compatibility('2.1.295 (Claude Code)').covered,false);
  assert.match(compatibility('2.1.295').warning,/151-case matrix has not run live on any version/);
});
test('reference-case versions are named apart from the unrun matrix',()=>{
  const w = compatibility('2.1.295').warning;
  assert.match(w,/^Claude Code 2\.1\.295: 10 reference cases ran live on this version \(9 of 9 scored matched\)/);
  assert.doesNotMatch(w,/untested/);
  assert.match(compatibility('2.1.353').warning,/10 reference cases ran live on this version/);
  const other = compatibility('2.1.400').warning;
  assert.match(other,/^Claude Code 2\.1\.400 is untested by this implementation \(10 reference cases ran live on 2\.1\.295 and 2\.1\.353\)/);
  assert.match(other,/151-case matrix has not run live on any version/);
});
test('newer and missing installed versions warn; exact measured version is recognized',()=>{
  assert.equal(compatibility('2.1.295',['2.1.295']).covered,true);
  assert.equal(compatibility('2.1.295',['2.1.295']).warning,undefined);
  assert.equal(compatibility('2.1.999',['2.1.295']).covered,false);
  assert.match(compatibility('2.1.999',['2.1.295']).warning,/151-case matrix ran live on 2\.1\.295/);
  assert.match(compatibility(undefined,['2.1.295']).warning,/version unknown/);
});
